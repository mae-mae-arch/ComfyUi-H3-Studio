// 🎥 H3 Studio · Shot and ⬆ H3 Studio · Upscale — UI-only panels that edit the
// settings of nodes kept in the Engine room. The node ids they edit are stored
// in properties.h3s_targets (set by the workflow), so nothing is found by guess.
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import { ensureCss, enableTips, tip, h, button, forwardWheel, proxyInput, setHtml, langPicker } from "./h3studio_common.js";
import { t } from "./h3studio_i18n.js";
import { buildRunBar } from "./h3studio_panel.js";

const SHOT_FIELDS = [
    ["prompt", "value|prompt", "Prompt",
     "Prompt ng clip\nIsulat kung ano ang mangyayari. Gamitin ang alias mula sa Cast, hal. <Mara>, o <Picture 1>.\nPuwede rin ang buong structured prompt (subject_definitions:, [Shot 1] ...)."],
    ["prompt", "aspect_ratio_1|aspect_ratio", "Aspect ratio",
     "Aspect ratio\nHugis ng video. 16:9 = pahiga (YouTube), 9:16 = patayo (Reels/TikTok), 1:1 = parisukat."],
    ["prompt", "value_2|megapixels", "Megapixels",
     "Megapixels\nLaki ng video bago mag-upscale. Mas mataas = mas detalyado pero mas mabagal at mas mabigat sa VRAM."],
    ["folder|prompt", "value_3|project_folder", "Project folder",
     "Project folder\nPangalan ng folder sa ComfyUI/output kung saan naka-save ang mga clip ng proyektong ito (hal. hotel_ep1).\nIisang folder para sa lahat ng clip ng iisang pelikula."],
    ["seed", "seed", "Seed",
     "Seed\nAng numerong nagpapasya ng 'random' na bahagi ng resulta. Parehong seed + parehong settings = parehong video."],
    ["seed", "control_after_generate", "Seed pagkatapos ng run",
     "Seed pagkatapos ng run\nfixed = hindi nagbabago (para ulitin ang resulta).\nincrement/randomize = bagong seed bawat run."],
    ["timeline", "duration_seconds", "Haba ng clip (segundo)",
     "Haba ng clip\nIlang segundo ang susunod na generation. 10 s = 243 frames. Mas mahaba = mas mabagal at mas mabigat sa VRAM."],
    ["engine", "preset", "Engine preset",
     "Engine preset\nlightx2v = mabilis (kaunting steps, may LoRA). Ang ibang preset ay mas mabagal pero minsan mas pino.\nIsang beses lang itong piliin."],
    ["vram", "enabled|vram_headroom", "VRAM headroom",
     "VRAM headroom\nON = nagtitira ng libreng VRAM habang nagsa-sample para hindi mag-out-of-memory. Iwanang ON sa laptop GPU."],
];

const UPSCALE_FIELDS = [
    ["options", "upscale_to_megapixels", "Laki pagkatapos (megapixels)",
     "Laki pagkatapos ng upscale\n2 = mga 1920×1080. 4 = halos doble ang lapad at taas ng 1 MP na video.\nPalaki lang: hindi puwedeng mas maliit sa kasalukuyang video."],
    ["options", "refine_amount", "Refine",
     "Refine\nGaano kalaki ang babaguhin ng model habang nag-u-upscale. Mababa = kapareho ng orihinal; mataas = mas maraming bagong detalye pero puwedeng mag-iba ang mukha."],
    ["engine", "preset", "Upscale engine preset",
     "Upscale engine preset\nAng engine na gagamitin sa upscale. Iwanan sa default kung hindi sigurado."],
];

const SHOT_HELP = `
<b>Bawat clip</b>
<ol>
<li>Sa <b>🎬 RefPacks</b> node: naka-ON ang mga kailangang slot.</li>
<li>Dito: isulat ang <b>Prompt</b>, piliin ang laki at haba.</li>
<li>Sa <b>🎞 Timeline</b>: piliin kung bagong clip, <b>extend</b> o <b>prepend</b>. Upscale = OFF.</li>
<li>I-click ang <b>▶ RUN</b>.</li>
<li>Sa <b>Result Preview</b>: i-click ang <b>+ add to timeline</b> kung gusto mo ang resulta.</li>
</ol>
Ang mga setting dito ay galing sa mga node sa <b>🔒 Engine room</b>; pareho silang nagbabago.
<br><br><b>Paano isulat ang prompt</b>
<ul>
<li><b>Alias</b> ang gamitin, hal. <i>&lt;mara&gt;</i>. Galing ito sa Cast at dapat naka-ON ang slot.</li>
<li><b>Maikli:</b> <i>&lt;mara&gt; opens &lt;relo&gt; in &lt;lobby&gt;.</i></li>
<li><b>Structured</b> (may dialogue o maraming shot): <i>subject_definitions:</i>, <i>summary:</i>, <i>[Shot 1]</i>... Alias din ang gamitin; ang H3 Studio ang maglalagay ng &lt;Subject 1&gt; at &lt;Picture 1&gt;.</li>
</ul>
<a href="https://github.com/mae-mae-arch/ComfyUi-H3-Studio/blob/main/docs/PROMPTS.md" target="_blank" rel="noopener">📖 Buong gabay at template ng prompt</a>`;

const UPSCALE_HELP = `
<b>Paano mag-upscale</b>
<ol>
<li>Tapusin muna ang pelikula sa Timeline.</li>
<li>Itakda ang laki at refine dito.</li>
<li>Sa <b>🎞 Timeline</b>, i-ON ang <b>upscale</b>.</li>
<li>I-click ang <b>▶ RUN</b> sa Shot panel. Lalabas dito ang resulta.</li>
<li>Pagkatapos, i-OFF ulit ang upscale sa Timeline para sa susunod na generation.</li>
</ol>`;

// `key` and `name` may list alternatives ("folder|prompt"): the v4 workflow
// targets the original nodes, v5 the H3 Studio engine nodes.
function targetWidget(node, key, name) {
    const targets = node.properties?.h3s_targets ?? {};
    const id = key.split("|").map((k) => targets[k]).find((v) => v != null);
    const target = id == null ? null : app.graph?.getNodeById?.(id);
    const names = name.split("|");
    // ValuePresets marks a field with an error as "name  ⚠"
    const w = target?.widgets?.find((x) => names.some((n) => x.name === n || x.name?.startsWith(n + " ")));
    return w ? { node: target, w } : null;
}

function buildForm(node, fields, refreshers) {
    const form = h("div", "h3s-form");
    for (const [key, name, label, tipText] of fields) {
        const multiline = label === "Prompt";
        const [input, refresh] = proxyInput(() => targetWidget(node, key, name), tipText, { multiline });
        refreshers.push(refresh);
        if (multiline) form.append(input);
        else form.append(tip(h("div", null, label), tipText), input);
    }
    return form;
}

function mountPanel(node, root, name, minSize, refreshers, onRemoved) {
    enableTips(root);
    forwardWheel(root);
    const dom = node.addDOMWidget(name, "div", root, { hideOnZoom: false, serialize: false });
    dom.serialize = false;
    dom.computeLayoutSize = () => ({ minHeight: minSize[1], minWidth: minSize[0] });
    const timer = setInterval(() => refreshers.forEach((r) => r()), 1000);
    node.onRemoved = () => { clearInterval(timer); onRemoved?.(); };
}

function header(title, helpHtml) {
    const head = h("div", "h3s-head");
    const help = h("div", "h3s-help");
    setHtml(help, helpHtml);
    head.append(h("div", "h3s-title", title), langPicker(),
        button("❓ Tulong", "Paano gamitin\nIpakita o itago ang maikling gabay.", () => help.classList.toggle("show")));
    return [head, help];
}

function setupShot(node) {
    ensureCss();
    const root = h("div", "h3s");
    const refreshers = [];
    const bar = buildRunBar("Run\nGumawa ng susunod na clip.\nBago i-click: tama ang Cast, ang Prompt, at ang extend/prepend sa Timeline.");
    refreshers.push(bar.paintWire);
    root.append(...header("🎥 Shot · susunod na clip", SHOT_HELP),
        tip(h("div", "h3s-section", "Prompt"), SHOT_FIELDS[0][3]),
        buildForm(node, SHOT_FIELDS, refreshers),
        bar.row, bar.status);
    mountPanel(node, root, "h3s_shot", [520, 560], refreshers, bar.dispose);
}

function clipUrl(rel, mtime) {
    const i = rel.lastIndexOf("/");
    return api.apiURL(`/view?filename=${encodeURIComponent(rel.slice(i + 1))}&subfolder=${encodeURIComponent(i >= 0 ? rel.slice(0, i) : "")}&type=output&t=${mtime ?? ""}`);
}

function setupUpscale(node) {
    ensureCss();
    const root = h("div", "h3s");
    const refreshers = [];
    const note = h("div", "h3s-info", "Para mag-upscale: sa 🎞 Timeline i-ON ang upscale, tapos ▶ RUN sa Shot panel.");
    const video = document.createElement("video");
    video.controls = true;
    video.loop = true;
    video.style.cssText = "width:100%;flex:1;min-height:0;background:#000;border-radius:6px;display:none";
    const status = h("div", "h3s-status", "Wala pang upscale sa session na ito.");
    const full = button("🔍 Buong Upscale Result", "Buong Upscale Result\nTumalon sa orihinal na 'H3 Upscale Result' node sa Engine room (may seam check at iba pang detalye).", () => {
        const id = node.properties?.h3s_targets?.result;
        const n = id == null ? null : app.graph?.getNodeById?.(id);
        if (n) { app.canvas.centerOnNode(n); app.canvas.setDirty(true, true); }
    });
    const foot = h("div", "h3s-head");
    foot.append(status, full);
    root.append(...header("⬆ Upscale", UPSCALE_HELP), note, buildForm(node, UPSCALE_FIELDS, refreshers), video, foot);

    const onExecuted = (e) => {
        const id = node.properties?.h3s_targets?.result;
        const r = e.detail?.output?.h3_result?.[0];
        if (id == null || String(e.detail?.node) !== String(id) || !r?.clip) return;
        video.src = clipUrl(r.clip, r.mtime_ms);
        video.style.display = "block";
        status.className = "h3s-status ok";
        status.textContent = "✅ " + r.clip;
    };
    api.addEventListener("executed", onExecuted);
    mountPanel(node, root, "h3s_upscale", [460, 420], refreshers, () => api.removeEventListener("executed", onExecuted));
}

app.registerExtension({
    name: "h3studio.shot",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        const setup = { H3StudioShot: setupShot, H3StudioUpscale: setupUpscale }[nodeData.name];
        if (!setup) return;
        const created = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = created?.apply(this, arguments);
            this.isVirtualNode = true;
            this.properties ??= {};
            this.properties.h3s_targets ??= {};
            setup(this);
            return r;
        };
    },
});
