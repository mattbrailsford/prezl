#!/usr/bin/env node
// prezl-sync — track which source project a Prezl talk was copied from, and
// report what has changed in that source since the talk last synced.
//
// Usage:
//   node prezl-sync.mjs init   <talk-root> --source <source-root>
//   node prezl-sync.mjs status <talk-root> [--no-diff]
//   node prezl-sync.mjs mark   <talk-root>
//
// init    Writes <talk-root>/.prezl/source.json: the source path, its git
//         commit (if it is a git repo), a talk-file -> source-file map, and a
//         hash of every source file. Talk files with no same-path match in
//         the source are listed so they can be mapped by hand (renamed in the
//         talk) or left as null (talk-only).
// status  Lists source changes since the baseline, grouped by what they mean
//         for the talk, with diffs for files the talk uses (git only).
// mark    Moves the baseline to the source as it is now. Run after applying.
//
// No dependencies. Node 18+.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const [cmd, talkArg, ...rest] = process.argv.slice(2);
const flag = (name) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : undefined;
};
const has = (name) => rest.includes(`--${name}`);

if (!['init', 'status', 'mark'].includes(cmd) || !talkArg) {
  console.error(
    'usage:\n' +
      '  node prezl-sync.mjs init   <talk-root> --source <source-root>\n' +
      '  node prezl-sync.mjs status <talk-root> [--no-diff]\n' +
      '  node prezl-sync.mjs mark   <talk-root>',
  );
  process.exit(2);
}

const talk = path.resolve(talkArg);
const statePath = path.join(talk, '.prezl', 'source.json');

// ---------------------------------------------------------------- helpers

const IGNORED = new Set(['.git', '.svn', '.hg', 'node_modules', 'target', 'bin', 'obj', 'dist', '.idea', '.vscode']);
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|svg|mp4|mov|webm|mp3|wav|woff2?|ttf|otf|eot|zip|gz|pdf|db|sqlite|dll|exe|lock)$/i;
const MAX_BYTES = 1024 * 1024;

function walk(dir, { keepPrezl = false } = {}, rel = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = entry.name;
    if (IGNORED.has(name)) continue;
    if (name.startsWith('.') && !(keepPrezl && name === '.prezl')) continue;
    const r = rel ? `${rel}/${name}` : name;
    const full = path.join(dir, name);
    if (entry.isDirectory()) out.push(...walk(full, { keepPrezl }, r));
    else if (!BINARY_EXT.test(name) && fs.statSync(full).size <= MAX_BYTES) out.push(r);
  }
  return out;
}

const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16);

function git(cwd, ...args) {
  try {
    return execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

const gitHead = (src) => git(src, 'rev-parse', 'HEAD')?.trim() || null;
const gitDirty = (src) => !!git(src, 'status', '--porcelain', '--', '.')?.trim();

function sourceHashes(src) {
  const hashes = {};
  for (const f of walk(src)) hashes[f] = hash(path.join(src, f));
  return hashes;
}

const loadState = () => {
  if (!fs.existsSync(statePath)) {
    console.error(`No ${path.relative(process.cwd(), statePath)}. Run "init" first.`);
    process.exit(2);
  }
  return JSON.parse(fs.readFileSync(statePath, 'utf8'));
};
const saveState = (s) => {
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(s, null, 2) + '\n');
};
const resolveSource = (state) => path.resolve(talk, state.source);

// ---------------------------------------------------------------- init

if (cmd === 'init') {
  const srcArg = flag('source');
  if (!srcArg) {
    console.error('init needs --source <source-root>');
    process.exit(2);
  }
  const src = path.resolve(srcArg);
  const previous = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : null;
  const talkFiles = walk(talk).filter((f) => !/^prezl\.ya?ml$/.test(f));
  const files = {};
  const unmapped = [];
  for (const f of talkFiles) {
    if (previous?.files && f in previous.files) files[f] = previous.files[f];
    else if (fs.existsSync(path.join(src, f))) files[f] = f;
    else {
      files[f] = null;
      unmapped.push(f);
    }
  }
  const state = {
    source: path.relative(talk, src) || '.',
    commit: gitHead(src),
    syncedAt: new Date().toISOString(),
    files,
    hashes: sourceHashes(src),
  };
  saveState(state);
  console.log(`Wrote ${path.relative(process.cwd(), statePath)}`);
  console.log(`Source: ${src}${state.commit ? ` @ ${state.commit.slice(0, 10)}` : ' (not a git repo: hashes only, no diffs)'}`);
  if (state.commit && gitDirty(src)) console.log('Note: the source has uncommitted changes. They count as part of the baseline.');
  console.log(`Mapped ${talkFiles.length - unmapped.length} of ${talkFiles.length} talk files by path.`);
  if (unmapped.length) {
    console.log('\nNo same-path source file (edit "files" in source.json: set the source path if renamed, leave null if talk-only):');
    unmapped.forEach((f) => console.log(`  ${f}`));
  }
  process.exit(0);
}

// ---------------------------------------------------------------- mark

if (cmd === 'mark') {
  const state = loadState();
  const src = resolveSource(state);
  state.commit = gitHead(src);
  state.syncedAt = new Date().toISOString();
  state.hashes = sourceHashes(src);
  // Keep the map in step with talk files added or removed since init.
  const talkFiles = new Set(walk(talk).filter((f) => !/^prezl\.ya?ml$/.test(f)));
  for (const f of Object.keys(state.files)) if (!talkFiles.has(f)) delete state.files[f];
  const added = [];
  for (const f of talkFiles)
    if (!(f in state.files)) {
      state.files[f] = fs.existsSync(path.join(src, f)) ? f : null;
      if (!state.files[f]) added.push(f);
    }
  saveState(state);
  if (state.commit && gitDirty(src))
    console.log('Note: the source has uncommitted changes. They count as synced, but later diffs for those files will still show them until they are committed.');
  console.log(`Baseline moved to ${state.commit ? state.commit.slice(0, 10) : 'current file hashes'} at ${state.syncedAt}.`);
  if (added.length) console.log(`New talk files with no source match (left null): ${added.join(', ')}`);
  const missing = Object.entries(state.files).filter(([, s]) => s && !fs.existsSync(path.join(src, s)));
  if (missing.length) {
    console.log('\nTalk files whose mapped source file no longer exists (fix "files" in source.json):');
    missing.forEach(([t, s]) => console.log(`  ${t} → ${s}`));
  }
  process.exit(0);
}

// ---------------------------------------------------------------- status

const state = loadState();
const src = resolveSource(state);
if (!fs.existsSync(src)) {
  console.error(`Source not found at ${src}. Update "source" in source.json.`);
  process.exit(2);
}

// source path -> talk paths that use it
const usedBy = new Map();
for (const [t, s] of Object.entries(state.files)) if (s) usedBy.set(s, [...(usedBy.get(s) ?? []), t]);

const changes = []; // { kind: 'M'|'A'|'D'|'R', path, from? }
const head = gitHead(src);
const useGit = state.commit && head && git(src, 'cat-file', '-e', `${state.commit}^{commit}`) !== null;

if (useGit) {
  // Commit -> working tree, so uncommitted edits count too.
  const out = git(src, 'diff', '--name-status', '-M', '--relative', state.commit) ?? '';
  for (const line of out.split('\n').filter(Boolean)) {
    const [status, a, b] = line.split('\t');
    if (status.startsWith('R')) changes.push({ kind: 'R', from: a, path: b });
    else changes.push({ kind: status[0], path: a });
  }
  const untracked = git(src, 'ls-files', '--others', '--exclude-standard') ?? '';
  for (const f of untracked.split('\n').filter(Boolean)) changes.push({ kind: 'A', path: f });
} else {
  const now = sourceHashes(src);
  for (const [f, h] of Object.entries(now)) {
    if (!(f in state.hashes)) changes.push({ kind: 'A', path: f });
    else if (state.hashes[f] !== h) changes.push({ kind: 'M', path: f });
  }
  for (const f of Object.keys(state.hashes)) if (!(f in now)) changes.push({ kind: 'D', path: f });
}

// Drop noise the talk would never want, and anything already synced: git
// compares against the baseline commit, but uncommitted edits present at the
// last init/mark are part of the baseline too, so trust the stored hashes.
const currentHash = (f) => {
  const full = path.join(src, f);
  return fs.existsSync(full) ? hash(full) : null;
};
const alreadySynced = (c) =>
  c.kind === 'D'
    ? !(c.path in state.hashes)
    : state.hashes[c.path] !== undefined && state.hashes[c.path] === currentHash(c.path) && (!c.from || !(c.from in state.hashes));
const relevant = changes.filter(
  (c) => !c.path.split('/').some((p) => IGNORED.has(p)) && !BINARY_EXT.test(c.path) && !(useGit && alreadySynced(c)),
);

const inTalk = [];
const renamedOrGone = [];
const newFiles = [];
const otherChanged = [];
for (const c of relevant) {
  const users = usedBy.get(c.from ?? c.path);
  if (users && (c.kind === 'D' || c.kind === 'R')) renamedOrGone.push({ ...c, users });
  else if (users) inTalk.push({ ...c, users });
  else if (c.kind === 'A' || c.kind === 'R') newFiles.push(c);
  else otherChanged.push(c);
}

console.log(`# Source changes since ${state.syncedAt.slice(0, 10)}`);
console.log(
  `Source: ${src}` +
    (useGit ? ` (${state.commit.slice(0, 10)} → ${head.slice(0, 10)}${gitDirty(src) ? ' + uncommitted' : ''})` : ' (hash compare, no diffs available)'),
);
if (state.commit && !useGit) console.log('Note: the baseline commit is not in this repo any more (rebased?). Fell back to hashes.');
if (!relevant.length) {
  console.log('\nNothing has changed. The talk is in sync.');
  process.exit(0);
}

const list = (title, items, fmt) => {
  if (!items.length) return;
  console.log(`\n## ${title} (${items.length})`);
  items.forEach((c) => console.log(`- ${fmt(c)}`));
};
list('Changed files the talk uses', inTalk, (c) => `${c.path} → talk: ${c.users.join(', ')}`);
list('Renamed or deleted files the talk uses', renamedOrGone, (c) =>
  c.kind === 'R' ? `${c.from} renamed to ${c.path} → talk: ${c.users.join(', ')}` : `${c.path} deleted → talk: ${c.users.join(', ')}`,
);
list('New source files (not in the talk)', newFiles, (c) => (c.kind === 'R' ? `${c.path} (renamed from ${c.from})` : c.path));
list('Changed files the talk does not use', otherChanged, (c) => `${c.kind === 'D' ? 'deleted ' : ''}${c.path}`);

if (useGit && !has('no-diff') && inTalk.length + renamedOrGone.length) {
  console.log('\n# Diffs for files the talk uses');
  for (const c of [...inTalk, ...renamedOrGone]) {
    const d = git(src, 'diff', '-M', '--relative', state.commit, '--', ...(c.from ? [c.from, c.path] : [c.path]));
    if (d?.trim()) console.log(`\n${d.trim()}`);
    else if (c.kind === 'A' || !d) {
      // Untracked or otherwise not diffable against the commit.
      console.log(`\n--- ${c.path}: no diff against the baseline commit; compare the file with the talk copy directly.`);
    }
  }
}
