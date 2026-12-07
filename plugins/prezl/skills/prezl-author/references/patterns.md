# Layering patterns

Each line of the talk plan's code-per-screen list should map to one or more of these patterns. Examples use a talk with screens `intro`, `build.model`, `build.api`, `build.tools`, `agents`, `ship`.

## Talk shape

- **Stages are chapters.** One big idea or approach each. Typical arc: where we start, approach A (built up in steps), approach B that replaces A, polish or shipping.
- **Steps are builds within a chapter.** Use them when one idea grows in small pieces (model, then API, then tools). A chapter that is one idea shown in one go needs no steps.
- **First stage shows the starting point.** The project as it stands, the site or app it powers (a demo video), and placeholders where code will go.
- **`reset: true` on every stage** so each chapter starts with tidy tabs.
- **Every screen should add something** and nothing should appear before the agenda mentions it.

## File patterns

### Arrives here

The most common pattern. The file appears on the screen that introduces it, is tinted in the explorer only there, and stays for the rest of the talk.

```csharp
// @prezl file=[build.tools...] focus=[build.tools]
namespace Shop.Tools;
```

### Arrives, then retires

The file belongs to an approach that a later chapter replaces. It leaves when that chapter starts.

```csharp
// @prezl file=[build...agents] focus=[build.model]
```

### Tinted on several screens

The file changes on more than one screen. Tint it on each screen where it changes, not in between.

```csharp
// @prezl file=[intro...] focus=[build.model, build.tools]
```

### Scenery

Views, styles, config that set the scene. No directives at all; always shown.

## Line patterns

### Small add

A line or two that joins existing code on a screen. Show from that screen on, highlight only on it.

```csharp
var reply = await chat.GetResponseAsync(
    b => b.WithProfile("default")
        // @prezl show=[build.tools...] focus=[build.tools]
        .WithTools("lookup_customer")
        // @prezl end
    , messages, ct);
```

This works mid-expression and mid-string-concatenation. Make sure the code reads correctly both with and without the gated lines.

### Placeholder

A line that marks where code will go, shown only before the real code arrives.

```csharp
// @prezl show=[build.model...] focus=[build.model]
builder.Services.AddSingleton<OrderQueue>();
// @prezl end
// @prezl show=[intro]
// Add services here...
// @prezl end
```

### Swap

Two versions of the same method or block, one per approach. Name both and close by name so they cannot get crossed.

```csharp
// @prezl id=manualProcess show=[build]
private async Task ProcessAsync(Guid key, CancellationToken ct)
{
    // step-by-step version
}
// @prezl end=manualProcess
// @prezl id=agentProcess show=[agents...]
private async Task ProcessAsync(Guid key, CancellationToken ct)
{
    // @prezl focus=[agents]
    await agents.RunAgentAsync("order-agent", ..., ct);
    // @prezl end
}
// @prezl end=agentProcess
```

### Dependency per chapter

Package references gated to the chapter that needs them, so the audience sees what each approach costs.

```xml
<!-- @prezl show=[agents...] focus=[agents] -->
<PackageReference Include="Vendor.Agents" Version="1.8.0" />
<!-- @prezl end -->
```

Same for config sections (`appsettings.json`) and DI registrations.

### Highlight in place

Point at existing lines without changing what shows.

```csharp
// @prezl focus=[build.model]
var stt = sp.GetRequiredService<ISpeechToTextService>();
// @prezl end
```

A bare `focus` highlights on every screen. Use it for the one line the whole talk hangs on (like the `.AddMyFeature()` call in `Program.cs`).

## Fold patterns

### Outline, then drill in

A long method is folded into labelled chunks on the screen it arrives. The audience sees the shape first. The presenter unfolds each chunk live while talking, and `focus=` inside each chunk marks what to point at once it is open. On later screens the chunks are unfolded so changes inside them are visible.

```csharp
// @prezl collapse=[build.model] label="Load the order"
using var scope = scopeFactory.CreateScope();
var order = orders.GetById(key);
// @prezl end

// @prezl collapse=[build.model] label="Summarise"
// @prezl focus=[build.model]
var summary = await chat.GetResponseAsync(...);
// @prezl end
// @prezl end
```

The label becomes a comment line at the directive's indent, so write it as a short verb phrase.

### Always folded

Helpers the talk never discusses but the code needs to read sensibly.

```csharp
// @prezl collapse
private static Task RunIsolated(Func<Task> action) { ... }
// @prezl end
```

## Anchors

Put `// @prezl id=<Name>` on the line before every class or function the audience will hear named. Words matching the id in other files become click-to-jump links, `open:` and markdown links can target it with `file#Name`, and Ctrl+T lists it.

```csharp
// @prezl id=OrderQueue
public class OrderQueue
```

Use the type or function name as the id so the link appears wherever the name is used.

## The agenda

One markdown file, `.prezl/README.md`, opened by every stage. It is sliced per screen with `show=`, so each screen shows only its own agenda. Each slice:

~~~~markdown
<!-- @prezl show=[build.tools] -->
# Building it: adding tools

*One line that says why this screen matters.*

## What we'll cover

* [Define the tool scope](/src/Shop/Tools/ShopScope.cs)
* [Build the customer lookup tool](/src/Shop/Tools/LookupCustomerTool.cs)
* [Hand the tool to the prompt](/src/Shop/OrderProcessor.cs#ProcessAsync)
* [See the difference](demo://orders-with-tools)

## How it fits

```mermaid
flowchart LR
    A[Prompt] --> B[Tool call] --> C[(CRM)]
```

<!-- @prezl end -->
~~~~

- A heading, a one-line italic hook, a "What we'll cover" list.
- Every bullet that names code links to it, so the presenter clicks through in order and each link ticks once visited.
- Every demo is a `demo://` link in the place it should play.
- Optional mermaid diagram when the flow is easier to see than to read.
- An image at the top (the logo) works across all slices when placed outside every `show=`.

Use `cover:` in `prezl.yaml` instead, or as well, when the presenter wants a checklist under the explorer rather than a page.
