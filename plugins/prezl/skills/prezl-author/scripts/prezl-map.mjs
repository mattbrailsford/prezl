#!/usr/bin/env node
// prezl-map — read a Prezl talk folder and report what the audience sees on
// each screen, plus authoring mistakes the app would only show at load time
// (or not at all, like a broken markdown link).
//
// Usage:
//   node prezl-map.mjs <talk-root> --screens <id,id,...> [--only timeline|screens|checks]
//
// <id,id,...> is the deck's flat screen order, read from prezl.yaml:
//   a stage with no steps is one screen (its id); a stage with steps is one
//   screen per step (<stage>.<step>). Example:
//   --screens structure,prompts.process,prompts.context,prompts.tools,agents
//
// No dependencies. Node 18+.

import fs from 'node:fs';
import path from 'node:path';

// ---------------------------------------------------------------- args

const args = process.argv.slice(2);
const root = args.find((a) => !a.startsWith('--'));
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
if (!root || !flag('screens')) {
  console.error(
    'usage: node prezl-map.mjs <talk-root> --screens <id,id,...> [--only timeline|screens|checks]\n' +
      'Screens are the flat order from prezl.yaml: "stage" for a stage with no steps, "stage.step" per step.',
  );
  process.exit(2);
}
const only = flag('only');
const screens = flag('screens').split(',').map((s) => s.trim()).filter(Boolean);
const stageOf = (id) => id.split('.')[0];
const ALL = new Set(screens.map((_, i) => i));

// ---------------------------------------------------------------- walk
// Mirrors the app's walker: skip build output and dotfolders except .prezl.

const IGNORED = new Set(['.git', '.svn', '.hg', 'node_modules', 'target', 'bin', 'obj', 'dist', '.idea', '.vscode']);
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|svg|mp4|mov|webm|mp3|wav|woff2?|ttf|otf|eot|zip|gz|pdf|db|sqlite|dll|exe)$/i;

function walk(dir, rel = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;
    if (IGNORED.has(name)) continue;
    if (name.startsWith('.') && name !== '.prezl') continue;
    const r = rel ? `${rel}/${name}` : name;
    if (entry.isDirectory()) out.push(...walk(path.join(dir, name), r));
    else if (!(rel === '' && /^prezl\.ya?ml$/.test(name))) out.push(r);
  }
  return out;
}

const allFiles = walk(root);
const fileSet = new Set(allFiles);
const textFiles = allFiles.filter((f) => !BINARY_EXT.test(f));
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// ---------------------------------------------------------------- selectors

const errors = [];
const warnings = [];

function indexOfScreen(id, side, where) {
  if (id.includes('.')) {
    const i = screens.indexOf(id);
    if (i < 0) errors.push(`${where}: unknown screen "${id}"`);
    return i;
  }
  const idx = screens.map((s, i) => (stageOf(s) === id ? i : -1)).filter((i) => i >= 0);
  if (!idx.length) {
    errors.push(`${where}: unknown stage "${id}"`);
    return -1;
  }
  return side === 'left' ? idx[0] : idx[idx.length - 1];
}

function parseSelector(raw, where) {
  const body = raw.replace(/^\[|\]$/g, '');
  const set = new Set();
  for (const part of body.split(',').map((p) => p.trim()).filter(Boolean)) {
    if (part.includes('...')) {
      const [l, r] = part.split('...').map((s) => s.trim());
      const a = l ? indexOfScreen(l, 'left', where) : 0;
      const b = r ? indexOfScreen(r, 'right', where) : screens.length - 1;
      if (a < 0 || b < 0) continue;
      if (a > b) errors.push(`${where}: inverted range ${part}`);
      for (let i = a; i <= b; i++) set.add(i);
    } else if (part.includes('.')) {
      const i = indexOfScreen(part, 'left', where);
      if (i >= 0) set.add(i);
    } else {
      const idx = screens.map((s, i) => (stageOf(s) === part ? i : -1)).filter((i) => i >= 0);
      if (!idx.length) errors.push(`${where}: unknown stage "${part}"`);
      idx.forEach((i) => set.add(i));
    }
  }
  return set;
}

// A flag (`focus`) means every screen; a selector means those screens.
const toSet = (val, where) => (val === true ? ALL : val ? parseSelector(val, where) : null);

// ---------------------------------------------------------------- directives

const DIRECTIVE = [
  /^(?:\/\/|#|--)\s*@(?:prezl|przl)\b(.*)$/,
  /^\/\*\s*@(?:prezl|przl)\b(.*?)\*\/$/,
  /^<!--\s*@(?:prezl|przl)\b(.*?)-->$/,
  /^@\*\s*@(?:prezl|przl)\b(.*?)\*@$/,
];

function parseAttrs(text) {
  const attrs = {};
  const re = /(\w+)(?:=(\[[^\]]*\]|"[^"]*"|\S+))?/g;
  let m;
  while ((m = re.exec(text))) attrs[m[1]] = m[2] === undefined ? true : m[2].replace(/^"|"$/g, '');
  return attrs;
}

const anchors = new Map(); // id -> "file:line"
const model = new Map(); // file -> { fileShow, fileFocus, regions[] }

for (const file of textFiles) {
  const lines = read(file).split(/\r?\n/);
  const info = { fileShow: ALL, fileFocus: null, regions: [] };
  const stack = [];
  let seenCode = false;
  lines.forEach((line, i) => {
    const n = i + 1;
    const where = `${file}:${n}`;
    const t = line.trim();
    const m = DIRECTIVE.map((re) => t.match(re)).find(Boolean);
    if (!m) {
      if (t && !/^(\/\/|#|--|\/\*|<!--|@\*)/.test(t)) seenCode = true;
      return;
    }
    const a = parseAttrs(m[1]);
    if ('file' in a) {
      if (seenCode) errors.push(`${where}: file= must come before any code`);
      info.fileShow = toSet(a.file, where) ?? ALL;
      info.fileFocus = 'focus' in a ? toSet(a.focus, where) : null;
      return;
    }
    if ('end' in a) {
      const open = stack.pop();
      if (!open) return errors.push(`${where}: end with no matching open`);
      if (a.end !== true && a.end !== open.id) errors.push(`${where}: end=${a.end} does not match open id=${open.id}`);
      open.end = n;
      info.regions.push(open);
      return;
    }
    if ('label' in a && !('collapse' in a)) errors.push(`${where}: label= needs collapse`);
    const opens = 'show' in a || 'focus' in a || 'collapse' in a;
    if (a.id) {
      if (anchors.has(a.id)) warnings.push(`${where}: id "${a.id}" also defined at ${anchors.get(a.id)} (first wins)`);
      else anchors.set(a.id, where);
    }
    if (!opens) return;
    const firstContent = lines.slice(i + 1).find((l) => l.trim() && !DIRECTIVE.some((re) => l.trim().match(re))) ?? '';
    stack.push({
      start: n,
      id: a.id,
      show: 'show' in a ? toSet(a.show, where) : null,
      focus: 'focus' in a ? toSet(a.focus, where) : null,
      collapse: 'collapse' in a ? toSet(a.collapse, where) : null,
      label: a.label,
      preview: firstContent.trim().slice(0, 60),
      parents: stack.slice(),
    });
  });
  stack.forEach((o) => errors.push(`${file}:${o.start}: open${o.id ? ` id=${o.id}` : ''} was never closed`));
  info.regions.sort((x, y) => x.start - y.start);
  model.set(file, info);
}

// Outer wins: a region shows on a screen only if it and every parent allow it.
const regionShown = (r, s) => [...r.parents, r].every((x) => !x.show || x.show.has(s));
const fileShown = (f, s) => model.get(f).fileShow.has(s);

// ---------------------------------------------------------------- formatting

function spans(set) {
  const idx = [...set].sort((a, b) => a - b);
  if (!idx.length) return 'never';
  if (idx.length === screens.length) return 'always';
  const out = [];
  let a = idx[0];
  let b = a;
  for (const i of idx.slice(1)) {
    if (i === b + 1) b = i;
    else {
      out.push([a, b]);
      a = b = i;
    }
  }
  out.push([a, b]);
  return out.map(([x, y]) => (x === y ? screens[x] : `${screens[x]} → ${screens[y]}`)).join(', ');
}

const managed = [...model.entries()].filter(
  ([, m]) => m.fileShow !== ALL || m.fileFocus || m.regions.length,
);

// ---------------------------------------------------------------- timeline

if (!only || only === 'timeline') {
  console.log('# Timeline (when each file is on screen)\n');
  for (const [file, m] of managed) {
    let line = `- ${file}: ${spans(m.fileShow)}`;
    if (m.fileFocus) line += ` | tinted: ${spans(new Set([...m.fileFocus].filter((s) => m.fileShow.has(s))))}`;
    console.log(line);
    for (const r of m.regions.filter((r) => r.show)) {
      const shown = new Set([...ALL].filter((s) => regionShown(r, s) && fileShown(file, s)));
      console.log(`    - L${r.start}${r.id ? ` (${r.id})` : ''} "${r.preview}": ${spans(shown)}`);
    }
  }
  const plain = [...model.keys()].filter((f) => !managed.some(([g]) => g === f));
  console.log(`\nAlways shown, no directives: ${plain.length} file(s)${plain.length ? ` (${plain.join(', ')})` : ''}\n`);
}

// ---------------------------------------------------------------- per screen

if (!only || only === 'screens') {
  console.log('# Screens (what changes on each one)\n');
  screens.forEach((id, s) => {
    console.log(`## ${s + 1}. ${id}`);
    const out = [];
    for (const [file, m] of model) {
      const now = fileShown(file, s);
      const before = s > 0 && fileShown(file, s - 1);
      if (now && !before && s > 0) out.push(`+ file ${file}`);
      if (!now && before) out.push(`- file ${file}`);
      if (now && m.fileFocus?.has(s)) out.push(`* tinted ${file}`);
      if (!now) continue;
      for (const r of m.regions) {
        const vis = regionShown(r, s);
        if (r.show && s > 0 && fileShown(file, s - 1)) {
          const prev = regionShown(r, s - 1);
          if (vis && !prev) out.push(`+ ${file}:${r.start} "${r.preview}"`);
          if (!vis && prev) out.push(`- ${file}:${r.start} "${r.preview}"`);
        }
        if (!vis) continue;
        if (r.focus?.has(s)) out.push(`* focus ${file}:${r.start} "${r.preview}"`);
        if (r.collapse?.has(s)) out.push(`~ folded ${file}:${r.start}${r.label ? ` "${r.label}"` : ` "${r.preview}"`}`);
      }
    }
    console.log(out.length ? out.join('\n') : '(no changes)');
    console.log('');
  });
  console.log('Key: + appears, - goes away, * highlighted, ~ folded\n');
}

// ---------------------------------------------------------------- checks

if (!only || only === 'checks') {
  const yamlName = ['prezl.yaml', 'prezl.yml'].find((n) => fs.existsSync(path.join(root, n)));
  const yaml = yamlName ? read(yamlName) : '';
  if (!yamlName) errors.push('no prezl.yaml at the talk root');

  // Every id: value in prezl.yaml. A superset of demo ids, which is fine for a
  // "does this demo:// link point anywhere" check.
  const yamlIds = new Set([...yaml.matchAll(/^\s*-?\s*id:\s*['"]?([\w.-]+)/gm)].map((m) => m[1]));

  const normalise = (p) => p.replace(/^(\.\/)+/, '').replace(/^\//, '');
  function checkTarget(raw, where, base = '') {
    let p = raw;
    let id;
    for (let k = 0; k < 2; k++) {
      const line = p.match(/@\d+$/);
      if (line) p = p.slice(0, line.index);
      const hash = p.match(/#([\w-]+)$/);
      if (hash) {
        id = hash[1];
        p = p.slice(0, hash.index);
      }
    }
    const rel = raw.startsWith('/') || !base ? normalise(p) : path.posix.normalize(`${base}/${p}`);
    if (!fileSet.has(rel) && !fs.existsSync(path.join(root, rel))) errors.push(`${where}: missing file "${rel}"`);
    if (id && !anchors.has(id)) errors.push(`${where}: no @prezl id=${id} anywhere`);
  }

  // prezl.yaml paths
  yaml.split(/\r?\n/).forEach((line, i) => {
    const m = line.match(/^\s*-?\s*(open|src|file|logo):\s*['"]?([^'"\s#][^'"\s]*)/);
    if (!m || /^https?:/.test(m[2]) || m[2] === '~') return;
    checkTarget(m[2], `${yamlName}:${i + 1} ${m[1]}`);
  });
  for (const m of yaml.matchAll(/demo:\/\/([\w-]+)/g))
    if (!yamlIds.has(m[1])) errors.push(`${yamlName}: demo://${m[1]} matches no demo id`);

  // markdown links and images
  for (const file of textFiles.filter((f) => f.endsWith('.md'))) {
    read(file).split(/\r?\n/).forEach((line, i) => {
      for (const m of line.matchAll(/(!?)\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)) {
        const [, bang, href] = m;
        const where = `${file}:${i + 1}`;
        if (/^(https?:|mailto:|tel:|ftp:|#)/.test(href)) continue;
        if (href.startsWith('demo://')) {
          const id = href.slice(7);
          if (!yamlIds.has(id)) errors.push(`${where}: demo://${id} matches no demo id`);
          continue;
        }
        checkTarget(href, where, bang ? path.posix.dirname(file) : '');
      }
    });
  }

  // Secrets that look unmasked
  for (const file of textFiles.filter((f) => /\.(json|ya?ml|env|config|xml|ini|toml)$/i.test(f) || /appsettings/i.test(f))) {
    read(file).split(/\r?\n/).forEach((line, i) => {
      const m = line.match(/["']?[\w]*(token|secret|password|apikey|api_key|accesskey|clientsecret)[\w]*["']?\s*[:=]\s*["']?([^"'\s,;]{12,})/i);
      if (m && !m[2].includes('*') && !/^(\$\{|<|your|xxx|changeme)/i.test(m[2]))
        warnings.push(`${file}:${i + 1}: looks like a real secret, mask it with ****`);
    });
  }

  console.log('# Checks\n');
  if (!errors.length && !warnings.length) console.log('All clear.');
  errors.forEach((e) => console.log(`ERROR ${e}`));
  warnings.forEach((w) => console.log(`WARN  ${w}`));
  if (errors.length) process.exitCode = 1;
}
