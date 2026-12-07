# Stripping a project down for a talk

The talk copy exists to be read on a projector, not built. Every line on screen costs the audience attention. Cut anything that does not help the story, and record each kind of cut in `.prezl/talk-plan.md` so a later source sync does not bring it back.

## Never

- Never edit the source project. Always work in a separate talk folder.
- Never leave a real secret in the talk folder. Talks get zipped, shared and screen-recorded.

## Files

**Copy** the files the code-per-screen list names.

**Also copy** a few untouched files that make the project feel real: entry points, views, styles, config. They need no directives; they are scenery. A talk with only the files being discussed looks fake.

**Drop:**

- Generated code (ORM models, API clients, `*.generated.*`, designer files).
- Files nobody will open: empty constants classes, small helper extensions, extra partials or templates, test projects (unless testing is the topic).
- Schema files, lock files, launch settings, per-machine and per-environment config (`appsettings.Development.json`, `.env.local`).
- Databases, logs, uploaded media, build output (`bin/`, `obj/`, `dist/`, `node_modules/`), IDE folders (`.idea/`, `.vscode/`), `.DS_Store`.

Prezl already hides build output and dotfolders from the explorer, but leaving them in bloats the folder and can leak data when shared.

Put talk-only assets (agenda, videos, logo, talk plan) under `.prezl/`.

## Inside files

- **Remove imports** (`using`, `import`, `require`, `#include`) at the top of each file, so the first thing on screen is real code. Keep an import only when it is the point of the screen (a new package being introduced).
- **Inline small indirections** the audience would have to chase: a constant used once becomes its literal value (`SectionName` becomes `"HubSpot"`).
- **Delete plumbing that is not the topic**: machine-specific config loading, telemetry, retry wrappers, defensive logging. If it must stay for the code to read sensibly, fold it with `collapse` and a `label=`.
- **Shorten comments** to one line that says why. Long comments read badly at projector size. Keep comments that narrate the story; they help the presenter too.
- **Reorder lines to match the story** when order does not matter to the code: register things in the order the talk introduces them.
- **Rename for clarity** where the source name is confusing out of context (`ShowMetadataResourceData` becomes `ShowMetadataResourceOutput` to match its siblings). Record every rename in the talk plan.
- **Reformat for width.** Wrap or split lines that would run off a projector at a large font.

## Things that are fine in a talk copy

- Two versions of the same method in one class, each gated with `show=` to different screens.
- Comments and trailing commas in JSON.
- A placeholder line like `// Add services here...` that is only shown on the first screen.
- Code that references types or packages not in the folder.

## Secrets

Mask the middle of every token, key, password, connection-string password and instance id, keeping a few leading characters so it still looks real:

```json
"AccessToken": "pat-eu1-d84ee****-****-****-****-************"
"Id": "c54a****-****-****-****-************"
```

The map script warns on values that look like unmasked secrets in config files. Also scan code files by eye for hard-coded keys.
