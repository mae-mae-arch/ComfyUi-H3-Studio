# How to use

[← back to README](../README.md) · [Installation](INSTALL.md) · [Node reference](NODES.md)

Open `workflows/MiniMax_H3_Studio_RefPacks_Timeline_v6.json`. The workflow has three steps, left to right:

![Workflow overview](images/overview.png)

| STEP | Panel | What you do |
|---|---|---|
| 1 | 🎬 **RefPacks** | make RefPacks and pick the cast of the scene |
| 2 | 🎥 **Shot** + 🎞 **Timeline** | write the prompt, generate clips, build the film |
| 3 | ⬆ **Upscale** | upscale the finished film |

The **🔒 ENGINE ROOM** at the bottom holds the 7 engine nodes. The panels change them for you; you only go
there for content LoRAs (in **🧠 Model**) or to check a setting. Hover any setting for an explanation, and
click **❓ Help** in a panel for its steps.

## 1. Make a RefPack
A RefPack is a saved, pre-encoded reference: a character, item, outfit, location, style, voice or motion.

![New RefPack](images/refpacks_new.png)

1. **🎬 RefPacks** → tab **➕ New RefPack**.
2. Pick the type: Character, Item, Outfit, Location, Style, Voice or Motion.
3. Images: click or drag 1–5 images into the boxes (for a character: full body, close-up, …; for a room:
   Isometric, Side A, Side B, Side C, Side D). Empty boxes are skipped.
   Voice: upload one audio clip.
   Motion: upload one video of the movement (one person, full body, one uncut shot, 3–10 seconds).
   Only the first 15 seconds are used, without sound.
4. Type a **Name**, e.g. `hero_v1`. *Megapixels* 0.3 is the H3 default; 0.5–1.0 keeps finer faces and clothes
   but uses more VRAM.
5. Click **💾 Save only this**. Only the RefPack is encoded, not the video.

It is saved in `ComfyUI/models/refpacks/<type folder>/` and shows up in the Cast library.

## 2. Pick the cast
![Cast](images/refpacks_cast.png)

1. Tab **🎬 Cast**. Click a slot (its border turns blue).
2. Click a card in the **Library** (or drag it onto the slot). Filter by type or search by name.
3. The **role** is set from the folder; change it if needed.
4. Optional: an **alias**, e.g. `Hero`. Write `<Hero>` in the prompt.
5. Turn the slots of this scene **ON** (green). ON slots are `Picture 1, 2, …` in that order; reorder with ▲▼.

**+ Slot** adds a slot, 🔄 reloads the library, 📁 opens the RefPack folder.

## 3. Make a clip
![Shot](images/shot.png)

1. **🎥 Shot**: write the **Prompt**. You can use the aliases from the Cast (`<Hero> walks into <Cafe>`)
   in a short or a full structured prompt. See [How to write the prompt](PROMPTS.md) for a template.
2. Set **Aspect ratio**, **Megapixels**, **Clip length** and the **Project folder** (the clips go to
   `ComfyUI/output/<project folder>/`).
3. **🎞 Timeline**: choose a new clip, **extend** or **prepend**. Upscale must be **OFF**.
4. Click **▶ RUN**.
5. **Result Preview** (under the Timeline): **+ add to timeline** if you like it, or run again
   (*Seed after the run* = `increment` gives a new variation every run).

Repeat for every clip. The Timeline is the editor of the film: order, cuts, extend and prepend.

**Engine preset** picks speed vs. quality:

| Preset | Steps | Needs |
|---|---|---|
| `lightx2v` (default) | 8 | lightx2v turbo LoRA |
| `vanilla` | 20 | nothing extra, slowest |
| `vanilla 8 steps first pass` / `vanilla 10 steps refine` | 8 / 10 | nothing extra |
| `larryvrh` | 8 | larryvrh turbo LoRA + ComfyUI-MiniMax-H3-Turbo |
| `taomate 3 steps` | 3 | TaoMate turbo LoRA |

Presets live in `engine_presets.json`. Copy one, give it a new name and change its values to make your own;
it appears in the dropdown after a restart.

**VRAM headroom** keeps some VRAM free while sampling. Leave it ON on laptop GPUs.

## 4. Upscale the film
![Upscale](images/upscale.png)

1. Finish the film in the Timeline first.
2. **⬆ Upscale**: *Size after* (2 MP ≈ 1920×1080) and *Refine* (low = close to the original, high = more new detail).
3. **🎞 Timeline**: turn **upscale ON**.
4. **▶ RUN** in the Shot panel. The result shows in the Upscale panel.
5. Turn upscale **OFF** again before making new clips.

While upscale is ON the Generate node is skipped, and while it is OFF the Upscale Engine is skipped.

## Languages
Every panel has a 🌐 picker: Taglish, English, 한국어, 中文, 日本語. It changes the panels, tooltips, help and
the workflow notes at once and is remembered in this browser. Node tooltips from Python follow after a page reload.

![Korean](images/shot_korean.png)

## Content LoRAs
**🔒 ENGINE ROOM** → **🧠 Model** → `lora_1`–`lora_3` and their strengths. `None` = off.

## Lighter text encoder (Plato's Key)
**🎬 Generate** has an optional `clip` input. When something is connected there, its `clip_name` is not loaded.
To use [Plato's Key](https://github.com/alisson-anjos/ComfyUI-H3-Text-Encoders) (Qwen 3.5 9B instead of the 32B encoder):

1. Install ComfyUI-H3-Text-Encoders and follow its README for its model files.
2. Add **Load CLIP** (type `minimax`) → **Plato's Key Patch CLIP** → `clip` input of **🎬 Generate**.
3. Compare with the same seed before using it for a whole film; it is an approximation of the 32B encoder.

Mute the two nodes (Ctrl+M) to go back to the 32B encoder.

## Troubleshooting
| Problem | Fix |
|---|---|
| Red nodes / missing node types | a required pack is missing, see [INSTALL](INSTALL.md#2-required-node-packs) |
| "file not found" / empty dropdown | model file missing or in the wrong folder, see [INSTALL](INSTALL.md#3-model-files) |
| New RefPack not in the library | click 🔄 in the Cast |
| Out of memory | lower *Megapixels* or *Clip length*, keep VRAM headroom ON |

## Character with a voice
In **➕ Bagong RefPack** choose **Character**, then the selector **🎤 Larawan + Boses** and upload a voice clip. One file holds the pictures and the voice.
In the **Cast**, such a pack shows a 🎤 and gets its alias automatically. Use `<alias>` for the person and `<alias>_voice` for the voice, for example `<ela2> (S1) says in her own voice <ela2_voice>, <d>[English] Hello.</d>`.
(Inside, the file is read as a character group plus an audio group, because a character group cannot hold audio.)
