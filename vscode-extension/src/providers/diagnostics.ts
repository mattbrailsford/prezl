import * as fs from 'fs'
import * as path from 'path'
import * as vscode from 'vscode'
import type { DirectiveIndex } from '../directiveIndex'
import { findManifest, loadProject } from '../project'
import {
  demoIdsFromManifest,
  lintDirectives,
  lintManifest,
  lintMarkdown,
  type LintContext,
  type LintIssue,
} from '../lint'

const DEBOUNCE_MS = 300
const SKIP_DIRS = /[\\/](node_modules|\.git|bin|obj|dist|target)[\\/]/

/**
 * Squiggles for authoring mistakes, as you type: unknown stage or step ids,
 * unbalanced `end`s, `file=` after code, broken file / anchor / demo links
 * in markdown and prezl.yaml. The checks live in `../lint` (shared with the
 * tests); this class decides which documents to check and when.
 *
 * Only open documents inside a Prezl project are checked, like most
 * linters. Disable with the `prezl.diagnostics.enable` setting.
 */
export class PrezlDiagnostics implements vscode.Disposable {
  private readonly collection = vscode.languages.createDiagnosticCollection('prezl')
  private readonly timers = new Map<string, NodeJS.Timeout>()
  private readonly subscriptions: vscode.Disposable[] = []

  constructor(private readonly index: DirectiveIndex) {
    this.subscriptions.push(
      this.collection,
      vscode.workspace.onDidOpenTextDocument((d) => this.schedule(d)),
      vscode.workspace.onDidChangeTextDocument((e) => this.schedule(e.document)),
      vscode.workspace.onDidCloseTextDocument((d) => {
        this.cancel(d.uri)
        this.collection.delete(d.uri)
      }),
      // A save can add or remove anchors other files link to.
      vscode.workspace.onDidSaveTextDocument(() => this.recheckAllSoon()),
      vscode.workspace.onDidCreateFiles(() => this.recheckAllSoon()),
      vscode.workspace.onDidDeleteFiles(() => this.recheckAllSoon()),
      vscode.workspace.onDidRenameFiles(() => this.recheckAllSoon()),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration('prezl')) this.recheckAll()
      }),
    )
    this.recheckAll()
  }

  /** Re-check every open document (e.g. after prezl.yaml changed). */
  recheckAll(): void {
    for (const doc of vscode.workspace.textDocuments) this.schedule(doc, 0)
  }

  private recheckAllSoon(): void {
    // Give the directive index a moment to re-read the saved file.
    for (const doc of vscode.workspace.textDocuments) this.schedule(doc, 500)
  }

  private schedule(doc: vscode.TextDocument, delay = DEBOUNCE_MS): void {
    if (doc.uri.scheme !== 'file') return
    const key = doc.uri.toString()
    this.cancel(doc.uri)
    this.timers.set(
      key,
      setTimeout(() => {
        this.timers.delete(key)
        void this.check(doc)
      }, delay),
    )
  }

  private cancel(uri: vscode.Uri): void {
    const key = uri.toString()
    const t = this.timers.get(key)
    if (t) clearTimeout(t)
    this.timers.delete(key)
  }

  private async check(doc: vscode.TextDocument): Promise<void> {
    if (doc.isClosed) return
    const enabled = vscode.workspace
      .getConfiguration('prezl', doc.uri)
      .get<boolean>('diagnostics.enable', true)
    const folder = vscode.workspace.getWorkspaceFolder(doc.uri)
    const manifestUri = folder && enabled ? await findManifest(folder) : null
    if (!manifestUri) {
      this.collection.delete(doc.uri)
      return
    }
    const root = path.dirname(manifestUri.fsPath)
    const rel = path.relative(root, doc.uri.fsPath)
    if (rel.startsWith('..') || path.isAbsolute(rel) || SKIP_DIRS.test(`/${rel}`)) {
      this.collection.delete(doc.uri)
      return
    }

    const text = doc.getText()
    const isManifest = doc.uri.fsPath === manifestUri.fsPath
    const isMarkdown = doc.languageId === 'markdown' || /\.md$/i.test(rel)
    const hasDirectives = /@(?:prezl|przl)\b/.test(text)
    if (!isManifest && !isMarkdown && !hasDirectives) {
      this.collection.delete(doc.uri)
      return
    }

    const ctx = await this.context(manifestUri, root, isManifest ? text : undefined)
    if (doc.isClosed) return

    const issues: LintIssue[] = []
    if (isManifest) issues.push(...lintManifest(text, ctx))
    else {
      if (hasDirectives) issues.push(...lintDirectives(text, ctx))
      if (isMarkdown) {
        const dir = path.dirname(rel).split(path.sep).join('/')
        issues.push(...lintMarkdown(text, dir === '.' ? '' : dir, ctx))
      }
    }
    this.collection.set(doc.uri, issues.map((i) => toDiagnostic(doc, i)))
  }

  private async context(
    manifestUri: vscode.Uri,
    root: string,
    manifestText?: string,
  ): Promise<LintContext> {
    // An unsaved prezl.yaml is checked against its own buffer; everything
    // else uses the file on disk, which is what Prezl itself will load.
    const project = await loadProject(manifestUri)
    let yaml = manifestText
    if (yaml === undefined) {
      try {
        yaml = new TextDecoder('utf-8').decode(await vscode.workspace.fs.readFile(manifestUri))
      } catch {
        yaml = ''
      }
    }
    await this.index.ensurePopulated()
    return {
      screens: project ? project.orderedScreenIds : null,
      fileExists: (rel) => fs.existsSync(path.join(root, rel)),
      anchorExists: (id) => this.index.findById(id).length > 0,
      demoIds: demoIdsFromManifest(yaml),
    }
  }

  dispose(): void {
    for (const t of this.timers.values()) clearTimeout(t)
    this.timers.clear()
    for (const s of this.subscriptions) s.dispose()
  }
}

function toDiagnostic(doc: vscode.TextDocument, issue: LintIssue): vscode.Diagnostic {
  const line = Math.min(issue.line, doc.lineCount - 1)
  const lineLength = doc.lineAt(line).text.length
  const start = Math.min(issue.column, lineLength)
  const end = Math.max(start, Math.min(issue.endColumn ?? lineLength, lineLength))
  const d = new vscode.Diagnostic(
    new vscode.Range(line, start, line, end),
    issue.message,
    issue.severity === 'error' ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning,
  )
  d.source = 'prezl'
  return d
}
