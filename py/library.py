"""RefPack library: organised folders, listing, thumbnails and HTTP routes.

Packs live where BExplains already keeps them (models/refpacks), sorted into
sub-folders per category. Old packs in the root folder still work and are
shown under "Iba pa" (other); the original Load RefPack node also sees the
sub-folders, so nothing breaks.
"""
import io
import json
import os
import shutil
from pathlib import Path

import folder_paths

REFPACK_ROOT = Path(folder_paths.models_dir) / "refpacks"
REFERENCES_SUFFIX = ".references.safetensors"
META_KEY = "bexplains_refpack"

# category -> folder, default role, media kind
CATEGORIES = {
    "character": {"folder": "characters", "role": "character", "kind": "image", "label": "Characters"},
    "item":      {"folder": "items",      "role": "item",      "kind": "image", "label": "Items"},
    "outfit":    {"folder": "outfits",    "role": "outfit",    "kind": "image", "label": "Outfits"},
    "location":  {"folder": "locations",  "role": "location",  "kind": "image", "label": "Locations"},
    "style":     {"folder": "styles",     "role": "style",     "kind": "image", "label": "Styles"},
    "voice":     {"folder": "voices",     "role": "audio",     "kind": "audio", "label": "Voices"},
    "motion":    {"folder": "motions",    "role": "motion",    "kind": "video", "label": "Motions"},
}
FOLDER_TO_CATEGORY = {v["folder"]: k for k, v in CATEGORIES.items()}

for _c in CATEGORIES.values():
    (REFPACK_ROOT / _c["folder"]).mkdir(parents=True, exist_ok=True)


def category_folder(category):
    return CATEGORIES[category]["folder"]


def pack_path(rel):
    if not rel or Path(rel).is_absolute():
        raise ValueError("Relative na file name sa loob ng models/refpacks ang kailangan.")
    p = (REFPACK_ROOT / rel).resolve()
    if not p.is_relative_to(REFPACK_ROOT.resolve()):
        raise ValueError("Ang path ay dapat nasa loob ng models/refpacks.")
    return p


def _read_manifest(path):
    from safetensors import safe_open
    with safe_open(str(path), framework="pt", device="cpu") as f:
        raw = (f.metadata() or {}).get(META_KEY)
        return json.loads(raw) if raw else None


def find_file(files, name):
    """The entry of a model list with this file name, also when it sits in a subfolder."""
    if name in files:
        return name
    return next((f for f in files if f.replace("\\", "/").rsplit("/", 1)[-1] == name), name)


def list_packs():
    out = []
    root = REFPACK_ROOT
    for p in sorted(root.rglob("*.safetensors")):
        rel = p.relative_to(root).as_posix()
        if rel.endswith(REFERENCES_SUFFIX) or rel.startswith("references/") or "/." in "/" + rel:
            continue
        top = rel.split("/")[0] if "/" in rel else ""
        category = FOLDER_TO_CATEGORY.get(top, "other")
        kinds, count, name = [], 0, p.stem
        try:
            m = _read_manifest(p)
            if m:
                entries = m.get("entries", [])
                kinds = sorted({e.get("kind") for e in entries})
                count = len(entries)
                name = m.get("name") or name
        except Exception:
            kinds = ["?"]
        st = p.stat()
        out.append({"file": rel, "name": p.stem, "pack_name": name, "category": category,
                    "kinds": kinds, "count": count, "size": st.st_size, "mtime": st.st_mtime_ns})
    return out


_thumb_cache = {}


def thumbnail_png(rel, index=0, size=192):
    p = pack_path(rel)
    st = p.stat()
    key = (rel, index, size, st.st_mtime_ns)
    if key in _thumb_cache:
        return _thumb_cache[key]
    from safetensors import safe_open
    from PIL import Image
    with safe_open(str(p), framework="pt", device="cpu") as f:
        m = json.loads((f.metadata() or {}).get(META_KEY) or "{}")
        entries = [e for e in m.get("entries", []) if "vision_key" in e]
        if not entries:
            return None
        e = entries[min(index, len(entries) - 1)]
        v = f.get_tensor(e["vision_key"])[0].float().clamp(0, 1)
    img = Image.fromarray((v.numpy() * 255).round().astype("uint8"))
    img.thumbnail((size, size))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    data = buf.getvalue()
    if len(_thumb_cache) > 512:
        _thumb_cache.clear()
    _thumb_cache[key] = data
    return data


def move_pack(rel, category):
    src = pack_path(rel)
    if not src.exists():
        raise ValueError("Wala na ang file.")
    folder = REFPACK_ROOT if category == "other" else REFPACK_ROOT / category_folder(category)
    dst = (folder / src.name).resolve()
    if dst == src:
        return rel
    if dst.exists():
        raise ValueError(f"May {dst.name} na sa folder na iyon.")
    shutil.move(str(src), str(dst))
    return dst.relative_to(REFPACK_ROOT.resolve()).as_posix()


def register_routes():
    try:
        from server import PromptServer
        from aiohttp import web
        routes = PromptServer.instance.routes
    except Exception:
        return

    @routes.get("/h3studio/refpacks")
    async def _list(request):
        cats = {k: {"label": v["label"], "role": v["role"], "kind": v["kind"]} for k, v in CATEGORIES.items()}
        cats["other"] = {"label": "Iba pa", "role": "character", "kind": "image"}
        return web.json_response({"packs": list_packs(), "categories": cats,
                                  "root": str(REFPACK_ROOT)})

    @routes.get("/h3studio/refpacks/thumb")
    async def _thumb(request):
        try:
            data = thumbnail_png(request.query.get("file", ""), int(request.query.get("i", 0)))
        except Exception as e:
            return web.Response(status=404, text=str(e))
        if data is None:
            return web.Response(status=404, text="no image")
        return web.Response(body=data, content_type="image/png",
                            headers={"Cache-Control": "max-age=3600"})

    @routes.post("/h3studio/refpacks/move")
    async def _move(request):
        body = await request.json()
        try:
            new = move_pack(body.get("file", ""), body.get("category", "other"))
        except Exception as e:
            return web.json_response({"error": str(e)}, status=400)
        return web.json_response({"file": new})

    @routes.post("/h3studio/refpacks/open_folder")
    async def _open(request):
        body = await request.json() if request.can_read_body else {}
        cat = body.get("category")
        folder = REFPACK_ROOT / category_folder(cat) if cat in CATEGORIES else REFPACK_ROOT
        try:
            os.startfile(str(folder))  # Windows only; harmless elsewhere
        except Exception as e:
            return web.json_response({"error": str(e), "path": str(folder)}, status=400)
        return web.json_response({"path": str(folder)})
