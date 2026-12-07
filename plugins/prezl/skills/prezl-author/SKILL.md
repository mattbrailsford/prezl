---
name: prezl-author
description: Turn an existing codebase into a Prezl code presentation, or change a Prezl talk that already exists. Use when the user wants to present code with Prezl, break a project into stages and steps, strip a project down for a talk, write prezl.yaml or @prezl directives, or come back to a talk to refactor it (reorder, add, rename or remove a stage or step, change when code appears or is highlighted), or resync it after the source project it was made from has changed (find what changed and propose updates). Also use when they mention practising a talk and want the code to show differently.
---

# Prezl author

Prezl is a fake code editor for talks. A talk folder holds code plus a `prezl.yaml`. The presenter walks through **screens** in order. `@prezl` comments in the code decide what shows, what is highlighted and what is folded on each screen.

The core idea behind every talk:

- **The source project is the end state.** It has everything the talk builds up to.
- **The talk folder is a separate, trimmed copy.** It holds every version of the code at once, and directives pick what shows on each screen.
- **The talk folder does not have to build.** It only has to read well. Two versions of the same method can sit side by side. JSON can have comments. Imports can go.

This skill has three modes. Pick one before doing anything:

- **Setup mode**: there is no `prezl.yaml` yet, or the user wants to start over. Go to [Setup mode](#setup-mode).
- **Edit mode**: the talk folder already has a `prezl.yaml` and the user wants it to show differently. Go to [Edit mode](#edit-mode).
- **Resync mode**: the source project has changed and the talk should catch up. Go to [Resync mode](#resync-mode).

Read [references/narrative.md](references/narrative.md) before planning or reordering a talk. Read [references/scheme.md](references/scheme.md) before writing any directive or YAML. Read [references/patterns.md](references/patterns.md) before deciding how code appears across screens. Read [references/stripping.md](references/stripping.md) before copying code into a talk.

## The map script

`scripts/prezl-map.mjs` reads a talk folder and prints three things: when each file and region is on screen, what changes on each screen, and the mistakes it finds (unknown stage ids, unbalanced `end`s, broken markdown links, missing files in `prezl.yaml`, `demo://` links that go nowhere, secrets that look unmasked). It needs Node 18+ and no packages.

```bash
node <skill-dir>/scripts/prezl-map.mjs <talk-root> --screens <screen,screen,...> [--only timeline|screens|checks]
```

`--screens` is the deck's flat screen order from `prezl.yaml`. A stage with no steps is one screen named by its id. A stage with steps is one screen per step, named `<stage>.<step>`. Example: `--screens intro,build.model,build.api,ship`.

Run it at the end of setup and before and after every change in edit or resync mode. Exit code 1 means it found errors.

## The sync script

`scripts/prezl-sync.mjs` remembers which source project the talk came from, and finds what changed there since the talk last caught up. It stores its state in `.prezl/source.json`: the source path, the git commit (if the source is a git repo), a map from each talk file to its source file, and a hash of every source file.

```bash
node <skill-dir>/scripts/prezl-sync.mjs init   <talk-root> --source <source-root>   # record the baseline
node <skill-dir>/scripts/prezl-sync.mjs status <talk-root> [--no-diff]             # what changed since
node <skill-dir>/scripts/prezl-sync.mjs mark   <talk-root>                         # move the baseline to now
```

`status` groups changes by what they mean for the talk: changed files the talk uses (with diffs when the source is in git), renamed or deleted files the talk uses, new source files, and changed files the talk does not use. Without git it can say *which* files changed but not *how*, so compare the source file with the talk copy directly.

In the `files` map, a talk file renamed during stripping maps to its source path, and a talk-only file (one that does not exist in the source) maps to `null`.

## Setup mode

Work through these steps in order. Do not skip the approval in step 4: it is much cheaper to fix the plan than the directives.

### 1. Read the source first

Before asking anything, learn the project: README, folder layout, the main entry points, recent git history, and which files do the interesting work. You want to walk into the interview with a proposal, so the user reacts to a draft instead of inventing a talk from nothing.

### 2. Ask only what you cannot work out

The user brings the talk's shape at the level they think in: usually the top-level sections, maybe a sentence on each. **You work out the rest and propose it.** Do not make them design the breakdown by answering questions.

Ask one question per message, and only for what the source cannot tell you:

1. **The sections**, if they did not give them. Propose a list from what you read in step 1 rather than asking an open question.
2. **The point and the time slot**, if not obvious. One sentence for the point; the slot decides how much code fits.
3. **Where the talk folder goes.** Never write into the source project. Default to a sibling folder.

If the user has slides, notes or an abstract, ask for them first. They usually answer all of this in one go.

### 3. Work out the story, then the reveal

The reveal order comes from the **story**, not from the code's structure. Code shows up on a screen because the audience now needs it to follow the talk, never just because it exists or because something depends on it. So understand the flow of the talk first, and only then decide what appears where. Read [references/narrative.md](references/narrative.md) before this step.

**First, the story.** Write the talk as a chain of screens, one line each: what the audience is wondering on arrival, what this screen shows them, and what it leaves open that pulls them into the next screen. Typical shapes:

- **Problem, then fix.** Each section exists because the one before it had a limit (prompts give vague answers, so add context; names come out wrong, so add tools; the hand-written steps are rigid, so hand them to an agent).
- **Follow the data.** Within a section, reveal in the order a request or event actually travels (content saved, then queued, then processed, then the user notified), so the audience can trace it.
- **Outside in.** Show the thing working (a demo) or the call site first, then open up how it works.

The sections the user gave are the spine. Your job is the links between them and the beats inside them. If the user's sections do not connect (no reason given for moving from one to the next), point it out and suggest the missing link.

**Then, the reveal.** For each beat of the story, decide from the code:

- **The steps inside each section.** One step per beat that deserves a pause. Leave a section as one screen when its idea lands in one go. Git history, folders and classes that build on each other hint at the pieces, but the story decides where the pauses go.
- **What arrives on each screen.** Exactly the files, lines, packages and config keys that beat needs, and nothing it does not. Code that is needed to compile but not to follow the beat waits, folds, or is cut.
- **What leaves.** Code from an approach a later section replaces. This decides the swap and retire patterns.
- **What the presenter points at.** One or two focus regions per screen, on the code that answers that screen's question.
- **What folds.** Long methods that read better as an outline first; helpers the talk never discusses.
- **Where demos fit.** Where the audience should *see* it before or after they read it: usually the end of a section (proof it works), sometimes the start of the talk (what we are building).
- **What to cut.** Files and code that no beat needs.

Where the story supports more than one sensible order, do not guess silently. Pick one, and offer the alternatives as short options with a one-line trade-off and your recommendation. Typical forks:

- Split a section into steps, or show it in one go.
- Introduce a building block on its own screen (before it is used), or alongside the code that uses it (when the audience first needs it).
- Swap an old approach out in place (same file, `show=` per section), or add the new one in new files and retire the old ones.
- Tell a section bottom-up (building blocks first) or top-down (the call site first, then drill in).
- Demo before the code (here is what it does, now how) or after (here is how, now watch it).

### 4. Write the plan and get a yes

Write `.prezl/talk-plan.md` in the talk folder (it is loaded by Prezl but hidden from the explorer). It holds:

- **The story**: one line per screen saying what the audience is wondering, what the screen shows, and what it leaves open for the next.
- **The reveal table**: one row per file, with when it arrives, when it leaves (if ever), and when it is highlighted.
- **In-file changes**: lines or methods that appear, change or swap within files, and on which screen.
- The stripping decisions (what was cut, renamed, inlined or masked) so a later source sync knows what to leave out.
- The demos and where each one plays.

Show the user the story first, then the reveal table, with any open options next to the rows they affect, and wait for a yes before writing code. Expect a round or two of changes here: that is the cheap place to make them. Edit mode keeps this file up to date, so it stays the single source of truth for the talk's shape.

### 5. Copy and strip

Copy only the files the plan needs, plus a few untouched files that make the project feel real (views, styles, config). Follow [references/stripping.md](references/stripping.md). Mask every secret.

Then run the sync script's `init` against the source. Fix the `files` map in `.prezl/source.json` for any file you renamed, and leave talk-only files as `null`. This baseline is what resync mode compares against later.

### 6. Layer the directives

Use the named patterns in [references/patterns.md](references/patterns.md). Each row of the reveal table maps to one pattern. Rules that matter most:

- Highlight only the change, and only on the screen it arrives.
- Use `file=` for whole files and `show=` for lines.
- Use open-ended ranges (`[build...]`) for "from here on", so adding a later stage does not need edits.
- Give long or swapped regions an `id=` and close them with `end=<id>`.
- Put an `id=` anchor on every class or function the audience will hear named, so the name becomes a click-to-jump link in other files.

### 7. Write the agenda and `prezl.yaml`

- One markdown file, `.prezl/README.md`, sliced per screen with `show=`. Each slice is the presenter's agenda for that screen. See the agenda section in [references/patterns.md](references/patterns.md).
- `prezl.yaml` with `name`, optional `logo`, `projects:` if the code has more than one project, and the stages. Default to `reset: true` on every stage and `open: .prezl/README.md` on every stage (or on every step when steps need their own slice).
- Demos with an `id:` so the agenda can link to them with `demo://<id>`.

### 8. List the demos to record

Give the user a list of videos to record: file name under `.prezl/videos/`, what it should show, and roughly where to put cue points (moments to pause and talk). Mark which ones are already referenced in `prezl.yaml`.

### 9. Check

Run the map script. Fix every error. Read the `screens` output from top to bottom next to the story in the talk plan, as if you were the audience: every screen should add something that answers its question, nothing should appear before the story needs it, and every highlight should be on the code that screen is about. Then ask the user to open the folder in Prezl and step through it: the app shows any parse errors in an overlay.

## Edit mode

The user is usually practising and wants something to show differently. Keep changes small and tell them exactly which screens to re-practise.

### 1. Load the current shape

1. Read `prezl.yaml` and work out the screen list.
2. Read `.prezl/talk-plan.md` if it exists. If it does not, offer to write one from the current state first (the map script output in the next step gives you most of it).
3. Run the map script and keep its output. This is the **before** picture.
4. If `.prezl/source.json` exists, run the sync script's `status` with `--no-diff`. If the source has moved on, mention it in one line and offer a resync, but do not mix a resync into the user's edit unless they say so.

### 2. Turn the request into concrete edits

Restate what the user asked as a list of edits to specific files and lines. If the request is vague ("make the tools bit clearer"), propose one or two options and ask.

Check each edit against the story in `.prezl/talk-plan.md`. Moving code earlier can reveal it before the audience has a reason to care; moving it later can leave a screen pointing at something that is not there yet. If the edit changes the story itself (a new beat, a different order), update the story first and derive the edits from it.

For any change to the screen list itself (adding, removing, renaming or reordering a stage or step), list the ripple effects **before** editing and get a yes. See [Ripple effects](#ripple-effects).

### 3. Apply

Change the code, directives, agenda slices and `prezl.yaml` together. A change that touches only one of them is usually half done: a line that now arrives later also needs its `focus=` moved, its agenda bullet moved, and maybe its `cover:` entry moved.

### 4. Show what changed

Run the map script again and compare the `screens` output with the **before** picture. Tell the user, per screen, what now looks different, and list the screens they need to re-practise. Screens with no difference need no re-practise.

Update `.prezl/talk-plan.md` to match.

### Ripple effects

Directives refer to screens by id and by order, so changing the screen list can quietly change what other code does. Check every directive, agenda slice and YAML entry for these:

- **Inserting a screen in the middle.** Every range that spans the new spot now includes it. That is usually right for `show=` and `file=` ("still here"), but often wrong for `focus=` and `collapse=` (the highlight now lasts one screen longer). Retire ranges like `[a...c]` now keep the code one screen longer too.
- **Adding steps to a stage that had none.** The screen id changes from `stage` to `stage.step`. Bare `[stage]` selectors now cover every step, which is often not what a highlight wanted. A bare stage on the right of a range now means its last step.
- **Adding a step to a stage that has steps.** `[stage]` and ranges ending in `stage` grow to include it.
- **Renaming a stage or step id.** Update every selector in every file (including markdown under `.prezl/`), every `open:`/`cover:` path that uses it, and the `--screens` list. Warn the user that `prezl://` links in their slide deck that name the old screen will break, since those live outside the folder.
- **Removing a screen.** Selectors that name it become load errors. Ranges that start or end on it need a new end point. Decide with the user where its code should go: earlier, later, or out of the talk.
- **Reordering stages.** Ranges can now invert (a load error) or cover different screens. Rebuild the affected rows from the reveal table rather than patching ranges one by one.
- **Renaming an `id=` anchor.** Update `open: file#id`, `cover:` entries, markdown links `#id`, and `end=<id>`. The name is also matched as a word in other files for click-to-jump, so a rename in code should usually rename the anchor too.
- **Moving when a line arrives.** Move `show=` and `focus=` together, and move the matching agenda bullet.

## Resync mode

The source project changed (a bug fix, a renamed type, a new feature, an API upgrade) and the talk should catch up. The job is to **propose**, then apply only what the user agrees to. The talk is curated: not every source change belongs in it.

### 1. Find what changed

1. If `.prezl/source.json` is missing, the talk predates the sync script and there is no record of when the two last matched. Ask for the source path, then ask one question:
   - **Assume they are in sync** (recommend this when the talk has already been given or rehearsed: the talk is the version the user trusts). Run `init` and stop: there is nothing to resync yet. Changes made to the source from now on will show up next time. Say that any source change made before today that never reached the talk will not be flagged.
   - **Check file by file.** Run `init`, then compare each talk file with its source file directly, ignoring `@prezl` lines and the stripping decisions in `.prezl/talk-plan.md`. Removed imports, inlined constants, masked secrets and similar cuts are expected; leave those out. Treat every other difference as a question, not a change to make, and carry on from step 2 with what is left.

   Either way, fix the `files` map that `init` writes: map talk files renamed during stripping to their source path, and leave talk-only files as `null`.
2. Otherwise run `status`. Read every diff for files the talk uses.
3. Run the map script so you know which screens each changed region is on.

### 2. Sort each change

For every change, decide which kind it is, using `.prezl/talk-plan.md` to tell deliberate cuts from real changes:

| Kind | Typical proposal |
| --- | --- |
| **Change inside shown code** (logic, names, signatures) | Apply it. Say which screens show those lines. |
| **Change inside code the talk cut** (imports, plumbing, generated code, something already folded away) | Skip it. Say so in one line. |
| **Change that crosses a directive** (a gated region grew, shrank or moved; a swapped method changed in one version only) | Apply it and move the directive with the lines it wraps. If it is unclear which screen new lines belong to, ask. |
| **Rename of a type or function** | Apply it everywhere: code, the `id=` anchor of the same name, `open: file#id`, `cover:` entries, agenda links. |
| **File renamed or moved** | Rename or move the talk file too, and update `prezl.yaml` paths, agenda links and `projects:` paths. Update the `files` map. |
| **File deleted** | Ask: drop it from the talk, or keep the talk copy as it is (it then becomes talk-only, mapped to `null`). |
| **New source file** | Usually skip. Propose adding it only if it changes a story the talk tells, and say which screen it would arrive on. |
| **Change to a file the talk does not use** | Skip. Mention it only if it changes the behaviour a demo video shows. |
| **Secret or config value changed** | Keep the talk copy masked. Apply only structural changes (new keys). |

Watch for changes that make a **demo video out of date** (UI text, flow, output). The script cannot see those. List them so the user can decide whether to re-record.

### 3. Propose, then wait

Show the user one short table: each change, its kind, what you propose, and the screens it touches. Group the skips at the bottom in one line each. Wait for a yes, or for them to pick which rows to apply.

### 4. Apply and check

1. Apply the agreed changes, stripping the new code the same way the rest of the talk is stripped (see [references/stripping.md](references/stripping.md)).
2. Run the map script and compare with the before picture. Tell the user which screens now look different.
3. Run `mark` to move the baseline to the source as it is now. Fix anything it reports about the `files` map.
4. Update `.prezl/talk-plan.md` if the reveal table or stripping decisions changed.

Run `mark` even when the user skipped some changes: skipped is a decision, and the next resync should only show what is new since today.

## Before you finish

- The map script reports no errors.
- No real secrets are left in the talk folder.
- `.prezl/talk-plan.md` matches what was built.
- `.prezl/source.json` exists and its baseline is current (after setup or resync).
- You told the user which screens changed and what they need to record or re-practise.
