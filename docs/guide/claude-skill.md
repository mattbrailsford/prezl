# Claude Code skill

The `prezl` plugin for [Claude Code](https://claude.com/claude-code) ships a
`prezl-author` skill. It helps Claude turn an existing codebase into a Prezl
talk, and keep editing that talk while you practise.

## Install

```
/plugin install prezl --marketplace mattbrailsford/prezl
```

On older Claude Code versions, add the marketplace first:

```
/plugin marketplace add mattbrailsford/prezl
/plugin install prezl@prezl
```

Or from a terminal:

```
claude plugin marketplace add mattbrailsford/prezl
claude plugin install prezl@prezl
```

To get updates later, run `/plugin marketplace update prezl`.

## Setting up a talk

Point Claude at the project you want to present and give it the top-level
sections you have in mind:

> Make a Prezl talk from `~/code/shop`. 30 minutes on adding AI to the order
> pipeline: the starting site, manual prompts, agents, then automation.

Claude reads the project and first works out the story: what the audience is
wondering on each screen, what answers it, and what that leaves open for the
next. The reveal order follows from that, not from how the code is laid out.
Then it works out the breakdown: which sections
need steps, which files and lines arrive on each screen, what gets replaced
later, what to highlight and fold, and where demos fit. Where the code
supports more than one sensible breakdown, it picks one and offers the
alternatives with a recommendation. It only asks you what the code can't
tell it.

The proposal goes into `.prezl/talk-plan.md` as a screen list and a **reveal
table** (when each file arrives, leaves, and is highlighted). Once you're
happy with it, Claude:

- copies the files the talk needs into a separate folder, never touching the
  source project
- strips them for the projector: imports, generated code, plumbing, and long
  comments go; secrets are masked
- adds `@prezl` directives so code arrives, swaps and is highlighted on the
  right screen
- writes `prezl.yaml` and a `.prezl/README.md` agenda sliced per screen, with
  links to files and demos
- lists the demo videos you need to record

The talk copy does not need to build. Two versions of a method can sit side by
side, each shown on a different screen.

## Editing a talk

Come back any time, for example after a practice run:

> In the agents stage, show the tool registrations before the agent call.

> Add a step between context and tools that shows the retry logic.

Claude maps the talk before and after the change, fixes anything the change
ripples into (ranges that now cover a new step, renamed ids, agenda links),
and tells you which screens look different so you only re-practise those.

## Resyncing after the source changes

When the project the talk was made from moves on, ask Claude to catch up:

> The shop project has changed since I made the talk. What needs updating?

At setup, the skill records where the talk came from in `.prezl/source.json`
(the source path, its git commit, and which talk file came from which source
file). On a resync it finds everything that changed since then and sorts it:

- changes to code the talk shows, with the screens they touch
- changes to code the talk cut on purpose, which it skips
- renamed, moved or deleted files the talk uses
- new files, and whether any of them belong in the story
- changes that may make a demo video out of date

You get one table of proposals and pick what to apply. Afterwards the
baseline moves forward, so the next resync only shows what is new.

## The scripts

The skill bundles two dependency-free Node scripts. Claude runs them for you,
but you can run them yourself.

`prezl-map.mjs` prints when each file is on screen, what changes on each
screen, and mistakes like unknown stage ids, broken agenda links and unmasked
secrets:

```bash
node prezl-map.mjs path/to/talk --screens intro,build.model,build.api,ship
```

`prezl-sync.mjs` records and checks the link to the source project:

```bash
node prezl-sync.mjs init   path/to/talk --source path/to/project
node prezl-sync.mjs status path/to/talk
node prezl-sync.mjs mark   path/to/talk
```
