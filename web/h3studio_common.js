// Shared helpers for H3 Studio panels: styles, hover help tooltips,
// hidden data widgets and canvas gesture forwarding.
import { app } from "../../scripts/app.js";
import { LANGS, getLang, setLang, t } from "./h3studio_i18n.js";

export const STUDIO_EVENT = "h3studio:library-changed";

// ---------------------------------------------------------------- styles
const CSS = `
.h3s{font:12px/1.35 system-ui,Segoe UI,sans-serif;color:#ddd;background:#1b1d22;border:1px solid #2e323a;
  border-radius:8px;padding:8px;box-sizing:border-box;display:flex;flex-direction:column;gap:8px;
  width:100%;height:100%;overflow:hidden}
.h3s *{box-sizing:border-box}
.h3s-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.h3s-title{font-weight:700;font-size:13px;margin-right:auto;color:#fff}
.h3s-btn{background:#2a2f38;border:1px solid #3a404b;color:#ddd;border-radius:6px;padding:3px 8px;cursor:pointer;
  font-size:12px;white-space:nowrap}
.h3s-btn:hover{background:#353c48;border-color:#5a8dee}
.h3s-btn.primary{background:#2d5bd0;border-color:#3d6be0;color:#fff;font-weight:600}
.h3s-btn.primary:hover{background:#3a6af0}
.h3s-btn.danger:hover{background:#5a2a2a;border-color:#c55}
.h3s-help{background:#22262e;border:1px solid #3a404b;border-left:3px solid #5a8dee;border-radius:6px;padding:8px 10px;
  color:#cfd6e4;display:none}
.h3s-help.show{display:block}
.h3s-help b{color:#fff}.h3s-help ol{margin:4px 0 4px 18px;padding:0}.h3s-help li{margin:2px 0}
.h3s-section{font-weight:600;color:#9fb3d9;font-size:11px;text-transform:uppercase;letter-spacing:.5px}
.h3s-slots{display:flex;flex-direction:column;gap:4px;overflow:auto;min-height:60px}
.h3s-slot{display:grid;grid-template-columns:22px 48px 1fr 92px 96px 34px 58px;align-items:center;gap:6px;
  background:#23272f;border:1px solid #30353f;border-radius:6px;padding:4px 6px;cursor:pointer}
.h3s-slot.active{border-color:#5a8dee;box-shadow:0 0 0 1px #5a8dee inset}
.h3s-slot.off{opacity:.55}
.h3s-num{font-weight:700;color:#8aa;text-align:center}
.h3s-sthumb{width:48px;height:48px;border-radius:4px;background:#111 center/cover no-repeat;display:flex;
  align-items:center;justify-content:center;font-size:20px;color:#666;border:1px dashed #3a404b}
.h3s-sthumb.has{border-style:solid;border-color:#3a404b}
.h3s-sname{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.h3s-sname small{display:block;color:#8a93a3;font-size:11px}
.h3s select,.h3s input[type=text]{background:#15171b;color:#ddd;border:1px solid #3a404b;border-radius:4px;
  padding:3px 4px;font-size:12px;width:100%;min-width:0}
.h3s-toggle{position:relative;width:34px;height:18px;border-radius:9px;background:#444;cursor:pointer;transition:.15s}
.h3s-toggle::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#ddd;transition:.15s}
.h3s-toggle.on{background:#2fa36b}.h3s-toggle.on::after{left:18px}
.h3s-mini{display:flex;gap:2px}
.h3s-mini .h3s-btn{padding:1px 5px}
.h3s-tabs{display:flex;gap:4px;flex-wrap:wrap}
.h3s-tab{padding:3px 8px;border-radius:12px;background:#262a32;border:1px solid #343a45;cursor:pointer;font-size:11.5px}
.h3s-tab.on{background:#2d5bd0;border-color:#3d6be0;color:#fff}
.h3s-tab span{opacity:.7;margin-left:3px}
.h3s-libbar{display:flex;gap:6px;align-items:center}
.h3s-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px;overflow:auto;
  flex:1;min-height:120px;align-content:start;padding:2px}
.h3s-card{background:#23272f;border:1px solid #30353f;border-radius:6px;overflow:hidden;cursor:pointer;position:relative}
.h3s-card:hover{border-color:#5a8dee}
.h3s-card .img{aspect-ratio:1;background:#111 center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-size:30px;color:#555}
.h3s-card .lbl{padding:3px 5px;font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.h3s-card .badge{position:absolute;top:3px;left:3px;background:#000a;border-radius:3px;padding:0 4px;font-size:10px}
.h3s-card .used{position:absolute;top:3px;right:3px;background:#2fa36b;color:#fff;border-radius:3px;padding:0 4px;font-size:10px}
.h3s-card .more{position:absolute;bottom:22px;right:3px;background:#000b;border-radius:3px;padding:0 5px;display:none}
.h3s-card:hover .more{display:block}
.h3s-empty{color:#8a93a3;padding:10px;text-align:center;grid-column:1/-1}
.h3s-info{background:#15171b;border:1px solid #2e323a;border-radius:6px;padding:6px 8px;white-space:pre-wrap;
  font-family:Consolas,monospace;font-size:11px;color:#b9c4d6;max-height:90px;overflow:auto}
.h3s-chips{display:flex;gap:4px;flex-wrap:wrap}
.h3s-photos{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.h3s-drop{aspect-ratio:3/4;border:2px dashed #3a404b;border-radius:6px;background:#15171b center/cover no-repeat;
  display:flex;align-items:center;justify-content:center;flex-direction:column;color:#7d8595;cursor:pointer;
  font-size:11px;text-align:center;position:relative;padding:4px}
.h3s-drop:hover,.h3s-drop.over{border-color:#5a8dee;color:#cfd6e4}
.h3s-drop.has{border-style:solid}
.h3s-drop .x{position:absolute;top:2px;right:2px;background:#000b;border-radius:3px;padding:0 5px;display:none}
.h3s-drop.has:hover .x{display:block}
.h3s-drop .cap{position:absolute;bottom:2px;left:2px;background:#000b;color:#fff;border-radius:3px;padding:0 4px;font-size:10px}
.h3s-audio{border:2px dashed #3a404b;border-radius:6px;padding:10px;text-align:center;color:#7d8595;cursor:pointer}
.h3s-audio.has{border-style:solid;color:#cfd6e4}
.h3s-audio audio{width:100%;margin-top:6px}
.h3s-form{display:grid;grid-template-columns:1fr 170px;gap:5px 8px;align-items:center}
.h3s-form textarea{grid-column:1/-1;background:#15171b;color:#ddd;border:1px solid #3a404b;border-radius:4px;
  padding:5px;font:12px/1.4 Consolas,monospace;resize:vertical;min-height:150px;width:100%}
.h3s-status{font-size:11.5px;color:#9fb3d9;min-height:16px}
.h3s-status.err{color:#ff8a8a}.h3s-status.ok{color:#6fe0a4}
#h3s-tip{position:fixed;z-index:100000;max-width:340px;background:#0f1115;color:#e8ecf3;border:1px solid #5a8dee;
  border-radius:6px;padding:7px 9px;font:12px/1.4 system-ui,Segoe UI,sans-serif;pointer-events:none;
  box-shadow:0 6px 20px #000a;display:none;white-space:pre-line}
#h3s-tip b{color:#9fc1ff}
#h3s-menu{position:fixed;z-index:100001;background:#1b1d22;border:1px solid #3a404b;border-radius:6px;padding:4px;
  box-shadow:0 6px 20px #000a;font:12px system-ui,Segoe UI,sans-serif;color:#ddd}
#h3s-menu div{padding:4px 10px;border-radius:4px;cursor:pointer}
#h3s-menu div:hover{background:#2d5bd0}
#h3s-menu .t{color:#8a93a3;cursor:default;font-size:11px}#h3s-menu .t:hover{background:none}
`;
let cssDone = false;
export function ensureCss() {
    if (cssDone) return;
    cssDone = true;
    const s = document.createElement("style");
    s.textContent = CSS;
    document.head.appendChild(s);
}

// ---------------------------------------------------------------- tooltips
// Any element with data-tip="..." shows a help bubble on hover.
// First line (before "\n") is rendered bold as the title.
let tipEl = null, tipTimer = null;
function tipNode() {
    if (!tipEl) {
        tipEl = document.createElement("div");
        tipEl.id = "h3s-tip";
        document.body.appendChild(tipEl);
    }
    return tipEl;
}
function showTip(target, x, y) {
    if (!target.dataset.tip) return;
    const text = t(target.dataset.tip);
    const el = tipNode();
    const [first, ...rest] = text.split("\n");
    el.innerHTML = "";
    const b = document.createElement("b");
    b.textContent = first;
    el.appendChild(b);
    if (rest.length) el.appendChild(document.createTextNode("\n" + rest.join("\n")));
    el.style.display = "block";
    const r = el.getBoundingClientRect();
    let left = x + 14, top = y + 16;
    if (left + r.width > innerWidth - 8) left = innerWidth - r.width - 8;
    if (top + r.height > innerHeight - 8) top = y - r.height - 10;
    el.style.left = left + "px";
    el.style.top = top + "px";
}
export function hideTip() {
    clearTimeout(tipTimer);
    if (tipEl) tipEl.style.display = "none";
}
export function enableTips(root) {
    root.addEventListener("mouseover", (e) => {
        const t = e.target.closest("[data-tip]");
        hideTip();
        if (!t || !root.contains(t)) return;
        const { clientX, clientY } = e;
        tipTimer = setTimeout(() => showTip(t, clientX, clientY), 350);
    });
    root.addEventListener("mouseleave", hideTip);
    root.addEventListener("mousedown", hideTip);
}
export function tip(el, text) {
    el.dataset.tip = text;
    return el;
}

// ---------------------------------------------------------------- popup menu
export function popupMenu(x, y, title, items) {
    document.getElementById("h3s-menu")?.remove();
    const m = document.createElement("div");
    m.id = "h3s-menu";
    if (title) {
        const t = document.createElement("div");
        t.className = "t";
        t.textContent = title;
        m.appendChild(t);
    }
    for (const it of items) {
        const d = document.createElement("div");
        d.textContent = it.label;
        d.onclick = () => { m.remove(); it.action(); };
        m.appendChild(d);
    }
    m.style.left = x + "px";
    m.style.top = y + "px";
    document.body.appendChild(m);
    const close = (e) => {
        if (!m.contains(e.target)) { m.remove(); document.removeEventListener("mousedown", close, true); }
    };
    setTimeout(() => document.addEventListener("mousedown", close, true), 0);
}

// ---------------------------------------------------------------- dom utils
export function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) {
        el.dataset.i18n = text;
        el.textContent = el._i18nOut = t(String(text));
    }
    return el;
}
// help boxes: HTML that follows the language picker
export function setHtml(el, html) {
    el.dataset.i18nHtml = html;
    el.innerHTML = t(html);
    return el;
}
// 🌐 language picker shown in each panel header
export function langPicker() {
    const sel = h("select");
    sel.style.width = "auto";
    for (const [code, label] of Object.entries(LANGS)) {
        const o = document.createElement("option");
        o.value = code; o.textContent = "🌐 " + label;
        sel.appendChild(o);
    }
    sel.value = getLang();
    sel.onchange = () => setLang(sel.value);
    sel.onmousedown = (e) => e.stopPropagation();
    window.addEventListener("h3studio:lang", () => { sel.value = getLang(); });
    return tip(sel, "Wika / Language\nWika ng mga tooltip, tulong at notes ng H3 Studio.");
}
export function button(label, tipText, onClick, cls = "") {
    const b = h("button", "h3s-btn " + cls, label);
    if (tipText) tip(b, tipText);
    b.onclick = (e) => { e.stopPropagation(); onClick(e); };
    return b;
}

// ---------------------------------------------------------------- widgets
export function findWidget(node, name) {
    return node.widgets?.find((w) => w.name === name);
}
// Hide a data widget (its value is still saved with the workflow) and drop
// the stray input socket the frontend attaches to every widget.
export function hideDataWidget(node, name) {
    const w = findWidget(node, name);
    if (!w) return null;
    w.hidden = true;
    (w.options ??= {}).hidden = true;
    w.computeSize = () => [0, -4];
    const at = (node.inputs ?? []).findIndex((s) => s.widget && s.widget.name === name);
    if (at >= 0 && node.inputs[at].link == null) node.removeInput(at);
    return w;
}
export function setWidget(node, name, value) {
    const w = findWidget(node, name);
    if (!w) return;
    w.value = value;
    w.callback?.(value);
    node.setDirtyCanvas?.(true, true);
}

// An input that edits a widget on another node. `found()` returns {node, w} or
// null. Returns [element, refresh]; refresh pulls the widget's value, and
// rebuilds the element in place when the widget appears or is replaced
// (target nodes may load after the panel, ValuePresets builds widgets late).
export function proxyInput(found, tipText, { multiline = false } = {}) {
    const write = (v) => {
        const f = found();
        if (!f) return;
        f.w.value = v;
        f.w.callback?.(v, app.canvas, f.node);
        f.node.setDirtyCanvas?.(true, true);
    };
    let built, kind, input;
    const make = () => {
        const sample = found();
        built = sample?.w ?? null;
        kind = !sample ? "missing" : sample.w.type === "toggle" || typeof sample.w.value === "boolean" ? "bool"
            : sample.w.type === "combo" ? "combo" : typeof sample.w.value === "number" ? "number" : "text";
        let el;
        if (kind === "bool") {
            el = h("div", "h3s-toggle");
            el.onclick = () => { write(!found()?.w.value); refresh(); };
        } else if (kind === "combo") {
            el = h("select");
            const values = sample.w.options?.values;
            for (const o of (typeof values === "function" ? values() : values) ?? []) {
                const op = h("option", null, o); op.value = o; el.appendChild(op);
            }
            el.onchange = () => write(el.value);
        } else if (kind === "number") {
            el = h("input"); el.type = "text";
            el.onchange = () => { const v = Number(el.value); if (!Number.isNaN(v)) write(v); refresh(); };
        } else if (kind === "text") {
            el = multiline ? h("textarea") : h("input");
            if (!multiline) el.type = "text";
            el.oninput = () => write(el.value);
        } else {
            el = h("div", null, "— walang node —");
            el.style.color = "#777";
        }
        tip(el, tipText);
        input?.replaceWith(el);
        input = el;
    };
    const refresh = () => {
        const f = found();
        if ((f?.w ?? null) !== built) make();
        if (!f || document.activeElement === input) return;
        if (kind === "bool") input.classList.toggle("on", !!f.w.value);
        else if (kind === "combo" && ![...input.options].some((o) => o.value === f.w.value)) make();
        if (kind !== "bool" && kind !== "missing") input.value = f.w.value;
    };
    make();
    refresh();
    return [input, refresh];
}

// Let mouse-wheel over the panel zoom the graph unless an inner list scrolls.
export function forwardWheel(el) {
    el.addEventListener("wheel", (e) => {
        let t = e.target;
        while (t && t !== el.parentElement) {
            const cs = getComputedStyle(t);
            if ((cs.overflowY === "auto" || cs.overflowY === "scroll") && t.scrollHeight > t.clientHeight + 1) {
                const atTop = t.scrollTop <= 0, atEnd = t.scrollTop >= t.scrollHeight - t.clientHeight - 1;
                if ((e.deltaY < 0 && !atTop) || (e.deltaY > 0 && !atEnd)) return;
            }
            t = t.parentElement;
        }
        const canvas = app.canvas?.canvas;
        if (!canvas) return;
        e.preventDefault();
        canvas.dispatchEvent(new WheelEvent("wheel", e));
    }, { passive: false });
}

export async function fetchLibrary() {
    const r = await fetch("/h3studio/refpacks");
    if (!r.ok) throw new Error(t("Hindi ma-load ang library ({status})", { status: r.status }));
    return r.json();
}
export function thumbUrl(file, mtime) {
    return `/h3studio/refpacks/thumb?file=${encodeURIComponent(file)}&v=${mtime || 0}`;
}
export function packIcon(p) {
    if (!p) return "＋";
    if (p.kinds?.includes("audio") && !p.kinds.includes("image")) return "🎤";
    if (p.kinds?.includes("video")) return "🎞️";
    return "🖼️";
}
