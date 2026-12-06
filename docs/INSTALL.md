# Installation

[← back to README](../README.md) · [How to use](USAGE.md) · [Node reference](NODES.md)

You need a recent ComfyUI with MiniMax-H3 support and a GPU that can run MiniMax-H3 (the workflow was made on a
16 GB laptop GPU).

## 1. H3 Studio
**Git**
```
cd ComfyUI/custom_nodes
git clone https://github.com/mae-mae-arch/ComfyUI-H3-Studio
```
**ComfyUI Manager**: *Custom Nodes Manager* → *Install via Git URL* → `https://github.com/mae-mae-arch/ComfyUI-H3-Studio`

**ZIP**: *Code → Download ZIP* on GitHub, unzip into `ComfyUI/custom_nodes/` and rename the folder to `ComfyUI-H3-Studio`.

H3 Studio has no Python dependencies of its own.

## 2. Required node packs
Install these the same way (Git or ComfyUI Manager). Each one may have its own install steps; follow its README.

| Pack | Needed for |
|---|---|
| [BExplains/ComfyUI-RefPacks](https://github.com/BExplains/ComfyUI-RefPacks) | Load / Add / Save RefPack |
| [BExplains/ComfyUI-MiniMax-H3-RefPacks](https://github.com/BExplains/ComfyUI-MiniMax-H3-RefPacks) | RefPack → H3 encoder |
| [chanon/comfyui-obvpm](https://github.com/chanon/comfyui-obvpm) | CleanVRAM (used by the upscale) |
| [chanon/comfyui-obvpm-timeline](https://github.com/chanon/comfyui-obvpm-timeline) | Timeline, Result Preview, save, joint upscale |
| [LBH-123-AI/Comfyui_Minimax_h3_latent_Upscaler](https://github.com/LBH-123-AI/Comfyui_Minimax_h3_latent_Upscaler) | Latent upscaler 3D |

Optional:

| Pack | Only when |
|---|---|
| [larryvrh/ComfyUI-MiniMax-H3-Turbo](https://github.com/larryvrh/ComfyUI-MiniMax-H3-Turbo) | you use the `larryvrh` preset |
| [xmarre/ComfyUI-Spectrum-MiniMax-H3](https://github.com/xmarre/ComfyUI-Spectrum-MiniMax-H3) | a preset has `"spectrum": true` |
| [kijai/ComfyUI-KJNodes](https://github.com/kijai/ComfyUI-KJNodes) | a preset has `"attention": "sage"` |
| [alisson-anjos/ComfyUI-H3-Text-Encoders](https://github.com/alisson-anjos/ComfyUI-H3-Text-Encoders) | you want Plato's Key (a lighter text encoder), see [USAGE](USAGE.md#lighter-text-encoder-platos-key) |

## 3. Model files
Put each file in the folder shown, inside `ComfyUI/models/`.

| What | File | Folder | Download |
|---|---|---|---|
| H3 model | `minimax_h3_ref2va_pruned_int8_convrot.safetensors` | `diffusion_models/` | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/diffusion_models/minimax_h3_ref2va_pruned_int8_convrot.safetensors) |
| Text encoder | `qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors` | `text_encoders/` | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/text_encoders/qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors) |
| Video VAE (generate) | `minimax_h3_video_vae_int8_convrot.safetensors` | `vae/` | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_int8_convrot.safetensors) |
| Video VAE (upscale) | `minimax_h3_video_vae_fp16.safetensors` | `vae/` | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_video_vae_fp16.safetensors) |
| Audio VAE | `minimax_h3_audio_vae_fp32.safetensors` | `vae/` | [Comfy-Org/MiniMax-H3](https://huggingface.co/Comfy-Org/MiniMax-H3/blob/main/vae/minimax_h3_audio_vae_fp32.safetensors) |
| Turbo LoRA (`lightx2v` preset) | `minimax_h3_ref2v_turbo_8step_v1.0_768p_comfyui_bf16.safetensors` | `loras/` | [lightx2v/Minimax-h3-Turbo](https://huggingface.co/lightx2v/Minimax-h3-Turbo/blob/main/minimax_h3_ref2v_turbo_8step_v1.0_768p_comfyui_bf16.safetensors) |
| Live preview (tiny VAE) | `taeh3.safetensors` | `vae_approx/` | [Kijai/MiniMax-H3-TAE](https://huggingface.co/Kijai/MiniMax-H3-TAE/blob/main/vae_approx/taeh3.safetensors) |
| Latent upscaler | `minimax_h3_latent_upscaler_3d_conv_v1_fp16.safetensors` | `latent_upscale_models/` | [LBH-123-AI/Minimax_h3_latent_Upscaler](https://huggingface.co/LBH-123-AI/Minimax_h3_latent_Upscaler/blob/main/minimax_h3_latent_upscaler_3d_conv_v1/minimax_h3_latent_upscaler_3d_conv_v1_fp16.safetensors) |

Optional turbo LoRAs for other presets:
- `larryvrh`: [larryvrh/MiniMax-H3-Turbo-Lora](https://huggingface.co/larryvrh/MiniMax-H3-Turbo-Lora) → `loras/`
- `taomate 3 steps`: [CZMartin22/TaoMate-H3-3step-ComfyUI](https://huggingface.co/CZMartin22/TaoMate-H3-3step-ComfyUI) → `loras/`

If a downloaded file has a different name, change `turbo_lora` in `engine_presets.json`.

The model files are under their own licenses, mostly the
[MiniMax-H3 Community License](https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE).

## 4. Folders
```
ComfyUI/models/
├── diffusion_models/       H3 model
├── text_encoders/          text encoder
├── vae/                    video + audio VAE
├── vae_approx/             taeh3 (live preview)
├── loras/                  turbo and content LoRAs
├── latent_upscale_models/  latent upscaler
└── refpacks/               made by H3 Studio
    ├── characters/  items/  outfits/  locations/
    └── styles/  voices/  motions/
```
`refpacks/` and its folders are created when you save your first RefPack.

## 5. Check
Restart ComfyUI and open `workflows/MiniMax_H3_Studio_RefPacks_Timeline_v6.json`
(drag it onto the canvas, or *Workflow → Open*).

- **Red nodes / "missing node types"**: a required pack is not installed or failed to load. Check the ComfyUI console.
- **"file not found" / empty dropdown**: a model file is missing or in the wrong folder (table above).
  The **📦 MODELS** note in the workflow has the same table.
