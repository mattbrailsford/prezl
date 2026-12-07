# Story first, reveal second

A Prezl talk is a story told with code. The audience can only follow code they have a reason to look at. So the order things appear is decided by the story, and the code is fitted to it, not the other way round.

## Principles

- **Need before reveal.** Code appears on the screen where the audience first needs it to follow the talk. Not earlier because it exists, not earlier because other code depends on it.
- **Motivation before mechanism.** Every section and step starts from a problem or question the audience already feels. "The summaries are vague" comes before the context resource that fixes it.
- **One new idea per screen.** If a screen needs two sentences to say what it adds, it is two screens.
- **Every screen leaves something open.** The end of one screen is the reason for the next: a limit, a question, a "but what if". This is what makes advancing feel natural.
- **Follow the data inside a section.** Reveal in the order a request or event travels through the system, so the audience can trace it with their finger.
- **Show the change, not the file.** When an idea changes existing code, keep the same file and change lines in place (`show=`), so the audience sees the difference. Only put a new idea in a new file if it is a new thing.
- **Retire what is replaced.** When a later approach replaces an earlier one, the old code leaves. The contrast (twelve lines become one call) is often the point of the section.
- **Highlight the answer.** The focus on each screen sits on the code that answers that screen's question, and nowhere else.
- **Building blocks wait.** Base classes, options, clients and helpers arrive with the first code that uses them, or fold out of the way. A screen of five base classes with no reason to care is the most common way to lose a room.

## The story table

Before deciding any reveal, write one row per screen:

| Screen | They are wondering | This screen shows | Leaves open |
| --- | --- | --- | --- |

The "leaves open" of each row should be the "wondering" of the next. If it is not, a link is missing: add a step, reorder, or tell the user the jump needs a sentence of explanation on stage.

The agenda slice for each screen comes straight from its row: the heading names the screen, and the italic hook line states what it is wondering and what it shows.

## Worked example

A conference talk on adding AI to a podcast site built on a CMS. The user gave four sections: the starting project, manual prompting, agents, and automation. The story fills in the links and the beats.

| Screen | They are wondering | This screen shows | Leaves open |
| --- | --- | --- | --- |
| `structure` | What are we working with? | The site (demo video), the project, and the empty spot where services will be registered | How do we get AI to write the episode content? |
| `prompts.process` | How does audio become content? | Save event, then a queue, then a background processor (in the order data flows); the processor as a folded outline: transcribe, summarise, write show notes, save | The output is generic: the model knows nothing about the show |
| `prompts.context` | How do we tell it about the show? | A context resource that feeds show metadata and recent episodes; one new line in the show-notes prompt | It still misspells guest names from the transcript |
| `prompts.tools` | How does it get facts it cannot hear? | A tool scope and a guest lookup tool backed by the CRM; one `.WithTools(...)` line and one prompt line in each call; the config key | We hand-coded every step and its order |
| `agents` | Can the model decide the steps itself? | One tool per former step; the whole processing method swaps to a single agent call; the prompt-based method disappears | Our code still decides when it runs and who hears about it |
| `automate` | Can editors wire this up without code? | The "report" tool now raises an event; a custom trigger and action; the save handler, queue and processor retire because the automation platform drives it | (end) |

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

- A screen where nothing new appears, or where the "wondering" is not answered.
- A file that appears with no line about it in the agenda.
- A highlight on code the presenter will not talk about.
- A section that starts with no reason given by the one before.
- Building blocks revealed in dependency order before anything that uses them.
- The same code highlighted on several screens in a row (the highlight stops meaning "look here").
