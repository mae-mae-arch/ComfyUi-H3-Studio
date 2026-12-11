"""ComfyUI-H3-Studio: organised, UI-friendly nodes for MiniMax H3 RefPacks and the OBVPM Timeline.

Requires BExplains_RefPacks + BExplains_H3_RefPacks (the RefPack engine) and
comfyui-obvpm-timeline (pins, save, joint render) for the engine nodes.
"""
from .py import engine_nodes, studio_nodes
from .py.library import register_routes

register_routes()

NODE_CLASS_MAPPINGS = {**studio_nodes.NODE_CLASS_MAPPINGS, **engine_nodes.NODE_CLASS_MAPPINGS}
NODE_DISPLAY_NAME_MAPPINGS = {**studio_nodes.NODE_DISPLAY_NAME_MAPPINGS, **engine_nodes.NODE_DISPLAY_NAME_MAPPINGS}

WEB_DIRECTORY = "./web"
__version__ = "0.6.0"
__all__ = ["NODE_CLASS_MAPPINGS", "NODE_DISPLAY_NAME_MAPPINGS", "WEB_DIRECTORY"]
