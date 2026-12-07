# Story first, reveal second

A Prezl talk is a story told with code. The audience can only follow code they have a reason to look at. So the order things appear is decided by the story, and the code is fitted to it, not the other way round.

## Principles

- **Need before reveal.** Code appears on the screen where the audience first needs it to follow the talk. Not earlier because it exists, not earlier because other code depends on it.
- **Motivation before mechanism.** Every section and step starts from a problem or question the audience already feels. "The summaries are vague" comes before the context resource that fixes it.
- **One new idea per screen.** If a screen needs two sentences to say what it adds, it is two screens.
- **Every screen leads to the next.** The end of one screen is the reason for the next: a limit, a question, a "but what if". This is what makes advancing feel natural.
- **Follow the data inside a section.** Reveal in the order a request or event travels through the system, so the audience can trace it with their finger.
- **Show the change, not the file.** When an idea changes existing code, keep the same file and change lines in place (`show=`), so the audience sees the difference. Only put a new idea in a new file if it is a new thing.
- **Retire what is replaced.** When a later approach replaces an earlier one, the old code leaves. The contrast (twelve lines become one call) is often the point of the section.
- **Highlight the answer.** The focus on each screen sits on the code that answers that screen's question, and nowhere else.
- **Building blocks wait.** Base classes, options, clients and helpers arrive with the first code that uses them, or fold out of the way. A screen of five base classes with no reason to care is the most common way to lose a room.

## The outline

The user plans at the level of the outline: takeaways, must-cover topics, and a path of one-line steps from simple to complex (see setup step 3 in SKILL.md). Keep it at that level. Do not turn it into a table or add columns.

To check the links between steps, ask yourself what the audience is wondering when each screen arrives, and whether the screen before raised it. If it did not, a link is missing: add a step, reorder, or tell the user the jump needs a sentence of explanation on stage. This check stays in your head. It does not go in the plan.

The agenda slice for each screen comes from its step: the heading names the screen, and the italic hook line says what it adds.

## Worked example

A conference talk on adding AI to a podcast site built on a CMS. The user gave the takeaways and the must-cover topics (prompts, context, tools, agents, automation). The path:

1. The site: a real project with a real chore (writing episode notes)
2. Prompts: AI can do the chore, if we code every step
3. Context and tools: and do it well
4. Agents: we stop coding the steps
5. Automate: we stop coding at all

Each step adds one feature, and each removes a limit the one before left: generic output, then wrong facts, then hand-coded steps, then needing a developer.

How the reveal follows from it:

- **`structure`** shows scenery (views, styles, config) and a placeholder comment in the service registration. Nothing AI-related yet: the audience has not been given a reason.
- **`prompts.process`** brings in the save handler, queue and processor together, because "how does audio become content" needs all three, in data order. The processor's long method is folded into labelled chunks so the audience sees the four-part plan first; the presenter unfolds each chunk live, and focus marks the AI calls inside. Registrations replace the placeholder.
- **`prompts.context`** adds only the context resource files and one prompt line. The processor is now unfolded, because the change happens inside it.
- **`prompts.tools`** adds the tool, its client and options in one go, because the audience meets them all through one question. Two lines join each AI call. The CRM config section appears, masked.
- **`agents`** is a swap: the step-by-step method and its prompts go, a three-line agent call takes their place, and the new tools arrive with the focus on them. The contrast is the point.
- **`automate`** retires the code that the platform now replaces, so the audience sees less code at the end than in the middle. That is the payoff.

Two forks the user could have gone either way on, and would be offered as options:

- Show the context resource as its own step, or merge context and tools into one "give the model more" step. (Recommended separate: each fixes a different, visible problem.)
- Introduce the agent tools one screen before the agent call, or together with it. (Recommended together: the tools only make sense once you see the agent use them.)

## Warning signs

- A screen where nothing new appears.
- A takeaway no step earns, or a must-cover topic with no step.
- A file that appears with no line about it in the agenda.
- A highlight on code the presenter will not talk about.
- A section that starts with no reason given by the one before.
- Building blocks revealed in dependency order before anything that uses them.
- The same code highlighted on several screens in a row (the highlight stops meaning "look here").
