# Prezl scheme cheat sheet

The short version of what Prezl accepts. Full docs: <https://github.com/mattbrailsford/prezl/tree/dev/docs/reference>.

## Screens

- A stage with no `steps:` is **one screen**, id = the stage id (`intro`).
- A stage with `steps:` is **one screen per step**, id = `<stage>.<step>` (`build.model`).
- All screens form one flat ordered list. Space / PageDown walks it end to end.

## Directives

A directive sits alone on its own line, inside a comment. It is always removed from what the audience sees. Prefix `@prezl` or `@przl`.

| Comment form | Use for |
| --- | --- |
| `// @prezl ...` | C#, TS, JS, Java, Go, Rust, JSON (the talk copy does not need valid JSON) |
| `# @prezl ...` | Python, Ruby, shell, YAML, TOML |
| `-- @prezl ...` | SQL, Lua, Haskell |
| `/* @prezl ... */` | CSS, or anywhere a line comment is not allowed |
| `<!-- @prezl ... -->` | HTML, XML, `.csproj`, markdown |
| `@* @prezl ... *@` | Razor `.cshtml` |

### Attributes

| Attribute | Meaning |
| --- | --- |
| `id=<name>` | Named anchor. Alone, it names the next line. On a region opener, it names the region's first line. Target for `open: file#name`, markdown links `file#name`, and click-to-jump from any word matching `name`. |
| `show=[sel]` | Region is **removed** on screens not in `sel` (later line numbers shift up). |
| `focus` | Highlight the region on every screen. |
| `focus=[sel]` | Highlight only on screens in `sel`. |
| `collapse` | Fold the region on every screen. |
| `collapse=[sel]` | Fold only on screens in `sel`. The presenter can still unfold it live. |
| `label="text"` | With `collapse`: the folded block is replaced by one comment line reading `text`. Without a label, the first line stays visible with `⋯` after it. |
| `file=[sel]` | Whole file is absent from the explorer on other screens. Must come before any code (first line is safest). May carry a sibling `focus` / `focus=[sel]` that tints the file in the explorer. Nothing else combines with `file=`. |
| `end` | Closes the most recent open region. |
| `end=<name>` | Closes the region opened with `id=<name>`. Errors if the top of the stack has a different id. |

One opener can stack behaviours: `// @prezl id=x show=[b...] focus=[b] collapse=[c] label="..."`.

**Outer wins.** If an outer `show` or `file` hides a region, nothing nested inside it applies.

### Selectors

| Form | Meaning |
| --- | --- |
| `[build]` | Every screen of stage `build` |
| `[build.api]` | Exactly that one screen |
| `[intro, build.api]` | A list |
| `[intro...build]` | Range, inclusive. A bare stage id means its first screen on the left, its last on the right. |
| `[build.api...]` | From here to the end of the deck |
| `[...build]` | From the start through `build` |

Unknown ids and inverted ranges are load-time errors.

## `prezl.yaml`

```yaml
name: My Talk                      # required, shown in the title bar
logo: .prezl/assets/logo.svg       # optional

projects:                          # optional; turns the explorer into groups
  - name: Api                      #   and HIDES files outside every path
    path: src/Api
    icon: dotnet                   # dotnet/csharp, typescript/ts, javascript/js, ...
  - name: Web
    path: src/Web
    icon: typescript

stages:
  - id: intro                      # required, used in selectors
    title: Where we start          # dropdown label
    reset: true                    # tidy tabs and explorer when entering from another stage
    open: .prezl/README.md         # path[#id][@line]; ~ clears the editor
    demo:                          # one demo; or demos: [ ... ] for a list (not both)
      id: site-tour                # lets markdown link to it as demo://site-tour
      title: Site tour
      type: video                  # video | url
      src: .prezl/videos/site-tour.mp4
      cues: [ 12, 30.5 ]           # auto-pause points, in seconds
      stopAt: 45                   # optional end point
      autoLaunch: start            # optional: start | end (max one of each per list)
    cover:                         # optional presenter checklist under the explorer
      - src/Api/Program.cs#setup
      - demo://site-tour

  - id: build
    title: Building it
    reset: true
    open: .prezl/README.md         # step 1 lands here
    steps:
      - model                      # bare string = { id: model }
      - id: api
        title: The API
        open: .prezl/README.md     # later steps keep the presenter's file unless they set open
        demos: ~                   # ~ = none on this step even if the stage has some
```

Rules worth remembering:

- `open` on a step: step 1 uses the stage's `open`; later steps with no `open` leave the presenter where they are. Set `open` on each step that should land somewhere.
- `demos` and `cover` on a step: omitted = use the stage's; `~` = none; a value = use it. No carry-over from step to step.
- Paths are relative to the talk root. A leading `/` or `./` is fine.
- Changes to `prezl.yaml` need the project reopened in Prezl.

## The `.prezl/` folder

Loaded like any other file but never shown in the explorer. Put the agenda markdown, the talk plan, videos and the logo here.

## Markdown

`.md` files render as formatted markdown (GFM tables, task lists, mermaid code fences).

- `[label](src/Api/Program.cs#setup)` opens a file, optionally jumping to an anchor or `@line`. Ticks once visited.
- `[label](demo://site-tour)` plays a demo. Ticks once launched.
- Images resolve relative to the markdown file; a leading `/` means the talk root.
- `show=` works in markdown with `<!-- @prezl show=[...] -->` and `<!-- @prezl end -->`.
