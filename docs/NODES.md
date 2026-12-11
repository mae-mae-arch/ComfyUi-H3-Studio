# Node reference

[← back to README](../README.md) · [Installation](INSTALL.md) · [How to use](USAGE.md)

H3 Studio has 12 nodes in two categories. Hover any input in ComfyUI for its tooltip.

## Panels (category **H3 Studio**)
Panel nodes have an HTML panel instead of plain widgets.

### 🎬 H3 Studio · RefPacks (Cast + Bagong) — `H3StudioRefPacks`
The Cast and New RefPack tabs in one node. Used in the workflow.

| Input | Type | |
|---|---|---|
| `video_vae`, `audio_vae` | VAE, optional | H3 VAEs for saving image / voice RefPacks |
| `video_vae_name`, `audio_vae_name` | combo, optional | VAE loaded when nothing is connected above |
| `references` | BEXPLAINS_REFERENCES, optional | references from another Cast node; this node's slots are added after them |
| `cast_data`, `media_data` | text | written by the panel |
| `category`, `name`, `reference_megapixels`, `overwrite`, `save_now` | | New RefPack settings (set in the panel) |

**Output:** `references` (BEXPLAINS_REFERENCES) → **🎬 Generate**.

### 🎬 H3 Studio · Cast (RefPacks) — `H3StudioCast`
Only the Cast tab. Replaces 8 *Load RefPack* + 8 *Add RefPack* nodes.
Outputs `references` and `cast_info` (which slot became Picture 1, 2, …). Chain two Cast nodes through `references`
for more than 8 slots.

### ➕ H3 Studio · Bagong RefPack — `H3StudioNewRefPack`
Only the New RefPack tab. Replaces Load Image + Batch + MuteGate + Encode + Save.
Optional `images` / `audio` inputs are added after the uploads in the panel.
Outputs `refpack` and `filename`. With `save_now` OFF it does nothing, so it never slows down a normal run.

### 🎥 H3 Studio · Shot (OBVPM) — `H3StudioShot`
UI only. Prompt, aspect ratio, megapixels, project folder, seed, seed after the run, clip length, engine preset,
VRAM headroom, **▶ RUN**, **■ Stop** and **🔗 Wire** (show/hide links). It edits the Engine-room nodes.

### ⬆ H3 Studio · Upscale — `H3StudioUpscale`
UI only. Size after upscale, refine and upscale engine preset; shows the last upscale result.

### 🎛 H3 Studio · Control Panel — `H3StudioControlPanel`
UI only. Jump-to-STEP buttons, ▶ RUN, quick settings and 🔗 Wire. Kept for older layouts.

## Engine (category **H3 Studio/Engine**)
These nodes expand at run time (ComfyUI node expansion) into the nodes the original workflow wired by hand,
so the expanded nodes run as real nodes: caching, previews, progress and the files the Timeline reads stay the same.

### 📁 H3 Studio · Project Folder — `H3StudioProjectFolder`
`project_folder` → output `base_folder`: the folder in `ComfyUI/output/` for all clips of one film.
Connect it to the Timeline, Generate and Upscale Engine.

### ✍️ H3 Studio · Shot Settings — `H3StudioShotSettings`
`prompt`, `aspect_ratio` (16:9, 9:16, 1:1, …, the list of ComfyUI's Resolution Selector), `megapixels`, `seed` → outputs `prompt`, `width`, `height`, `seed`.

### ⚙ H3 Studio · Engine Settings — `H3StudioEngineSettings`
`preset` (from `engine_presets.json`) and `model` (`(galing sa preset)` = the preset's model) → output `engine`.
The workflow has one for generation and one for upscale.

Preset keys:

| Key | Meaning |
|---|---|
| `attention` | `comfy_kitchen`, `pytorch`, or `sage` (needs KJNodes) |
| `sparse_attention` | `none` or `vsa` (block-sparse attention) |
| `spectrum` | `true` = Spectrum (needs ComfyUI-Spectrum-MiniMax-H3) |
| `turbo_loader` | `normal`, `larryvrh` (needs ComfyUI-MiniMax-H3-Turbo) or `off` |
| `turbo_lora`, `turbo_strength` | turbo LoRA file in `models/loras/` and its strength |
| `steps`, `sampler`, `scheduler` | sampling |
| `shift_video`, `shift_audio` | sigma shift |

### 🧠 H3 Studio · Model — `H3StudioModel`
UNET + content LoRAs + optimization (sigma shift, turbo LoRA, attention, sparse attention, Spectrum) +
VRAM headroom + live preview.

| Input | |
|---|---|
| `gen_engine`, `upscale_engine` | the two Engine Settings |
| `upscaling` | from the Timeline; ON = use the upscale engine |
| `lora_1`–`lora_3`, `*_strength` | content LoRAs (`None` = off) |
| `vram_headroom`, `headroom_gb` | keep this much VRAM free while sampling |
| `live_preview`, `preview_size` | tiny VAE for the live preview |

**Outputs:** `model` (with live preview) → Generate, `model_no_preview` → Upscale Engine.

### 🎬 H3 Studio · Generate — `H3StudioGenerate`
One clip: RefPack encoder → Timeline pins → sampling → decode → save with MCtx. Skipped while upscale is ON.

| Input | |
|---|---|
| `model`, `references`, `engine` | from Model, RefPacks, Engine Settings |
| `prompt`, `width`, `height`, `seed` | from Shot Settings |
| `length`, `upscaling`, `pin_specs` | from the Timeline (frames, upscale switch, extend/prepend pins) |
| `base_folder`, `filename_prefix` | clips are saved as `<folder>/clip_00001.mp4` |
| `clip_name`, `video_vae`, `audio_vae` | text encoder and VAEs |
| `clip` (optional) | another text encoder; when connected, `clip_name` is not loaded |
| `negative_prompt` | usually empty |
| `allow_raw_prompt` | ON = accept a structured prompt (`subject_definitions:`, `[Shot 1]`); aliases work there too, see [PROMPTS](PROMPTS.md) |
| `use_only_referenced` | OFF = use every ON RefPack even when the prompt does not name it |
| `auto_outfit`, `generation_mode` | passed to the H3 RefPack encoder |
| `snap_window_down_to_available` | for extend/prepend pins |
| `crf` | MP4 quality (lower = better, bigger file) |

**Outputs:** `path` → Result Preview, `reference_map`.

### ⬆ H3 Studio · Upscale Engine — `H3StudioUpscaleEngine`
Upscale of the whole film: joint latent → latent upscaler 3D → refine sampling with context windows → joint render.
Runs only while upscale is ON.

| Input | |
|---|---|
| `model`, `engine` | `model_no_preview` from Model, the upscale Engine Settings |
| `sequence`, `upscaling` | the film and the upscale switch, from the Timeline |
| `upscale_to_megapixels` | final size (2 ≈ 1920×1080), upscale only |
| `refine_amount` | how much is re-generated |
| `window_seconds`, `overlap_seconds`, `render_window_seconds` | context windows of the refine and render |
| `video_vae`, `audio_vae`, `upscaler_model`, `crf` | files and MP4 quality |

**Output:** `path` → H3 Upscale Result.
