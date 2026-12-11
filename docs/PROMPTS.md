# How to write the prompt

[← back to README](../README.md) · [Installation](INSTALL.md) · [How to use](USAGE.md) · [Node reference](NODES.md)

The prompt goes in the **🎥 Shot** panel. Name your references by their **alias** from the Cast, between `< >`.

| Cast slot | Role | Alias | In the prompt |
|---|---|---|---|
| 1 | location | `cafe` | `<cafe>` |
| 2 | character | `hero` | `<hero>` |
| 3 | item | `letter` | `<letter>` |

- The slot must be **ON** and the alias must be spelled the same. Capitals do not matter.
- Type the alias without `< >` in the Cast, and with `< >` in the prompt.
- You do not need to write `<Subject 1>` or `<Picture 1>`; H3 Studio fills them in.

There are two ways to write a prompt.

## 1. Short prompt
One or more plain sentences. Good for quick tests.

```
<hero> sits by the window of <cafe>, opens <letter> and smiles. Slow push-in, warm morning light.
```

A misspelled alias stops the run with a message that names it. A short prompt is compiled as "no dialogue" and
"no music" (unless a voice RefPack is ON). For spoken lines, sound or several shots, use the structured prompt.

## 2. Structured prompt
The format MiniMax-H3 was made for. Use it for dialogue, several shots and exact timing.
`allow_raw_prompt` must be ON in **🎬 Generate** (it is ON by default).

| Section | What to write |
|---|---|
| `subject_definitions:` | one line per alias: who or what it is and how it looks |
| `summary:` | the whole clip in one sentence, starting with `[reference generation]` |
| `retention_analysis:` | what must stay the same for each alias, and in which shots it appears |
| `detailed_description:` | overall look first, then every shot: `[Shot 1]`, `[Shot 2]`, … |
| `overall_soundscape:` | room tone and sound effects |
| `non_diegetic_music:` | background music, or `N/A` |

Keep the section names exactly as they are, each at the start of a line.

### Template
Copy this and replace the aliases and descriptions with yours.

```
subject_definitions:
<cafe> is a small corner cafe with wooden tables, green plants and tall windows in morning light.
<hero> is Ana, a young woman with short black hair, wearing a yellow raincoat and white sneakers.
<letter> is a folded cream letter with a red wax seal.

summary:
[reference generation] <hero> opens <letter> in <cafe> and learns good news.

retention_analysis:
<cafe> (appears in [Shot 1], [Shot 2]): fully_preserved - wooden tables, plants and tall windows.
<hero> (appears in [Shot 1], [Shot 2]): fully_preserved - face, short black hair and yellow raincoat.
<letter> (appears in [Shot 1]): fully_preserved - cream paper and red wax seal.

detailed_description:
Live-action, cinematic, widescreen 16:9, soft morning light, shallow depth of field.

[Shot 1] A medium shot inside <cafe>. <hero> sits at screen-left by the window and breaks the seal of <letter>. The camera pushes in slowly.

[Shot 2] At 00:03.000, the shot cuts to a close-up of <hero>, eyes moving over the page. <hero> (S1) says in a soft, warm voice of a woman in her twenties, neutral English, calm speaking rate, <d>[English] They said yes.</d> The line starts at 00:04.000. She smiles and lowers her eyes.

overall_soundscape:
Quiet cafe room tone, a distant espresso machine and the crackle of paper.

non_diegetic_music:
N/A
```

### What H3 Studio does with it
Before the prompt goes to the model:

| You write | The model gets |
|---|---|
| `<hero>` (character, item, location) | `<Subject 2>`, numbered in Cast order |
| `<gown>` (outfit, style) | its `<Picture N>` |
| `<voice>` (voice) | its `<Audio N>` |
| `<dance>` (motion) | its `<Video N>` |
| the `<hero>` line in `subject_definitions` | the same line + `<Subject 2> is shown in <Picture 2>.` |

An alias without a line in `subject_definitions` gets a simple one automatically, but your own description gives
a closer likeness. A structured prompt without aliases is sent exactly as typed, so prompts with
`<Subject 1>` / `<Picture 1>` still work. Use one style per prompt; do not mix aliases with your own `<Subject N>` numbers.

A misspelled alias is **not** reported in a structured prompt, because H3 uses other `< >` tags too (such as `<d>`).
Check the spelling if a reference seems to be ignored.

## Tips
- **Motion**: name who moves and which clip: `<hero> performs the movement in <dance>`. The clip guides the movement; it is
  not an exact copy, so also describe the action in words.
  If the clip shows the same person and place as the Cast, the whole clip may be copied, other people included.
  The video is used from its start, up to the *Clip length*.
- **Dialogue**: `<hero> (S1) says in a … voice, <d>[English] The line.</d>`. Use S1, S2, … for each speaker, describe
  the voice, and give the start time.
- **Timing**: start every shot after the first with its time, e.g. `At 00:03.000, the shot cuts to …`.
  All times must fit in the *Clip length* of the Shot panel.
- **Who is silent**: say so (`The lips of <hero> stay closed`) so the wrong person does not talk.
- **Position**: name screen-left / screen-right and keep it the same between shots.
- **Camera**: one move per shot (`static`, `pushes in slowly`, `pans left`).
- **Aspect ratio**: the words in the prompt do not set the size. Choose the same ratio in the Shot panel.
- **Only what is used**: turn OFF the slots that are not in the clip.
