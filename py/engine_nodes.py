"""H3 Studio engine nodes: the Engine room of the OBVPM H3 workflow in a few nodes.

Each node expands (ComfyUI node expansion) into the same installed nodes the
original workflow wired by hand: core samplers and loaders, obvpm-timeline's
pins / save / joint render, BExplains' RefPack encoder, the latent upscaler.
The expanded nodes run as real nodes, so caching, previews, progress and the
sidecars the Timeline reads are exactly what the original graph produced.

Timeline mode switching (the original MuteGate groups) is done with lazy
inputs: the generate side is skipped while the Timeline upscales and the
upscale side is skipped otherwise.
"""
import json
from pathlib import Path

import folder_paths
import nodes
from comfy_execution.graph_utils import ExecutionBlocker, GraphBuilder

from .library import find_file
from .prompt import resolve_aliases

CATEGORY = "H3 Studio/Engine"
ENGINE_TYPE = "H3S_ENGINE"
PRESETS_FILE = Path(__file__).parent.parent / "engine_presets.json"

DEFAULT_UNET = "minimax_h3_ref2va_pruned_int8_convrot.safetensors"
DEFAULT_CLIP = "qwen3vl_32b_minimax_h3_nvfp4_awq.safetensors"
DEFAULT_GEN_VIDEO_VAE = "minimax_h3_video_vae_int8_convrot.safetensors"
DEFAULT_VIDEO_VAE = "minimax_h3_video_vae_fp16.safetensors"
DEFAULT_AUDIO_VAE = "minimax_h3_audio_vae_fp32.safetensors"
DEFAULT_UPSCALER = "minimax_h3_latent_upscaler_3d_conv_v1_fp16.safetensors"
FROM_PRESET = "(galing sa preset)"
NO_LORA = "None"

# The Spectrum settings the original "H3 Model Optimization" subgraph used.
SPECTRUM = dict(
    enabled=True, blend_weight=0.5, degree=1, ridge_lambda=0.1, window_size=2.0, flex_window=0.75,
    warmup_steps=1, tail_actual_steps=1, max_history=8, debug=False, history_storage="system_ram",
    bootstrap_first_forecast=True, anchor_residual_feedback=False, selective_rollback_correction=False,
    offline_smoothing_replay=True, audio_blend_weight=0.0, offline_archive_storage="system_ram",
    model_aware_mode="off", model_aware_risk_threshold=0.65, model_aware_trust_shrinkage=False,
    model_aware_replay_generic_correction=False, generic_correction_mode="coordinate_rls",
    generic_correction_limiter="hard_clip", generic_correction_limit=0.4,
    generic_correction_attenuation="no_attenuation", sa_pece_forecast_policy="balanced")
ATTENTION = {"pytorch": "pytorch attention", "comfy_kitchen": "comfy kitchen attention"}


def _presets():
    return json.loads(PRESETS_FILE.read_text(encoding="utf-8"))


def _options(node_class, name, fallback):
    """Combo options of another node's input (so lists stay in sync with that node)."""
    cls = nodes.NODE_CLASS_MAPPINGS.get(node_class)
    if cls is None:
        return [fallback]
    it = cls.INPUT_TYPES()
    spec = it["required"].get(name) or it.get("optional", {}).get(name)
    values = spec[0] if isinstance(spec[0], list) else spec[1].get("options", [])
    return list(values) or [fallback]


def _files(folder, default):
    return folder_paths.get_filename_list(folder) or [default]


def _file_input(files, default, tooltip=None):
    opts = {"default": find_file(files, default)}
    if tooltip:
        opts["tooltip"] = tooltip
    return (files, opts)


def _require(class_type, why):
    if class_type not in nodes.NODE_CLASS_MAPPINGS:
        raise RuntimeError(f"Kailangan ang node na '{class_type}' para sa {why}, pero hindi ito naka-install.")


def _blocked(count):
    return {"result": tuple(ExecutionBlocker(None) for _ in range(count))}


def _missing(names, values):
    # unevaluated lazy inputs arrive as None; unconnected optional ones are absent
    return [n for n in names if n in values and values[n] is None]


# ---------------------------------------------------------------------------
class H3StudioProjectFolder:
    """One widget on purpose: the Timeline and Result Preview read the folder
    off a single-widget node when they trace their base_folder wire."""

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"project_folder": ("STRING", {
            "default": "my_film",
            "tooltip": "Folder sa ComfyUI/output kung saan naka-save ang lahat ng clip ng pelikulang ito (hal. hotel_ep1)."})}}

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("base_folder",)
    FUNCTION = "run"
    CATEGORY = CATEGORY
    DESCRIPTION = "Project folder ng pelikula. Ikabit sa Timeline, Generate at Upscale engine."

    def run(self, project_folder):
        return (project_folder,)


class H3StudioShotSettings:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "prompt": ("STRING", {"multiline": True, "default": "",
                                  "tooltip": "Prompt ng clip. Puwede ang alias mula sa Cast (<Mara>) o buong structured prompt."}),
            "aspect_ratio": (_options("ResolutionSelector", "aspect_ratio", "16:9 (Widescreen)"), {
                "default": "16:9 (Widescreen)", "tooltip": "Hugis ng video: 16:9 pahiga, 9:16 patayo, 1:1 parisukat."}),
            "megapixels": ("FLOAT", {"default": 0.7, "min": 0.1, "max": 16.0, "step": 0.05,
                                     "tooltip": "Laki ng video bago mag-upscale. Mas mataas = mas detalyado, mas mabagal."}),
            "seed": ("INT", {"default": 1, "min": 0, "max": 0xffffffffffffffff, "control_after_generate": True,
                             "tooltip": "Parehong seed + parehong settings = parehong video."}),
        }}

    RETURN_TYPES = ("STRING", "INT", "INT", "INT")
    RETURN_NAMES = ("prompt", "width", "height", "seed")
    FUNCTION = "run"
    CATEGORY = CATEGORY
    DESCRIPTION = "Prompt, laki at seed ng susunod na clip (pinapalitan ang H3 REF2VA Input subgraph at Seed node)."

    def run(self, prompt, aspect_ratio, megapixels, seed):
        g = GraphBuilder()
        res = g.node("ResolutionSelector", aspect_ratio=aspect_ratio, megapixels=megapixels, multiple=32)
        return {"result": (prompt, res.out(0), res.out(1), seed), "expand": g.finalize()}


class H3StudioEngineSettings:
    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {
            "preset": (list(_presets()), {
                "default": "lightx2v",
                "tooltip": "Engine preset. lightx2v = mabilis (8 steps, turbo LoRA). vanilla = mas mabagal, walang turbo.\n"
                           "Ang mga preset ay nasa engine_presets.json ng H3 Studio; puwedeng magdagdag doon."}),
            "model": ([FROM_PRESET] + _files("diffusion_models", DEFAULT_UNET), {
                "default": FROM_PRESET,
                "tooltip": "Ang H3 model. '(galing sa preset)' = ang model ng preset, o ang default na H3 model."}),
        }}

    RETURN_TYPES = (ENGINE_TYPE,)
    RETURN_NAMES = ("engine",)
    FUNCTION = "run"
    CATEGORY = CATEGORY
    DESCRIPTION = "Engine settings (model, attention, turbo LoRA, steps, sampler...). Pinapalitan ang Value Presets ng engine."

    def run(self, preset, model):
        settings = {"model": DEFAULT_UNET, "sparse_attention": "none", **_presets()[preset]}
        if model != FROM_PRESET:
            settings["model"] = model
        settings["model"] = find_file(_files("diffusion_models", DEFAULT_UNET), settings["model"])
        settings["turbo_lora"] = find_file(_files("loras", NO_LORA), settings["turbo_lora"])
        return (settings,)


class H3StudioModel:
    @classmethod
    def INPUT_TYPES(cls):
        loras = [NO_LORA] + _files("loras", NO_LORA)
        req = {
            "gen_engine": (ENGINE_TYPE, {"tooltip": "Engine settings para sa generation."}),
            "upscale_engine": (ENGINE_TYPE, {"tooltip": "Engine settings para sa upscale."}),
            "upscaling": ("BOOLEAN", {"default": False, "tooltip": "Galing sa Timeline: ON = gamitin ang upscale engine settings."}),
        }
        for i in (1, 2, 3):
            req[f"lora_{i}"] = (loras, {"default": NO_LORA, "tooltip": "Content LoRA (opsyonal). None = wala."})
            req[f"lora_{i}_strength"] = ("FLOAT", {"default": 1.0, "min": -10.0, "max": 10.0, "step": 0.05,
                                                   "tooltip": "Lakas ng LoRA. 1.0 = gaya ng pagka-train."})
        req.update({
            "vram_headroom": ("BOOLEAN", {"default": True, "tooltip": "Magtira ng libreng VRAM habang nagsa-sample. Iwanang ON sa laptop GPU."}),
            "headroom_gb": ("FLOAT", {"default": 2.0, "min": 0.0, "max": 24.0, "step": 0.5, "tooltip": "Ilang GB ang laging libre."}),
            "live_preview": (_options("H3LivePreview", "tiny_vae", "taeh3.safetensors"), {
                "default": "taeh3.safetensors", "tooltip": "Tiny VAE para sa live preview habang nagge-generate."}),
            "preview_size": ("INT", {"default": 640, "min": 128, "max": 2048, "tooltip": "Pinakamalaking laki ng live preview."}),
        })
        return {"required": req}

    RETURN_TYPES = ("MODEL", "MODEL")
    RETURN_NAMES = ("model", "model_no_preview")
    OUTPUT_TOOLTIPS = ("Model na may live preview (para sa Generate).", "Model na walang live preview (para sa Upscale).")
    FUNCTION = "run"
    CATEGORY = CATEGORY
    DESCRIPTION = ("H3 model: UNET + content LoRAs + optimization (sigma shift, turbo LoRA, attention, sparse attention, "
                   "Spectrum) + VRAM headroom + live preview. Pinapalitan ang UNETLoader, LoRA loader at H3 Model Optimization.")

    def run(self, gen_engine, upscale_engine, upscaling, vram_headroom, headroom_gb, live_preview, preview_size, **loras):
        s = upscale_engine if upscaling else gen_engine
        g = GraphBuilder()
        m = g.node("UNETLoader", unet_name=s["model"], weight_dtype="default").out(0)
        for i in (1, 2, 3):
            if loras[f"lora_{i}"] != NO_LORA:
                m = g.node("LoraLoaderModelOnly", model=m, lora_name=loras[f"lora_{i}"],
                           strength_model=loras[f"lora_{i}_strength"]).out(0)
        m = g.node("MiniMaxH3SigmaShift", model=m, shift_video=s["shift_video"], shift_audio=s["shift_audio"]).out(0)
        if s["turbo_loader"] == "normal":
            m = g.node("LoraLoaderModelOnly", model=m, lora_name=s["turbo_lora"], strength_model=s["turbo_strength"]).out(0)
        elif s["turbo_loader"] == "larryvrh":
            _require("MiniMaxH3TurboLoRA", "turbo_loader larryvrh")
            m = g.node("MiniMaxH3TurboLoRA", model=m, lora_name=s["turbo_lora"], strength=s["turbo_strength"], low_vram=False).out(0)
        if s["attention"] == "sage":
            _require("MiniMaxH3MemoryEfficientSageAttentionPatch", "attention sage")
            m = g.node("MiniMaxH3MemoryEfficientSageAttentionPatch", model=m).out(0)
        else:
            m = g.node("ModelAttentionBackend", model=m, attention=ATTENTION[s["attention"]]).out(0)
        if s.get("sparse_attention") == "vsa":
            m = g.node("BlockSparseAttention", model=m, selection="vsa", start_percent=0.2, end_percent=1.0,
                       dense_blocks="", min_tokens=12288, extra_tokens=256, sink_conditioning="exact_kv_and_rows",
                       verbose=False, **{"selection.keep_percent": 10.0}).out(0)
        if s.get("spectrum"):
            _require("SpectrumApplyMiniMaxH3", "spectrum")
            m = g.node("SpectrumApplyMiniMaxH3", model=m, **SPECTRUM).out(0)
        m = g.node("H3VramHeadroom", model=m, enabled=vram_headroom, headroom_gb=headroom_gb, count_guides=True).out(0)
        previewed = g.node("H3LivePreview", model=m, tiny_vae=live_preview, max_size=preview_size).out(0)
        return {"result": (previewed, m), "expand": g.finalize()}


class H3StudioGenerate:
    LAZY = ("model", "references", "engine", "prompt", "width", "height", "length", "seed", "pin_specs", "clip")

    @classmethod
    def INPUT_TYPES(cls):
        lazy = {"lazy": True}
        return {
            "required": {
                "model": ("MODEL", {**lazy, "tooltip": "Model mula sa H3 Studio · Model (output na 'model')."}),
                "references": ("BEXPLAINS_REFERENCES", {**lazy, "tooltip": "Mula sa 🎬 RefPacks."}),
                "engine": (ENGINE_TYPE, {**lazy, "tooltip": "Gen engine settings (steps, sampler, scheduler)."}),
                "prompt": ("STRING", {**lazy, "forceInput": True}),
                "width": ("INT", {**lazy, "forceInput": True}),
                "height": ("INT", {**lazy, "forceInput": True}),
                "length": ("INT", {**lazy, "forceInput": True, "tooltip": "Haba sa frames, mula sa Timeline."}),
                "seed": ("INT", {**lazy, "forceInput": True}),
                "upscaling": ("BOOLEAN", {"default": False, "tooltip": "Galing sa Timeline. ON = hindi tatakbo ang generation."}),
                "base_folder": ("STRING", {"default": "my_film", "tooltip": "Project folder (ikabit mula sa Project Folder)."}),
                "filename_prefix": ("STRING", {"default": "clip", "tooltip": "Pangalan ng mga clip: <folder>/clip_00001.mp4"}),
                "clip_name": _file_input(_files("text_encoders", DEFAULT_CLIP), DEFAULT_CLIP, "H3 text encoder. Hindi ginagamit kapag may nakakabit sa clip input."),
                "video_vae": _file_input(_files("vae", DEFAULT_GEN_VIDEO_VAE), DEFAULT_GEN_VIDEO_VAE, "H3 video VAE para sa generation."),
                "audio_vae": _file_input(_files("vae", DEFAULT_AUDIO_VAE), DEFAULT_AUDIO_VAE, "H3 audio VAE."),
                "negative_prompt": ("STRING", {"default": "", "tooltip": "Negative prompt (karaniwang walang laman)."}),
                "allow_raw_prompt": ("BOOLEAN", {"default": True, "tooltip": "ON = tinatanggap ang structured prompt (subject_definitions:, [Shot 1])."}),
                "use_only_referenced": ("BOOLEAN", {"default": False, "tooltip": "OFF = isinasama ang lahat ng naka-ON na RefPack kahit hindi binanggit sa prompt."}),
                "auto_outfit": ("BOOLEAN", {"default": False}),
                "generation_mode": (["Auto", "Image", "Video"], {"default": "Video"}),
                "snap_window_down_to_available": ("BOOLEAN", {"default": True, "tooltip": "Para sa extend/prepend pins ng Timeline."}),
                "crf": ("INT", {"default": 19, "min": 0, "max": 51, "tooltip": "Kalidad ng MP4. Mas mababa = mas maganda, mas malaking file."}),
            },
            "optional": {
                "pin_specs": ("OBVPM_H3_PINSPECS", {**lazy, "tooltip": "Mula sa Timeline (extend/prepend)."}),
                "clip": ("CLIP", {**lazy, "tooltip": "OPTIONAL. Ibang text encoder, hal. Load CLIP -> Plato's Key Patch CLIP. Kapag nakakabit, hindi na ilo-load ang clip_name."}),
            },
        }

    RETURN_TYPES = ("STRING", "STRING")
    RETURN_NAMES = ("path", "reference_map")
    OUTPUT_TOOLTIPS = ("Ang na-save na clip. Ikabit sa Result Preview.", "Picture map at compiled prompt ng encoder.")
    FUNCTION = "run"
    CATEGORY = CATEGORY
    DESCRIPTION = ("Gumagawa ng isang clip: RefPack encoder -> Timeline pins -> sampling -> decode -> save with MCtx. "
                   "Hindi tumatakbo habang naka-ON ang upscale sa Timeline.")

    def check_lazy_status(self, upscaling, **kwargs):
        return [] if upscaling else _missing(self.LAZY, kwargs)

    def run(self, upscaling, model=None, references=None, engine=None, prompt=None, width=None, height=None,
            length=None, seed=None, pin_specs=None, clip=None, **w):
        if upscaling:
            return _blocked(2)
        g = GraphBuilder()
        if clip is None:
            clip = g.node("CLIPLoader", clip_name=w["clip_name"], type="minimax", device="default").out(0)
        vvae = g.node("VAELoader", vae_name=w["video_vae"]).out(0)
        avae = g.node("VAELoader", vae_name=w["audio_vae"]).out(0)
        enc = g.node("BExplainsRefPackToH3", model=model, clip=clip, references=references, vae=vvae,
                     prompt=resolve_aliases(prompt, references), negative_prompt=w["negative_prompt"], width=width, height=height, length=length,
                     auto_outfit=w["auto_outfit"], log_performance=False, compress_motion=False,
                     allow_raw_prompt=w["allow_raw_prompt"], generation_mode=w["generation_mode"],
                     use_only_referenced=w["use_only_referenced"])
        pins = g.node("H3MCtxApplyPins", conditioning=enc.out(1), latent=enc.out(3), video_vae=vvae, audio_vae=avae,
                      pin_specs=pin_specs, snap_window_down_to_available=w["snap_window_down_to_available"],
                      freeze_audio=False, masked_audio_feather=8, audio_denoise=0.0)
        samples = g.node("SamplerCustomAdvanced",
                         noise=g.node("RandomNoise", noise_seed=seed).out(0),
                         guider=g.node("BasicGuider", model=model, conditioning=pins.out(0)).out(0),
                         sampler=g.node("KSamplerSelect", sampler_name=engine["sampler"]).out(0),
                         sigmas=g.node("BasicScheduler", model=model, scheduler=engine["scheduler"],
                                       steps=engine["steps"], denoise=1.0).out(0),
                         latent_image=pins.out(1)).out(1)
        save = g.node("H3TrimAndSaveVideoWithMCtx", samples=samples,
                      images=g.node("VAEDecode", samples=samples, vae=vvae).out(0),
                      audio=g.node("VAEDecodeAudio", samples=samples, vae=avae).out(0),
                      pins=pins.out(2), conditioning=pins.out(0), base_folder=w["base_folder"],
                      filename_prefix=w["filename_prefix"], crf=w["crf"], save_conditioning=True, metadata="")
        return {"result": (save.out(0), enc.out(4)), "expand": g.finalize()}


class H3StudioUpscaleEngine:
    LAZY = ("model", "engine", "sequence", "seed")

    @classmethod
    def INPUT_TYPES(cls):
        lazy = {"lazy": True}
        return {"required": {
            "model": ("MODEL", {**lazy, "tooltip": "Model mula sa H3 Studio · Model (output na 'model_no_preview')."}),
            "engine": (ENGINE_TYPE, {**lazy, "tooltip": "Upscale engine settings."}),
            "sequence": ("STRING", {**lazy, "forceInput": True, "tooltip": "Ang pelikula mula sa Timeline."}),
            "seed": ("INT", {**lazy, "forceInput": True}),
            "upscaling": ("BOOLEAN", {"default": False, "tooltip": "Galing sa Timeline. OFF = hindi tatakbo ang upscale."}),
            "base_folder": ("STRING", {"default": "my_film", "tooltip": "Project folder (ikabit mula sa Project Folder)."}),
            "filename_prefix": ("STRING", {"default": "upscale"}),
            "upscale_to_megapixels": ("FLOAT", {"default": 2.0, "min": 0.1, "max": 16.0, "step": 0.1,
                                                "tooltip": "Laki pagkatapos ng upscale. 2 = mga 1920x1080. Palaki lang."}),
            "refine_amount": ("FLOAT", {"default": 0.2, "min": 0.0, "max": 1.0, "step": 0.01,
                                        "tooltip": "Gaano karami ang muling gagawin. Mababa = kapareho ng orihinal; mataas = mas maraming bagong detalye."}),
            "video_vae": _file_input(_files("vae", DEFAULT_VIDEO_VAE), DEFAULT_VIDEO_VAE),
            "audio_vae": _file_input(_files("vae", DEFAULT_AUDIO_VAE), DEFAULT_AUDIO_VAE),
            "upscaler_model": _file_input(_options("MinimaxH3LatentUpscaler3D", "model_name", DEFAULT_UPSCALER), DEFAULT_UPSCALER),
            "window_seconds": ("FLOAT", {"default": 3.0, "min": 0.1, "max": 600.0, "tooltip": "Context window ng refine (segundo)."}),
            "overlap_seconds": ("FLOAT", {"default": 0.8, "min": 0.0, "max": 600.0}),
            "render_window_seconds": ("FLOAT", {"default": 5.0, "min": 0.5, "max": 600.0}),
            "crf": ("INT", {"default": 19, "min": 0, "max": 51}),
        }}

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("path",)
    OUTPUT_TOOLTIPS = ("Ang na-upscale na video. Ikabit sa Result Preview.",)
    FUNCTION = "run"
    CATEGORY = CATEGORY
    DESCRIPTION = ("Upscale ng buong pelikula: joint latent -> latent upscaler 3D -> refine sampling (context windows) -> "
                   "joint render. Tumatakbo lang kapag naka-ON ang upscale sa Timeline.")

    def check_lazy_status(self, upscaling, **kwargs):
        return _missing(self.LAZY, kwargs) if upscaling else []

    def run(self, upscaling, model=None, engine=None, sequence=None, seed=None, **w):
        if not upscaling:
            return _blocked(1)
        g = GraphBuilder()
        vvae = g.node("VAELoader", vae_name=w["video_vae"]).out(0)
        avae = g.node("VAELoader", vae_name=w["audio_vae"]).out(0)
        joint = g.node("H3JointLatent", sequence=sequence)
        split = g.node("LTXVSeparateAVLatent", av_latent=joint.out(0))
        up = g.node("MinimaxH3LatentUpscaler3D", latent=split.out(0), model_name=w["upscaler_model"], mode="megapixels",
                    align=32, enable_temporal_chunking=True, force_unload=True, device="cuda", precision="fp16",
                    **{"mode.megapixels": w["upscale_to_megapixels"]})
        av = g.node("LTXVConcatAVLatent", video_latent=up.out(0), audio_latent=split.out(1))
        held = g.node("H3JointAudioMask", latent=g.node("CleanVRAM (obvpm)", anything=av.out(0)).out(0), audio_denoise=0.0)
        cond = g.node("H3JointConditioning", layout=joint.out(1)).out(0)
        windowed = g.node("H3ContextWindows", model=model, window_seconds=w["window_seconds"],
                          overlap_seconds=w["overlap_seconds"]).out(0)
        samples = g.node("SamplerCustomAdvanced",
                         noise=g.node("RandomNoise", noise_seed=seed).out(0),
                         guider=g.node("BasicGuider", model=windowed, conditioning=cond).out(0),
                         sampler=g.node("KSamplerSelect", sampler_name=engine["sampler"]).out(0),
                         sigmas=g.node("BasicScheduler", model=windowed, scheduler=engine["scheduler"],
                                       steps=engine["steps"], denoise=w["refine_amount"]).out(0),
                         latent_image=held.out(0)).out(1)
        render = g.node("H3JointRender", samples=g.node("CleanVRAM (obvpm)", anything=samples).out(0),
                        vae=vvae, audio_vae=avae, conditioning=cond, source_audio=split.out(1), layout=joint.out(1),
                        base_folder=w["base_folder"], filename_prefix=w["filename_prefix"], crf=w["crf"],
                        window_seconds=w["render_window_seconds"])
        return {"result": (render.out(0),), "expand": g.finalize()}


NODE_CLASS_MAPPINGS = {
    "H3StudioProjectFolder": H3StudioProjectFolder,
    "H3StudioShotSettings": H3StudioShotSettings,
    "H3StudioEngineSettings": H3StudioEngineSettings,
    "H3StudioModel": H3StudioModel,
    "H3StudioGenerate": H3StudioGenerate,
    "H3StudioUpscaleEngine": H3StudioUpscaleEngine,
}
NODE_DISPLAY_NAME_MAPPINGS = {
    "H3StudioProjectFolder": "📁 H3 Studio · Project Folder",
    "H3StudioShotSettings": "✍️ H3 Studio · Shot Settings",
    "H3StudioEngineSettings": "⚙ H3 Studio · Engine Settings",
    "H3StudioModel": "🧠 H3 Studio · Model",
    "H3StudioGenerate": "🎬 H3 Studio · Generate",
    "H3StudioUpscaleEngine": "⬆ H3 Studio · Upscale Engine",
}
