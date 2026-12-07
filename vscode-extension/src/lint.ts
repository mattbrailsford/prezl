// Authoring checks behind the extension's diagnostics (red / yellow
// squiggles). Pure functions with no `vscode` import so they can be unit
// tested; `providers/diagnostics.ts` wires them to documents.
//
// The rules mirror what the Prezl runtime reports in its load overlay
// (src/project/directiveParser.ts, src/project/stageList.ts), plus checks the
// runtime never makes: broken file and demo links in markdown and prezl.yaml,
// and unknown attributes it silently ignores.

import { scan, type Directive } from './scanner'

export type LintIssue = {
  /** 0-based line. */
  line: number
  /** 0-based start column. */
  column: number
  /** 0-based end column (exclusive). Defaults to the end of the line. */
  endColumn?: number
  message: string
  severity: 'error' | 'warning'
}

/** What the checks need to know about the project around a file. */
export type LintContext = {
  /** Flat ordered screen ids from prezl.yaml, or null when there is no
   *  manifest (selector checks are skipped). */
  screens: string[] | null
  /** Does a project-root-relative path exist? */
  fileExists: (rel: string) => boolean
  /** Is there a `@prezl id=<name>` anchor anywhere in the project?
   *  Undefined means "unknown" (index not ready); the check is skipped. */
  anchorExists: (id: string) => boolean | undefined
  /** Demo ids declared in prezl.yaml. */
  demoIds: Set<string>
}

const KNOWN_ATTRS = new Set(['id', 'show', 'focus', 'collapse', 'label', 'file', 'end'])

// ---------------------------------------------------------------- selectors

/** Validate a selector body (the text inside `[...]`) against the screen
 *  list. Returns one message per problem, matching the runtime's wording. */
export function selectorErrors(body: string, screens: string[]): string[] {
  const errors: string[] = []
  const stageOf = (s: string) => s.split('.')[0]
  const stageScreens = (stage: string) =>
    screens.map((s, i) => (stageOf(s) === stage ? i : -1)).filter((i) => i >= 0)

  const resolve = (id: string, side: 'left' | 'right'): number => {
    if (id.includes('.')) {
      const i = screens.indexOf(id)
      if (i < 0) errors.push(`unknown step id: ${id}`)
      return i
    }
    const idx = stageScreens(id)
    if (!idx.length) {
      errors.push(`unknown stage id: ${id}`)
      return -1
    }
    return side === 'left' ? idx[0] : idx[idx.length - 1]
  }

  const parts = body.split(',').map((p) => p.trim())
  if (parts.every((p) => p === '')) {
    errors.push('empty selector')
    return errors
  }
  for (const part of parts) {
    if (part === '') continue
    if (part.includes('...')) {
      const [l, r] = part.split('...').map((s) => s.trim())
      const a = l ? resolve(l, 'left') : 0
      const b = r ? resolve(r, 'right') : screens.length - 1
      if (a >= 0 && b >= 0 && a > b) errors.push(`inverted range: ${part}`)
    } else {
      resolve(part, 'left')
    }
  }
  return errors
}

// ---------------------------------------------------------------- directives

/** Check every `@prezl` directive in a source file. */
export function lintDirectives(text: string, ctx: Pick<LintContext, 'screens'>): LintIssue[] {
  const issues: LintIssue[] = []
  const lines = text.split(/\r?\n/)
  const { directives } = scan(text)
  const byLine = new Map<number, Directive>()
  for (const d of directives) byLine.set(d.line, d)

  const error = (line: number, column: number, message: string, endColumn?: number) =>
    issues.push({ line, column, endColumn, message, severity: 'error' })
  const warn = (line: number, column: number, message: string, endColumn?: number) =>
    issues.push({ line, column, endColumn, message, severity: 'warning' })

  const checkSelector = (d: Directive, key: string) => {
    if (!ctx.screens) return
    const attr = d.attrs.find((a) => a.key === key)
    if (!attr || typeof attr.value !== 'string') return
    const start = attr.column
    const end = start + key.length + 1 + attr.value.length + 2
    for (const msg of selectorErrors(attr.value, ctx.screens)) error(d.line, start, msg, end)
  }

  const stack: (Directive & { kind: 'region' })[] = []
  let sawContent = false

  for (let i = 0; i < lines.length; i++) {
    const d = byLine.get(i)
    if (!d) {
      // Same rule as the runtime: any non-blank, non-directive line (comments
      // included) counts as content for the "file= comes first" check.
      if (lines[i].trim() !== '') sawContent = true
      continue
    }

    for (const a of d.attrs) {
      if (!KNOWN_ATTRS.has(a.key))
        warn(d.line, a.column, `unknown attribute "${a.key}" (ignored by Prezl)`, a.column + a.key.length)
    }

    switch (d.kind) {
      case 'invalid':
        error(d.line, d.column, d.message)
        break
      case 'file': {
        if (sawContent) error(d.line, d.column, '@prezl file=[...] must appear before any code')
        const extra = d.attrs.filter((a) => a.key !== 'file' && a.key !== 'focus' && KNOWN_ATTRS.has(a.key))
        if (extra.length)
          error(d.line, d.column, `@prezl file=... only accepts a sibling focus=...; got: ${extra.map((a) => a.key).join(', ')}`)
        checkSelector(d, 'file')
        checkSelector(d, 'focus')
        break
      }
      case 'region':
        if (d.label !== null && d.collapse === null)
          error(d.line, d.column, 'label="..." only applies with collapse')
        checkSelector(d, 'show')
        checkSelector(d, 'focus')
        checkSelector(d, 'collapse')
        stack.push(d)
        break
      case 'end': {
        const open = stack.pop()
        if (!open) error(d.line, d.column, '@prezl end with no matching open')
        else if (d.id !== null && d.id !== open.id)
          error(d.line, d.column, `@prezl end=${d.id} does not match open id=${open.id ?? '(none)'}`)
        break
      }
      case 'anchor':
        break
    }
  }

  for (const open of stack)
    error(open.line, open.column, `@prezl open${open.id ? ` [id=${open.id}]` : ''} was never closed`)

  return issues
}

// ---------------------------------------------------------------- targets

/** Split `path[#id][@line]` (either suffix order) into its parts. */
export function parseTarget(raw: string): { path: string; id: string | null; line: number | null } {
  let p = raw
  let id: string | null = null
  let line: number | null = null
  for (let k = 0; k < 2; k++) {
    const l = /@(\d+)$/.exec(p)
    if (l && Number(l[1]) > 0) {
      line = Number(l[1])
      p = p.slice(0, l.index)
    }
    const h = /#([\w-]+)$/.exec(p)
    if (h) {
      id = h[1]
      p = p.slice(0, h.index)
    }
  }
  return { path: p, id, line }
}

/** Project-root-relative form of a path written in prezl.yaml or a link. */
export function normaliseRootPath(p: string): string {
  return p.replace(/^(\.\/)+/, '').replace(/^\/(?!\/)/, '')
}

function checkTarget(
  raw: string,
  where: { line: number; column: number; endColumn: number },
  ctx: LintContext,
  resolvedPath: string,
): LintIssue[] {
  const out: LintIssue[] = []
  const { id } = parseTarget(raw)
  if (resolvedPath && !ctx.fileExists(resolvedPath))
    out.push({ ...where, message: `file not found: ${resolvedPath}`, severity: 'error' })
  if (id && ctx.anchorExists(id) === false)
    out.push({ ...where, message: `no @prezl id=${id} anywhere in the project`, severity: 'error' })
  return out
}

// ---------------------------------------------------------------- markdown

const EXTERNAL = /^(https?:|mailto:|tel:|ftp:|#)/

/** Check file links, `#id` anchors, images and `demo://` links in a
 *  markdown file. `mdDir` is the file's folder, relative to the project
 *  root ('' for the root), used for image paths. */
export function lintMarkdown(text: string, mdDir: string, ctx: LintContext): LintIssue[] {
  const issues: LintIssue[] = []
  const lines = text.split(/\r?\n/)
  let inFence = false
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence
      return
    }
    if (inFence) return
    for (const m of line.matchAll(/(!?)\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)) {
      const [, bang, href] = m
      const column = (m.index ?? 0) + m[0].indexOf('(') + 1
      const where = { line: i, column, endColumn: column + href.length }
      if (EXTERNAL.test(href)) continue
      if (href.startsWith('demo://')) {
        const id = href.slice('demo://'.length)
        if (!ctx.demoIds.has(id))
          issues.push({ ...where, message: `no demo with id "${id}" in prezl.yaml`, severity: 'error' })
        continue
      }
      const { path } = parseTarget(href)
      // Links resolve from the project root; images from the markdown
      // file's own folder unless they start with "/".
      const resolved =
        bang && !href.startsWith('/') ? joinPosix(mdDir, path) : normaliseRootPath(path)
      issues.push(...checkTarget(href, where, ctx, resolved))
    }
  })
  return issues
}

function joinPosix(dir: string, p: string): string {
  const parts = (dir ? `${dir}/${p}` : p).split('/')
  const out: string[] = []
  for (const part of parts) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

// ---------------------------------------------------------------- manifest

/** Every `id:` value in prezl.yaml. A superset of demo ids, which is all
 *  a "does this demo:// link go anywhere" check needs. */
export function demoIdsFromManifest(yaml: string): Set<string> {
  return new Set([...yaml.matchAll(/^\s*-?\s*id:\s*['"]?([\w.-]+)/gm)].map((m) => m[1]))
}

/** Check file paths (`open`, `src`, `file`, `logo`, cover shorthand) and
 *  `demo://` references in prezl.yaml. */
export function lintManifest(yaml: string, ctx: LintContext): LintIssue[] {
  const issues: LintIssue[] = []
  const lines = yaml.split(/\r?\n/)
  let coverIndent: number | null = null
  lines.forEach((line, i) => {
    if (/^\s*#/.test(line)) return
    const indent = line.search(/\S/)
    if (coverIndent !== null && indent >= 0 && indent <= coverIndent && !/^\s*-\s/.test(line.slice(coverIndent)))
      coverIndent = null

    const keyed = /^(\s*-?\s*)(open|src|file|logo|cover):\s*['"]?([^'"\s#{[][^'"\s]*)?/.exec(line)
    if (keyed && keyed[2] === 'cover' && !keyed[3]) {
      coverIndent = indent
      return
    }
    let value: string | undefined
    let column = 0
    if (keyed && keyed[3]) {
      value = keyed[3]
      column = line.indexOf(value, keyed[1].length + keyed[2].length)
    } else if (coverIndent !== null) {
      // Object-form demo item: `- demo: <id>`.
      const demoItem = /^(\s*-?\s*demo:\s*)['"]?([\w-]+)/.exec(line)
      if (demoItem) {
        const col = line.indexOf(demoItem[2], demoItem[1].length)
        if (!ctx.demoIds.has(demoItem[2]))
          issues.push({
            line: i,
            column: col,
            endColumn: col + demoItem[2].length,
            message: `no demo with id "${demoItem[2]}"`,
            severity: 'error',
          })
        return
      }
      // Shorthand item: `- path[#id][@line]` or `- demo://id`. Skip other
      // `key: value` lines of object-form items.
      const item = /^(\s*-\s*)['"]?([^'"\s{#][^'"\s]*)/.exec(line)
      if (item && !/^\s*-\s*\w+:(\s|$)/.test(line)) {
        value = item[2]
        column = item[1].length + (line[item[1].length] === '"' || line[item[1].length] === "'" ? 1 : 0)
      }
    }
    if (!value || value === '~' || value === 'null' || /^https?:/.test(value)) return
    const where = { line: i, column, endColumn: column + value.length }
    if (value.startsWith('demo://')) {
      const id = value.slice('demo://'.length)
      if (!ctx.demoIds.has(id))
        issues.push({ ...where, message: `no demo with id "${id}"`, severity: 'error' })
      return
    }
    issues.push(...checkTarget(value, where, ctx, normaliseRootPath(parseTarget(value).path)))
  })
  return issues
}
