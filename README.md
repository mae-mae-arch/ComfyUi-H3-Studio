# ComfyUI-H3-Studio

UI-friendly panels and a ready-made workflow for **MiniMax-H3** video with **RefPacks** and the **OBVPM Timeline**.
Made by **Noderra Studio**.

![Workflow overview](docs/images/overview.png)

The original RefPacks + Timeline workflow has about 80 nodes and 7 subgraphs. H3 Studio puts what you change
every day into three panels (**🎬 RefPacks**, **🎥 Shot**, **⬆ Upscale**) and runs the same engine underneath.

H3 Studio is a front-end. It contains no model weights and no code from other node packs: at run time it calls
the nodes of the packs under [Requirements](#requirements), so their results, caches and updates stay the same.

| 🎬 RefPacks · Cast | 🎬 RefPacks · New RefPack | 🎥 Shot | ⬆ Upscale |
|---|---|---|---|
| ![Cast](docs/images/refpacks_cast.png) | ![New RefPack](docs/images/refpacks_new.png) | ![Shot](docs/images/shot.png) | ![Upscale](docs/images/upscale.png) |

## Features
- **Cast board**: pick the RefPacks of a scene from a library with thumbnails. Each slot has a role, an alias
  (`<Hero>` in the prompt) and an ON/OFF switch. ON slots become `Picture 1, 2, …`.
- **New RefPack**: upload 1–4 images, a voice clip or a motion video and save a RefPack without running the whole video.
- **Shot panel**: prompt, aspect ratio, megapixels, project folder, seed, clip length, engine preset and **▶ RUN**.
- **Upscale panel**: final size, refine amount and engine preset for the joint upscale of the finished film.
- **Engine presets** (`engine_presets.json`): lightx2v, vanilla, larryvrh, taomate and your own.
- **5 languages**: Taglish, English, 한국어, 中文 and 日本語, for panels, tooltips, help and workflow notes
  (🌐 picker in every panel header).

  ![Korean](docs/images/shot_korean.png)

## Documentation
| Guide | What is in it |
|---|---|
| [Installation](docs/INSTALL.md) | the node pack, required packs, model files and folders |
| [How to use](docs/USAGE.md) | making RefPacks, a scene, extend/prepend, upscaling, languages, troubleshooting |
| [How to write the prompt](docs/PROMPTS.md) | aliases, short and structured prompts, a template to copy, dialogue and timing |
| [Node reference](docs/NODES.md) | every node with its inputs and outputs |

## Quick start
1. Install: `ComfyUI/custom_nodes` → `git clone https://github.com/mae-mae-arch/ComfyUI-H3-Studio`
   (or ComfyUI Manager → *Install via Git URL*). Details: [docs/INSTALL.md](docs/INSTALL.md).
2. Install the [required packs](#requirements) and the model files, then restart ComfyUI.
3. Open [`workflows/MiniMax_H3_Studio_RefPacks_Timeline_v6.json`](workflows/MiniMax_H3_Studio_RefPacks_Timeline_v6.json).
4. **🎬 RefPacks** → make or pick your cast → **🎥 Shot** → write the prompt → **▶ RUN**.

## Requirements
H3 Studio only works with these packs installed. They are separate projects by their own authors and keep their own licenses.

| Pack | Author | License | Used for |
|---|---|---|---|
| [ComfyUI-RefPacks](https://github.com/BExplains/ComfyUI-RefPacks) | BExplains (Bjørn Furuknap) | MIT | Load / Add / Save RefPack |
| [ComfyUI-MiniMax-H3-RefPacks](https://github.com/BExplains/ComfyUI-MiniMax-H3-RefPacks) | BExplains (Bjørn Furuknap) | MIT | RefPack → H3 encoder |
| [comfyui-obvpm](https://github.com/chanon/comfyui-obvpm) | chanon | GPL-3.0 | CleanVRAM |
| [comfyui-obvpm-timeline](https://github.com/chanon/comfyui-obvpm-timeline) | chanon | GPL-3.0 | Timeline, Result Preview, pins, save, joint upscale |
| [Comfyui_Minimax_h3_latent_Upscaler](https://github.com/LBH-123-AI/Comfyui_Minimax_h3_latent_Upscaler) | LBH-123-AI | MIT | Latent upscaler 3D |

Optional, only for some engine presets:

| Pack | Author | License | Used for |
|---|---|---|---|
| [ComfyUI-MiniMax-H3-Turbo](https://github.com/larryvrh/ComfyUI-MiniMax-H3-Turbo) | larryvrh | Apache-2.0 | `larryvrh` preset |
| [ComfyUI-Spectrum-MiniMax-H3](https://github.com/xmarre/ComfyUI-Spectrum-MiniMax-H3) | xmarre | GPL-3.0 | presets with `"spectrum": true` |
| [ComfyUI-KJNodes](https://github.com/kijai/ComfyUI-KJNodes) | kijai | GPL-3.0 | presets with `"attention": "sage"` |
| [ComfyUI-H3-Text-Encoders](https://github.com/alisson-anjos/ComfyUI-H3-Text-Encoders) | alisson-anjos | GPL-3.0 | Plato's Key text encoder on the Generate `clip` input |

## Models
Model files are **not** included. [docs/INSTALL.md](docs/INSTALL.md#3-model-files) lists every file, its folder and its download page.
The MiniMax-H3 weights, its VAEs, text encoder and turbo LoRAs are under the
[MiniMax-H3 Community License](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE): read it before using
the outputs, especially commercially. The tiny preview VAE (Kijai) and the latent upscaler (LBH-123-AI) are Apache-2.0.

## Repository layout
```
ComfyUI-H3-Studio/
├── __init__.py            node registration
├── engine_presets.json    engine presets (edit or add your own)
├── py/                    Python nodes
│   ├── studio_nodes.py    panels: RefPacks, Cast, New RefPack, Shot, Upscale, Control Panel
│   ├── prompt.py          cast aliases in structured prompts
│   ├── engine_nodes.py    engine: Project Folder, Shot/Engine Settings, Model, Generate, Upscale Engine
│   └── library.py         RefPack library (list, thumbnails, move) for the Cast panel
├── web/                   panel front-end (JavaScript)
│   └── lang/              translations: en, ko, zh, ja
├── workflows/             ready-made workflow
└── docs/                  guides and screenshots
```

## Credits
- **BExplains (Bjørn Furuknap)**: the RefPacks format and H3 RefPack encoder this pack builds on.
- **chanon**: OBVPM and the OBVPM Timeline (pins, extend/prepend, joint upscale).
- **LBH-123-AI**, **larryvrh**, **xmarre**, **kijai**, **alisson-anjos**: the packs listed above.
- **MiniMax**: the MiniMax-H3 model. **Comfy-Org**: ComfyUI and the repackaged model files.

The screenshots use demo RefPacks drawn for this README.

## License
GPL-3.0, see [LICENSE](LICENSE) (the same license as ComfyUI).
