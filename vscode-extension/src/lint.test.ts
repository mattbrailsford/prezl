// Runs under the root Vitest suite (`pnpm test` at the repo root). Excluded
// from the extension's own tsconfig, which has no vitest types.
import { describe, expect, it } from 'vitest'
import {
  demoIdsFromManifest,
  lintDirectives,
  lintManifest,
  lintMarkdown,
  parseTarget,
  selectorErrors,
  type LintContext,
} from './lint'

const SCREENS = ['intro', 'build.model', 'build.api', 'ship']

const ctx = (overrides: Partial<LintContext> = {}): LintContext => ({
  screens: SCREENS,
  fileExists: (rel) => ['src/a.ts', 'src/b.ts', '.prezl/logo.svg', '.prezl/videos/v.mp4'].includes(rel),
  anchorExists: (id) => ['setup', 'Queue'].includes(id),
  demoIds: new Set(['tour']),
  ...overrides,
})

const messages = (issues: { message: string }[]) => issues.map((i) => i.message)

describe('selectorErrors', () => {
  it('accepts stages, steps, lists and ranges', () => {
    expect(selectorErrors('intro', SCREENS)).toEqual([])
    expect(selectorErrors('build.api', SCREENS)).toEqual([])
    expect(selectorErrors('intro, build.api', SCREENS)).toEqual([])
    expect(selectorErrors('build...', SCREENS)).toEqual([])
    expect(selectorErrors('...build.model', SCREENS)).toEqual([])
    expect(selectorErrors('intro...ship', SCREENS)).toEqual([])
  })

  it('reports unknown ids and inverted ranges', () => {
    expect(selectorErrors('buld', SCREENS)).toEqual(['unknown stage id: buld'])
    expect(selectorErrors('build.tools', SCREENS)).toEqual(['unknown step id: build.tools'])
    expect(selectorErrors('ship...intro', SCREENS)).toEqual(['inverted range: ship...intro'])
    expect(selectorErrors(' ', SCREENS)).toEqual(['empty selector'])
  })
})

describe('lintDirectives', () => {
  it('passes a well-formed file', () => {
    const text = [
      '// @prezl file=[build...] focus=[build.model]',
      'namespace Shop;',
      '// @prezl id=Queue',
      'class Queue {',
      '  // @prezl id=body show=[build.api...] focus=[build.api]',
      '  void Run() {}',
      '  // @prezl end=body',
      '  // @prezl collapse=[build.model] label="Helpers"',
      '  void Help() {}',
      '  // @prezl end',
      '}',
    ].join('\n')
    expect(lintDirectives(text, ctx())).toEqual([])
  })

  it('points at unknown screens inside the selector', () => {
    const issues = lintDirectives('x\n// @prezl show=[buidl]\ny\n// @prezl end', ctx())
    expect(messages(issues)).toEqual(['unknown stage id: buidl'])
    expect(issues[0].line).toBe(1)
    expect(issues[0].column).toBe('// @prezl '.length)
  })

  it('skips selector checks when there is no manifest', () => {
    expect(lintDirectives('// @prezl show=[nope]\nx\n// @prezl end', { screens: null })).toEqual([])
  })

  it('reports structure problems the runtime would show', () => {
    expect(messages(lintDirectives('x\n// @prezl end', ctx()))).toEqual(['@prezl end with no matching open'])
    expect(messages(lintDirectives('// @prezl id=a show=[intro]\nx', ctx()))).toEqual([
      '@prezl open [id=a] was never closed',
    ])
    expect(messages(lintDirectives('// @prezl id=a show=[intro]\nx\n// @prezl end=b', ctx()))).toEqual([
      '@prezl end=b does not match open id=a',
    ])
    expect(messages(lintDirectives('code\n// @prezl file=[intro]', ctx()))).toEqual([
      '@prezl file=[...] must appear before any code',
    ])
    expect(messages(lintDirectives('// @prezl show=[intro] label="x"\ny\n// @prezl end', ctx()))).toEqual([
      'label="..." only applies with collapse',
    ])
  })

  it('warns about attributes Prezl would silently ignore', () => {
    const issues = lintDirectives('// @prezl show=[intro] colapse\ny\n// @prezl end', ctx())
    expect(issues).toHaveLength(1)
    expect(issues[0].severity).toBe('warning')
    expect(issues[0].message).toContain('colapse')
  })

  it('works with every comment style', () => {
    for (const open of ['<!-- @prezl show=[nope] -->', '# @prezl show=[nope]', '@* @prezl show=[nope] *@', '/* @prezl show=[nope] */']) {
      expect(messages(lintDirectives(`${open}\nx\n// @prezl end`, ctx()))).toEqual(['unknown stage id: nope'])
    }
  })
})

describe('parseTarget', () => {
  it('peels #id and @line in either order', () => {
    expect(parseTarget('src/a.ts')).toEqual({ path: 'src/a.ts', id: null, line: null })
    expect(parseTarget('src/a.ts#setup')).toEqual({ path: 'src/a.ts', id: 'setup', line: null })
    expect(parseTarget('src/a.ts@12')).toEqual({ path: 'src/a.ts', id: null, line: 12 })
    expect(parseTarget('src/a.ts#setup@12')).toEqual({ path: 'src/a.ts', id: 'setup', line: 12 })
    expect(parseTarget('node_modules/@types/x.ts').path).toBe('node_modules/@types/x.ts')
  })
})

describe('lintMarkdown', () => {
  it('flags missing files, anchors and demos, and leaves good links alone', () => {
    const md = [
      '* [Good](/src/a.ts#setup)',
      '* [Typo in folder](/src/heRabbitHole/a.ts)',
      '* [Bad anchor](src/b.ts#nope)',
      '* [Demo](demo://tour)',
      '* [Bad demo](demo://tuor)',
      '* [Web](https://example.com) and [heading](#intro)',
      '![logo](logo.svg)',
      '```',
      '[not a link](/nowhere.ts)',
      '```',
    ].join('\n')
    const issues = lintMarkdown(md, '.prezl', ctx())
    expect(messages(issues)).toEqual([
      'file not found: src/heRabbitHole/a.ts',
      'no @prezl id=nope anywhere in the project',
      'no demo with id "tuor" in prezl.yaml',
    ])
    expect(issues[0].line).toBe(1)
    expect(md.split('\n')[1].slice(issues[0].column, issues[0].endColumn)).toBe('/src/heRabbitHole/a.ts')
  })

  it('resolves images from the markdown file’s folder', () => {
    expect(messages(lintMarkdown('![x](missing.png)', '.prezl', ctx()))).toEqual([
      'file not found: .prezl/missing.png',
    ])
  })

  it('skips anchor checks while the index is not ready', () => {
    expect(lintMarkdown('[x](src/a.ts#whatever)', '', ctx({ anchorExists: () => undefined }))).toEqual([])
  })
})

describe('lintManifest', () => {
  const yaml = [
    'name: Talk',
    'logo: .prezl/logo.svg',
    'stages:',
    '  - id: intro',
    '    open: src/a.ts#setup',
    '    demo:',
    '      id: tour',
    '      type: video',
    '      src: .prezl/videos/missing.mp4',
    '    cover:',
    '      - src/b.ts',
    '      - src/gone.ts',
    '      - demo://tour',
    '      - demo://nope',
    '      - file: src/a.ts',
    '        title: A',
    '      - demo: tuor',
    '  - id: build',
    '    open: ./src/nothere.ts',
    '    steps:',
    '      - model',
    '      - id: api',
    '        open: { id: setup }',
    '  - id: ship',
    '    open: ~',
    '    demo:',
    '      type: url',
    '      src: https://example.com',
  ].join('\n')

  it('flags missing paths and unknown demo ids, with the right spans', () => {
    const issues = lintManifest(yaml, ctx({ demoIds: demoIdsFromManifest(yaml) }))
    expect(messages(issues)).toEqual([
      'file not found: .prezl/videos/missing.mp4',
      'file not found: src/gone.ts',
      'no demo with id "nope"',
      'no demo with id "tuor"',
      'file not found: src/nothere.ts',
    ])
    const lines = yaml.split('\n')
    for (const i of issues) expect(lines[i.line].slice(i.column, i.endColumn)).not.toBe('')
    expect(lines[issues[0].line].slice(issues[0].column, issues[0].endColumn)).toBe('.prezl/videos/missing.mp4')
  })
})
