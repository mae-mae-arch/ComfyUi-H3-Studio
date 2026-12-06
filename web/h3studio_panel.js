// 🎛 H3 Studio · Control Panel — frontend-only node: jump to each STEP group,
// run, watch the run status, toggle wires, and edit a few settings that live
// on nodes tucked away in the Engine Room. Not sent to the server.
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { ensureCss, enableTips, tip, h, button, forwardWheel, proxyInput, setHtml, langPicker } from "./h3studio_common.js";
import { t } from "./h3studio_i18n.js";

const TYPE = "H3StudioControlPanel";

const STEPS = [
    ["STEP 0", "🟢 0 · RefPack", "STEP 0 · Gumawa ng RefPack\nMag-upload ng larawan o boses at i-save bilang RefPack. Isang beses lang bawat character, lugar, o bagay."],
    ["STEP 1", "🎬 1 · Cast", "STEP 1 · Cast\nPiliin kung sino/ano ang nasa eksena. I-ON ang mga kailangang slot. Bawat eksena."],
    ["STEP 2", "✍️ 2 · Prompt", "STEP 2 · Prompt, laki at seed\nI-paste ang prompt ng clip, piliin ang aspect ratio at megapixels. Bawat clip."],
    ["STEP 3", "🎞 3 · Timeline", "STEP 3 · Timeline\nDito pumili ng extend/prepend, mag-preview, at mag-export."],
    ["STEP 4", "⚙ 4 · Model", "STEP 4 · Model at bilis\nPumili ng engine preset (hal. lightx2v = mabilis) at LoRA. Isang beses lang."],
    ["STEP 5", "⬆ 5 · Upscale", "STEP 5 · Upscale\nPalakihin ang tapos na pelikula. Ang upscale ay ini-ON sa Timeline."],
    ["ENGINE ROOM", "🔒 Engine room", "Engine room\nDito nakatago ang mga node na hindi kailangang galawin (engine, Get/Set, optimization). Pareho pa rin ang koneksyon. Tingnan lang kung kailangang mag-debug."],
];

// settings proxied from nodes found by type; widget names from the real nodes
const QUICK = [
    { type: "SeedNode", widget: "seed", label: "Seed",
      tip: "Seed\nAng numerong nagpapasya ng 'random' na bahagi ng resulta. Parehong seed + parehong settings = parehong video." },
    { type: "SeedNode", widget: "control_after_generate", label: "Seed pagkatapos ng run",
      tip: "Seed pagkatapos ng run\nfixed = hindi nagbabago (para ulitin ang resulta).\nincrement/randomize = bagong seed bawat run (para sa ibang bersyon)." },
    { type: "H3Timeline", widget: "duration_seconds", label: "Haba ng susunod na clip (segundo)",
      tip: "Haba ng clip\nIlang segundo ang susunod na generation. 10 s = 243 frames. Mas mahaba = mas mabagal at mas mabigat sa VRAM." },
    { type: "H3VramHeadroom", widget: "enabled", label: "VRAM headroom",
      tip: "VRAM headroom\nON = nagtitira ng libreng VRAM habang nagsa-sample para hindi mag-out-of-memory. Iwanang ON sa laptop GPU." },
    { type: "H3VramHeadroom", widget: "headroom_gb", label: "VRAM na ititira (GB)",
      tip: "VRAM na ititira\nIlang GB ang laging libre. Taasan kung nag-e-error sa out of memory; ibaba kung gusto ng mas mabilis." },
];

const HELP_HTML = `
<b>Control Panel</b>
<ol>
<li><b>Pumunta sa STEP</b>: i-click ang button para tumalon sa group na iyon.</li>
<li><b>▶ RUN</b>: pareho ng asul na Run button sa itaas.</li>
<li><b>Mabilis na settings</b>: mga setting na galing sa mga nakatagong node. Puwedeng baguhin dito.</li>
<li><b>🔗 Wire</b>: itago o ipakita ang mga linya. Mas malinis kapag nakatago.</li>
</ol>
Ang node na ito ay para lang sa UI; hindi ito tumatakbo sa server.`;

function findGroup(prefix) {
    const groups = app.graph?._groups ?? app.graph?.groups ?? [];
    return groups.find((g) => String(g.title ?? "").toUpperCase().includes(prefix));
}

function focusGroup(prefix) {
    const g = findGroup(prefix);
    const canvas = app.canvas;
    if (!g || !canvas) return false;
    const [x, y, w, hgt] = g._bounding ?? g.bounding;
    const el = canvas.canvas;
    const scale = Math.max(0.1, Math.min(1.2, Math.min(el.width / (w + 80), el.height / (hgt + 80)) / (window.devicePixelRatio || 1)));
    canvas.ds.scale = scale;
    canvas.ds.offset[0] = -x + 40 / scale;
    canvas.ds.offset[1] = -y + 40 / scale;
    canvas.setDirty(true, true);
    return true;
}

function findNodeWidget(type, widget) {
    const node = app.graph?._nodes?.find((n) => n.type === type);
    const w = node?.widgets?.find((x) => x.name === widget);
    return w ? { node, w } : null;
}

function setLinksHidden(hidden) {
    const mode = hidden ? LiteGraph.HIDDEN_LINK : LiteGraph.SPLINE_LINK;
    const setting = app.extensionManager?.setting;
    if (setting?.set) setting.set("Comfy.LinkRenderMode", mode);
    else app.canvas.links_render_mode = mode;
    app.canvas.setDirty(true, true);
}
function linksHidden() {
    return app.canvas?.links_render_mode === LiteGraph.HIDDEN_LINK;
}

// ▶ RUN / ⏹ Stop / 🔗 Wire buttons plus a live run status line. Shared with the Shot panel.
export function buildRunBar(runTip) {
    const status = h("div", "h3s-status");
    const row = h("div", "h3s-head");
    const runBtn = button("▶ RUN", runTip, async () => {
        status.className = "h3s-status"; status.textContent = t("Ipinapadala sa queue...");
        await app.queuePrompt(0, 1);
    }, "primary");
    runBtn.style.fontSize = "14px";
    runBtn.style.padding = "6px 18px";
    const wireBtn = button("", "Wire\nItago o ipakita ang mga linya sa pagitan ng mga node. Mas madaling basahin ang workflow kapag nakatago. Walang epekto sa generation.", () => {
        setLinksHidden(!linksHidden()); paintWire();
    });
    const paintWire = () => { wireBtn.textContent = t(linksHidden() ? "🔗 Wire: nakatago" : "🔗 Wire: nakikita"); };
    const stopBtn = button("⏹ Stop", "Stop\nItigil ang kasalukuyang tumatakbong generation.", () => api.interrupt());
    row.append(runBtn, stopBtn, wireBtn);

    const set = (cls, text) => { status.className = "h3s-status" + (cls ? " " + cls : ""); status.textContent = text; };
    const events = {
        execution_start: () => set("", t("⏳ Tumatakbo...")),
        executing: (e) => {
            const id = e.detail?.node ?? e.detail;
            if (id == null) return;
            const n = app.graph?.getNodeById?.(String(id).split(":")[0]);
            set("", t("⏳ Tumatakbo: {name}", { name: n?.title || n?.type || id }));
        },
        progress: (e) => {
            const { value, max } = e.detail ?? {};
            if (max) set("", `⏳ ${status.textContent.replace(/^⏳ /, "").split(" · ")[0]} · ${value}/${max}`);
        },
        execution_success: () => set("ok", t("✅ Tapos ang huling run ({time})", { time: new Date().toLocaleTimeString() })),
        execution_error: (e) => set("err", "❌ " + (e.detail?.exception_message || t("May error")).split("\n")[0]),
        execution_interrupted: () => set("err", t("⏹ Itinigil")),
    };
    for (const [k, f] of Object.entries(events)) api.addEventListener(k, f);
    paintWire();
    return {
        row, status, set, paintWire,
        dispose: () => { for (const [k, f] of Object.entries(events)) api.removeEventListener(k, f); },
    };
}

function setupPanel(node) {
    ensureCss();
    const root = h("div", "h3s");
    const head = h("div", "h3s-head");
    const help = h("div", "h3s-help");
    setHtml(help, HELP_HTML);
    head.append(h("div", "h3s-title", "🎛 H3 Studio · Control Panel"),
        langPicker(), button("❓ Tulong", "Paano gamitin\nIpakita o itago ang maikling gabay.", () => help.classList.toggle("show")));

    const bar = buildRunBar("Run\nPatakbuhin ang buong workflow (pareho ng asul na Run button sa itaas).\nSiguraduhing tapos na ang STEP 1–3 para sa clip na ito.");

    // ---- navigation
    const nav = h("div", "h3s-tabs");
    for (const [prefix, label, tipText] of STEPS) {
        const tab = h("div", "h3s-tab", label);
        tip(tab, tipText);
        tab.onclick = () => { if (!focusGroup(prefix)) bar.set("err", t("Walang group na may \"{prefix}\" sa pangalan.", { prefix })); };
        nav.appendChild(tab);
    }

    // ---- quick settings
    const quickLabel = tip(h("div", "h3s-section", "Mabilis na settings"),
        "Mabilis na settings\nMga setting na galing sa mga node na nakatago sa Engine room o sa malaking Timeline. Ang binago dito ay binabago rin doon.");
    const quick = h("div", "h3s-form");
    const refreshers = [];
    for (const q of QUICK) {
        const [input, refresh] = proxyInput(() => findNodeWidget(q.type, q.widget), q.tip);
        refreshers.push(refresh);
        quick.append(tip(h("div", null, q.label), q.tip), input);
    }

    root.append(head, help, tip(h("div", "h3s-section", "Pumunta sa"), "Pumunta sa\nI-click para tumalon sa STEP na iyon sa canvas."),
        nav, bar.row, bar.status, quickLabel, quick);
    enableTips(root);
    forwardWheel(root);

    const dom = node.addDOMWidget("h3s_panel", "div", root, { hideOnZoom: false, serialize: false });
    dom.serialize = false;
    dom.computeLayoutSize = () => ({ minHeight: 420, minWidth: 520 });

    const timer = setInterval(() => { refreshers.forEach((r) => r()); bar.paintWire(); }, 1000);
    node.onRemoved = () => { clearInterval(timer); bar.dispose(); };
}

app.registerExtension({
    name: "h3studio.panel",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== TYPE) return;
        const created = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = created?.apply(this, arguments);
            this.isVirtualNode = true;
            if (!this.size || this.size[0] < 560) this.setSize([760, 520]);
            setupPanel(this);
            return r;
        };
    },
});
