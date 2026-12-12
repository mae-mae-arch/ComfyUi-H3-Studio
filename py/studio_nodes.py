"""H3 Studio nodes: organised, UI-friendly front-ends for BExplains RefPacks.

These nodes do NOT re-implement RefPack encoding, storage or H3 conditioning.
They call the installed BExplains nodes (looked up from ComfyUI's global node
registry at run time), so results are identical to the original
Load RefPack -> Add RefPack chain and Encode -> Save RefPack nodes.
"""
import hashlib
import json
from pathlib import Path

import av
import numpy as np
import torch

import folder_paths
import nodes
from comfy_execution.graph_utils import ExecutionBlocker

from .library import (
    CATEGORIES,
    REFPACK_ROOT,
    category_folder,
    find_file,
    pack_path,
)
from .prompt import group_labels

CATEGORY = "H3 Studio"
PACK_TYPE = "BEXPLAINS_REFPACK"
SET_TYPE = "BEXPLAINS_REFERENCES"
MOTION_SECONDS = 15  # of an uploaded motion clip

DEFAULT_CAST = json.dumps({"slots": [
    {"file": "", "role": "character", "alias": "", "enabled": False} for _ in range(8)
]})


def _bexplains(name):
    """Return an instance of an installed BExplains node class."""
    cls = nodes.NODE_CLASS_MAPPINGS.get(name)
    if cls is None:
        raise RuntimeError(
            f"Hindi makita ang node na '{name}'. Siguraduhing naka-install ang "
            "BExplains_RefPacks at BExplains_H3_RefPacks, tapos i-restart ang ComfyUI.")
    return cls()


def _parse_cast(cast_data):
    try:
        data = json.loads(cast_data or "{}")
    except json.JSONDecodeError as e:
        raise ValueError(f"Sira ang cast_data JSON: {e}")
    slots = data.get("slots", [])
    if not isinstance(slots, list):
        raise ValueError("cast_data.slots ay dapat listahan.")
    return slots


def _build_cast(cast_data, references):
    """Load + add every enabled slot. Returns (references or None, info text)."""
    slots = _parse_cast(cast_data)
    loader = _bexplains("BExplainsLoadRefPack")
    adder = _bexplains("BExplainsAddRefPack")
    refs = references
    lines = []
    for i, slot in enumerate(slots, 1):
        if not slot.get("enabled") or not slot.get("file"):
            continue
        role = slot.get("role") or "character"
        alias = (slot.get("alias") or "").strip()
        (pack,) = loader.load(slot["file"], True)
        stem = Path(slot["file"]).stem
        kinds = {e["kind"] for e in pack["entries"]}
        if kinds == {"image", "audio"} and role != "audio":
            # a RefPack with a face and a voice: BExplains takes the pictures and the voice as two groups
            alias = alias or stem
            for kind, group_role, group_alias in (("image", role, alias), ("audio", "audio", f"{alias}_voice")):
                part = {**pack, "entries": [e for e in pack["entries"] if e["kind"] == kind]}
                (refs,) = adder.add(part, group_role, references=refs, alias=group_alias)
            tags = [", ".join(label.strip("<>") for label in labels) for labels in group_labels(refs)[-2:]]
            lines.append(f"Slot {i}: {tags[0]} + {tags[1]} = {stem}  [{role} + voice]"
                         f"  -> gamitin ang <{alias}> (mukha) at <{alias}_voice> (boses) sa prompt")
            continue
        (refs,) = adder.add(pack, role, references=refs, alias=alias)
        tag = ", ".join(label.strip("<>") for label in group_labels(refs)[-1])
        lines.append(f"Slot {i}: {tag} = {stem}  [{role}]"
                     + (f"  -> gamitin ang <{alias}> sa prompt" if alias else ""))
    return refs, "\n".join(lines) or "(galing lang sa naka-kabit na references)"


def _cast_hash(cast_data):
    h = hashlib.sha256((cast_data or "").encode())
    try:
        for slot in _parse_cast(cast_data):
            if slot.get("enabled") and slot.get("file"):
                p = pack_path(slot["file"])
                if p.exists():
                    s = p.stat()
                    h.update(f"{slot['file']}:{s.st_mtime_ns}:{s.st_size}".encode())
                else:
                    h.update(f"{slot['file']}:missing".encode())
    except Exception:
        pass
    return h.hexdigest()


NO_SLOT_ERROR = "Walang naka-on na slot sa Cast. Pumili ng RefPack sa kahit isang slot at i-on ito."

CAST_DATA_INPUT = ("STRING", {
    "default": DEFAULT_CAST,
    "tooltip": "Dito naka-save ang mga pinili mo sa Cast panel (JSON). "
               "Hindi mo kailangang galawin ito, ang panel ang nag-a-update nito."})
REFERENCES_OUTPUT_TOOLTIP = (
    "Ang buong listahan ng references (pareho sa output ng huling 'Role' node sa lumang workflow). "
    "Ikabit sa Set_h3_refpacks o diretso sa RefPack to H3 Encoder.")


# ---------------------------------------------------------------------------
# Cast node
# ---------------------------------------------------------------------------
class H3StudioCast:
    """Pick saved RefPacks from an organised library and assemble them in order."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {"cast_data": CAST_DATA_INPUT},
            "optional": {
                "references": (SET_TYPE, {
                    "tooltip": "OPTIONAL. Ikabit dito ang output ng isa pang Cast node kung kailangan mo ng "
                               "higit sa 8 slot. Ang mga slot ng node na ito ay idudugtong pagkatapos ng mga iyon."}),
            },
        }

    RETURN_TYPES = (SET_TYPE, "STRING")
    RETURN_NAMES = ("references", "cast_info")
    OUTPUT_TOOLTIPS = (
        REFERENCES_OUTPUT_TOOLTIP,
        "Buod ng cast: aling slot ang Picture 1, Picture 2, atbp. at ang mga alias.",
    )
    FUNCTION = "run"
    CATEGORY = CATEGORY
    OUTPUT_NODE = True
    DESCRIPTION = (
        "Cast board ng H3 Studio. Pumili ng RefPack sa bawat slot (character, item, location, outfit, "
        "style, voice...), piliin ang role, lagyan ng alias kung gusto, at i-on ang slot. "
        "Pinapalitan nito ang 8 'Load RefPack' + 8 'Add RefPack' na node. Ang pagkakasunod ng slot ang "
        "magiging Picture 1, Picture 2, ... sa prompt.")

    def run(self, cast_data, references=None):
        refs, info = _build_cast(cast_data, references)
        if refs is None:
            raise ValueError(NO_SLOT_ERROR)
        return {"ui": {"text": [info]}, "result": (refs, info)}

    @classmethod
    def IS_CHANGED(cls, cast_data, references=None):
        return _cast_hash(cast_data)


# ---------------------------------------------------------------------------
# New RefPack node
# ---------------------------------------------------------------------------
def _load_input_image(name):
    from PIL import Image, ImageOps
    path = folder_paths.get_annotated_filepath(name)
    img = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    arr = np.asarray(img).astype("float32") / 255.0
    return torch.from_numpy(arr)[None, ...]


def _load_input_audio(name):
    from comfy_extras.nodes_audio import load
    waveform, sr = load(folder_paths.get_annotated_filepath(name))
    return {"waveform": waveform.unsqueeze(0), "sample_rate": sr}


def _load_input_video(name, megapixels):
    """The first seconds of an uploaded video at 24 fps, shrunk while decoding so long HD clips fit in RAM."""
    frames, last, start = [], None, None
    limit = MOTION_SECONDS * 24
    with av.open(folder_paths.get_annotated_filepath(name)) as container:
        stream = container.streams.video[0]
        stream.thread_type = "AUTO"
        for frame in container.decode(stream):
            start = frame.time if start is None else start
            while last is not None and len(frames) < limit and len(frames) / 24 < frame.time - start - 1e-3:
                frames.append(last)
            if len(frames) >= limit:
                break
            scale = min(1.0, (megapixels * 1024 * 1024 / (frame.width * frame.height)) ** 0.5 * 1.25)
            rgb = frame.to_ndarray(format="rgb24", width=max(16, round(frame.width * scale)),
                                   height=max(16, round(frame.height * scale)), interpolation="AREA")
            last = np.rot90(rgb, frame.rotation // 90)
    if last is not None and len(frames) < limit:
        frames.append(last)
    return torch.from_numpy(np.stack(frames)).float() / 255.0


def _save_pack(category, name, reference_megapixels, overwrite, media_data,
               video_vae=None, audio_vae=None, images=None, audio=None):
    """Encode the uploaded media with the BExplains encoders and save it. Returns (pack, filename, message)."""
    name = (name or "").strip()
    if not name or any(c in name for c in "/\\:*?\"<>|"):
        raise ValueError("Maglagay ng malinis na pangalan (walang / \\ : * ? \" < > |).")
    try:
        media = json.loads(media_data or "{}")
    except json.JSONDecodeError:
        media = {}
    filename = f"{category_folder(category)}/{name}.safetensors"

    if CATEGORIES[category]["kind"] == "audio":
        if audio is None and media.get("audio"):
            audio = _load_input_audio(media["audio"])
        if audio is None:
            raise ValueError("Walang audio. Mag-upload ng voice clip sa panel o ikabit ang Load Audio.")
        if audio_vae is None:
            raise ValueError("Ikabit ang H3 audio_vae para ma-encode ang voice.")
        (pack,) = _bexplains("BExplainsH3EncodeAudio").encode(audio_vae, audio, name)
    elif CATEGORIES[category]["kind"] == "video":
        if not media.get("video"):
            raise ValueError("Walang video. Mag-upload ng video ng galaw sa panel.")
        if video_vae is None:
            raise ValueError("Ikabit ang H3 video_vae para ma-encode ang motion.")
        (pack,) = _bexplains("BExplainsH3EncodeVideo").encode(
            video_vae, _load_input_video(media["video"], reference_megapixels), 24.0, name,
            reference_megapixels, "trim tail")
    else:
        frames = [_load_input_image(p) for p in media.get("photos", []) if p]
        if images is not None:
            frames.extend(images[i:i + 1] for i in range(images.shape[0]))
        if not frames:
            raise ValueError("Walang larawan. Mag-upload ng 1-4 na larawan sa panel o ikabit ang Load Image.")
        if video_vae is None:
            raise ValueError("Ikabit ang H3 video_vae para ma-encode ang mga larawan.")
        extra = {f"image_{i}": f for i, f in enumerate(frames[1:], 2)}
        (pack,) = _bexplains("BExplainsH3EncodeImages").encode(
            video_vae, frames[0], name, reference_megapixels=reference_megapixels, **extra)
        if media.get("with_voice"):
            # the voice goes in the same file, so the face and the voice always stay together
            if audio is None and media.get("voice"):
                audio = _load_input_audio(media["voice"])
            if audio is None:
                raise ValueError("Naka-ON ang 🎤 Larawan + Boses pero walang voice. Mag-upload ng voice clip o i-OFF ito.")
            if audio_vae is None:
                raise ValueError("Ikabit ang H3 audio_vae para ma-encode ang voice.")
            (voice_pack,) = _bexplains("BExplainsH3EncodeAudio").encode(audio_vae, audio, name)
            pack = {**pack, "target": "h3_video", "source_target": "h3_video", "entries": pack["entries"] + voice_pack["entries"]}

    result = _bexplains("BExplainsSaveRefPack").save(pack, filename, overwrite)
    return pack, filename, result["ui"]["text"][0]


NEWPACK_INPUTS = {
    "category": (list(CATEGORIES.keys()), {
        "default": "character",
        "tooltip": "Anong klase ng RefPack ang gagawin. Dito rin ilalagay ang file: "
                   "models/refpacks/<folder>/. character, item, outfit, location, style = mga larawan. "
                   "voice = audio clip (boses o tunog). motion = video clip (galaw)."}),
    "name": ("STRING", {
        "default": "my_character_v1",
        "tooltip": "Pangalan ng RefPack. Ito ang lalabas sa Library ng Cast. "
                   "Huwag gumamit ng / o \\. Tip: lagyan ng _v1, _v2 para sa mga bersyon."}),
    "reference_megapixels": ("FLOAT", {
        "default": 0.3, "min": 0.01, "max": 8.0, "step": 0.05,
        "tooltip": "Laki ng bawat larawan kapag na-encode (megapixels). 0.3 ang default ng H3: "
                   "sapat na detalye at magaan. Taasan (0.5-1.0) para sa mas pinong mukha/damit, "
                   "pero mas mabigat sa VRAM tuwing gagamitin. Hindi ginagamit sa voice."}),
    "overwrite": ("BOOLEAN", {
        "default": False,
        "tooltip": "OFF: hindi papayag kung may file na na kapareho ang pangalan (ligtas). "
                   "ON: papalitan ang lumang file na may kaparehong pangalan."}),
    "save_now": ("BOOLEAN", {
        "default": False,
        "tooltip": "Kapag OFF, walang ginagawa ang pag-save (hindi mag-e-encode) kaya hindi nito "
                   "pinababagal ang normal na generation. Ang 'I-save lang ito' button ang nag-o-ON nito, "
                   "at babalik ito sa OFF pagkatapos ma-save."}),
    "media_data": ("STRING", {
        "default": json.dumps({"photos": [], "audio": ""}),
        "tooltip": "Listahan ng mga in-upload mong larawan/audio sa panel. Ang panel ang nag-a-update nito."}),
}
VAE_INPUTS = {
    "video_vae": ("VAE", {"tooltip": "H3 VIDEO VAE. Kailangan para sa mga larawan (character, item, ...)."}),
    "audio_vae": ("VAE", {"tooltip": "H3 AUDIO VAE. Kailangan para sa voice."}),
}


class H3StudioNewRefPack:
    """Create and save a RefPack (character, item, location, voice...) in one node."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": NEWPACK_INPUTS,
            "optional": {
                **VAE_INPUTS,
                "images": ("IMAGE", {"tooltip": "OPTIONAL. Puwede ka ring magkabit ng Load Image dito sa halip na mag-upload sa panel. "
                                                "Idadagdag ito pagkatapos ng mga larawan sa panel."}),
                "audio": ("AUDIO", {"tooltip": "OPTIONAL. Puwede ka ring magkabit ng Load Audio dito para sa voice."}),
            },
        }

    RETURN_TYPES = (PACK_TYPE, "STRING")
    RETURN_NAMES = ("refpack", "filename")
    OUTPUT_TOOLTIPS = ("Ang bagong RefPack (puwedeng diretsong gamitin kahit hindi pa naka-save).",
                       "Ang file path sa loob ng models/refpacks.")
    FUNCTION = "run"
    CATEGORY = CATEGORY
    OUTPUT_NODE = True
    DESCRIPTION = (
        "Gumawa ng bagong RefPack sa isang node lang: mag-upload ng 1-4 na larawan (o isang audio para sa voice), "
        "lagyan ng pangalan, i-on ang save_now, at i-click ang 'I-save lang ito' sa panel. "
        "Pinapalitan nito ang Load Image + Batch + MuteGate + Encode + Save na mga node.")

    def run(self, category, name, reference_megapixels, overwrite, save_now, media_data,
            video_vae=None, audio_vae=None, images=None, audio=None):
        if not save_now:
            return {"ui": {"text": ["save_now ay OFF: walang ginawa (normal ito habang nagge-generate)."]},
                    "result": (None, "")}
        pack, filename, text = _save_pack(category, name, reference_megapixels, overwrite, media_data,
                                          video_vae, audio_vae, images, audio)
        return {"ui": {"text": [text], "h3studio_saved": [filename]}, "result": (pack, filename)}

    @classmethod
    def IS_CHANGED(cls, save_now, **kwargs):
        # Always re-run when saving is requested; otherwise a constant (cheap no-op).
        return float("nan") if save_now else "idle"


# ---------------------------------------------------------------------------
# RefPacks node: Cast + New RefPack in one
# ---------------------------------------------------------------------------
class H3StudioRefPacks:
    """Cast board and RefPack maker in one node (web/h3studio_refpacks.js shows them as tabs)."""

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {"cast_data": CAST_DATA_INPUT, **NEWPACK_INPUTS},
            "optional": {
                **VAE_INPUTS,
                "references": (SET_TYPE, {
                    "tooltip": "OPTIONAL. Mga references mula sa ibang Cast/RefPacks node. "
                               "Ang mga slot dito ay idudugtong pagkatapos ng mga iyon."}),
                "video_vae_name": (folder_paths.get_filename_list("vae"), {
                    "default": find_file(folder_paths.get_filename_list("vae"), "minimax_h3_video_vae_int8_convrot.safetensors"),
                    "tooltip": "Video VAE na ilo-load kapag nagse-save ng larawan at walang nakakabit na video_vae."}),
                "audio_vae_name": (folder_paths.get_filename_list("vae"), {
                    "default": find_file(folder_paths.get_filename_list("vae"), "minimax_h3_audio_vae_fp32.safetensors"),
                    "tooltip": "Audio VAE na ilo-load kapag nagse-save ng voice at walang nakakabit na audio_vae."}),
            },
        }

    RETURN_TYPES = (SET_TYPE,)
    RETURN_NAMES = ("references",)
    OUTPUT_TOOLTIPS = (REFERENCES_OUTPUT_TOOLTIP,)
    FUNCTION = "run"
    CATEGORY = CATEGORY
    OUTPUT_NODE = True
    DESCRIPTION = (
        "RefPacks sa iisang node. Tab na 🎬 Cast: piliin ang mga RefPack ng eksena (Picture 1, 2, ...). "
        "Tab na ➕ Bagong RefPack: mag-upload ng larawan o boses at i-save bilang RefPack.")

    def run(self, cast_data, category, name, reference_megapixels, overwrite, save_now, media_data,
            video_vae=None, audio_vae=None, references=None, video_vae_name=None, audio_vae_name=None):
        ui = {}
        if save_now:
            # load the VAE here only when saving, so normal runs never load it
            with_voice = json.loads(media_data or "{}").get("with_voice")
            if CATEGORIES[category]["kind"] == "audio":
                audio_vae = audio_vae or nodes.VAELoader().load_vae(audio_vae_name)[0]
            else:
                video_vae = video_vae or nodes.VAELoader().load_vae(video_vae_name)[0]
                if with_voice:
                    audio_vae = audio_vae or nodes.VAELoader().load_vae(audio_vae_name)[0]
            _, filename, text = _save_pack(category, name, reference_megapixels, overwrite, media_data,
                                           video_vae, audio_vae)
            ui = {"saved_text": [text], "h3studio_saved": [filename]}
        refs, info = _build_cast(cast_data, references)
        if refs is None and not save_now:
            raise ValueError(NO_SLOT_ERROR)
        # saved with an empty cast: nothing to generate, so stop the nodes after this one
        return {"ui": {"text": [info], **ui}, "result": (ExecutionBlocker(None) if refs is None else refs,)}

    @classmethod
    def IS_CHANGED(cls, cast_data, save_now, **kwargs):
        return float("nan") if save_now else _cast_hash(cast_data)


class _PanelNode:
    """UI-only panel. The browser marks it virtual so it is never queued; it is
    registered here so the server also knows the type."""

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {}}

    RETURN_TYPES = ()
    FUNCTION = "noop"
    CATEGORY = CATEGORY

    def noop(self):
        return ()


class H3StudioControlPanel(_PanelNode):
    DESCRIPTION = "Navigation, Run at mabilis na settings para sa H3 Studio workflow. Para lang sa UI."


class H3StudioShot(_PanelNode):
    DESCRIPTION = ("Prompt, laki, seed, haba, engine at Run ng susunod na clip, sa iisang panel. "
                   "Binabago nito ang mga node na nakatago sa Engine room. Para lang sa UI.")


class H3StudioUpscale(_PanelNode):
    DESCRIPTION = "Mga setting ng upscale (laki at refine) sa iisang panel. Para lang sa UI."


NODE_CLASS_MAPPINGS = {
    "H3StudioCast": H3StudioCast,
    "H3StudioNewRefPack": H3StudioNewRefPack,
    "H3StudioRefPacks": H3StudioRefPacks,
    "H3StudioControlPanel": H3StudioControlPanel,
    "H3StudioShot": H3StudioShot,
    "H3StudioUpscale": H3StudioUpscale,
}
NODE_DISPLAY_NAME_MAPPINGS = {
    "H3StudioCast": "🎬 H3 Studio · Cast (RefPacks)",
    "H3StudioNewRefPack": "➕ H3 Studio · Bagong RefPack",
    "H3StudioRefPacks": "🎬 H3 Studio · RefPacks (Cast + Bagong)",
    "H3StudioControlPanel": "🎛 H3 Studio · Control Panel",
    "H3StudioShot": "🎥 H3 Studio · Shot (OBVPM)",
    "H3StudioUpscale": "⬆ H3 Studio · Upscale",
}
