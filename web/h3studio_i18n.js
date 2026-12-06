// H3 Studio languages. The Taglish text written in the code is the key;
// lang/<code>.json maps it to the translation. Unknown text stays as written.
import { app } from "../../scripts/app.js";

export const LANGS = { taglish: "Taglish", en: "English", ko: "한국어", zh: "中文", ja: "日本語" };
const STORE = "h3s.lang";
const NOTE_TYPES = new Set(["MarkdownNote", "Note"]);

let lang = LANGS[localStorage.getItem(STORE)] ? localStorage.getItem(STORE) : "taglish";
let dict = {};
const listeners = new Set();

async function load(code) {
    if (code === "taglish") return {};
    const r = await fetch(new URL(`./lang/${code}.json`, import.meta.url));
    return r.ok ? r.json() : {};
}
export const ready = load(lang).then((d) => { dict = d; });

export function getLang() { return lang; }

// t("Slot {n}", {n: 3}) — the placeholders are filled after translating
export function t(src, vars) {
    let s = dict[src] ?? src;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
}

export function onLang(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

// Workflow notes: find the Taglish original of the current text (it may be
// in any language already), then show it in the chosen one.
function noteSource(text, reverse) {
    if (text in reverse) return reverse[text];
    return text;
}
function translateNotes(reverse) {
    for (const node of app.graph?._nodes ?? []) {
        if (!NOTE_TYPES.has(node.type)) continue;
        const w = node.widgets?.[0];
        if (typeof w?.value !== "string") continue;
        const src = noteSource(w.value, reverse);
        if (src !== w.value || src in dict) {
            const out = t(src);
            if (out !== w.value) { w.value = out; node.setDirtyCanvas?.(true, true); }
        }
    }
}

function retranslateDom() {
    for (const el of document.querySelectorAll("[data-i18n]")) {
        // only text this module wrote; code may have replaced it since
        if (el.textContent === el._i18nOut) el.textContent = el._i18nOut = t(el.dataset.i18n);
    }
    for (const el of document.querySelectorAll("[data-i18n-html]")) el.innerHTML = t(el.dataset.i18nHtml);
}

export async function setLang(code) {
    const reverse = Object.fromEntries(Object.entries(dict).map(([k, v]) => [v, k]));
    localStorage.setItem(STORE, code);
    lang = code;
    dict = await load(code);
    retranslateDom();
    translateNotes(reverse);
    listeners.forEach((fn) => fn());
    window.dispatchEvent(new CustomEvent("h3studio:lang"));
}

app.registerExtension({
    name: "h3studio.i18n",
    async setup() {
        await ready;
        if (lang !== "taglish") retranslateDom();
    },
    loadedGraphNode(node) {
        if (lang === "taglish" || !NOTE_TYPES.has(node.type)) return;
        const w = node.widgets?.[0];
        if (typeof w?.value === "string" && w.value in dict) w.value = dict[w.value];
    },
    // node descriptions and widget tooltips that come from the Python side
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (!String(nodeData.name).startsWith("H3Studio")) return;
        await ready;
        if (lang === "taglish") return;
        if (nodeData.description) nodeData.description = t(nodeData.description);
        for (const sec of ["required", "optional"]) {
            for (const spec of Object.values(nodeData.input?.[sec] ?? {})) {
                if (spec?.[1]?.tooltip) spec[1].tooltip = t(spec[1].tooltip);
            }
        }
        if (nodeData.output_tooltips) nodeData.output_tooltips = nodeData.output_tooltips.map((x) => t(x));
    },
});
