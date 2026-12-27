// ➕ H3 Studio · Bagong RefPack — upload photos / voice and save a RefPack.
import { app } from "../../scripts/app.js";
import { api } from "../../scripts/api.js";
import {
    STUDIO_EVENT, ensureCss, enableTips, tip, h, button, hideDataWidget, findWidget, setWidget, forwardWheel, proxyInput,
    setHtml,
} from "./h3studio_common.js";
import { t, onLang } from "./h3studio_i18n.js";

const SUBFOLDER = "h3studio";
const CAT_INFO = {
    character: ["🧑 Character", "Tao o karakter.\nMaglagay ng 1-5 na larawan: full body + close-up ng mukha ang pinakamaganda."],
    item: ["🎒 Item", "Bagay o object (bag, kotse, sobre...).\n1-2 malinaw na larawan, plain na background kung maaari."],
    outfit: ["👔 Outfit", "Damit o kasuotan.\nLarawan ng damit (mas mabuti kung walang ibang tao)."],
    location: ["🏢 Location", "Lugar o background (opisina, hotel, kalye...).\nPara sa buong kwarto: Isometric + Side A, B, C at D. Puwede rin ang 1-2 malapad na larawan lang."],
    style: ["🎨 Style", "Visual style o kulay ng buong video.\nMga larawang may itsurang gusto mong gayahin."],
    voice: ["🎤 Voice", "Boses o tunog.\nMag-upload ng malinis na audio clip (5-20 segundo, isang tao lang ang nagsasalita)."],
    motion: ["🕺 Motion", "Galaw o kilos (sayaw, lakad, suntok...).\nMag-upload ng video ng isang taong gumagalaw, 3-10 segundo. Gabay ito sa galaw, hindi eksaktong kopya."],
};
// categories made from one clip instead of photos; `key` is the field of media_data
const CLIPS = {
    voice: { key: "audio", icon: "🎤", player: "audio", accept: "audio/*,video/*", input: "audio",
        empty: "🎤 I-click o i-drag dito ang voice clip (wav, mp3, flac...)",
        tip: "Voice clip\nMalinis na boses, 5-20 segundo, walang background music kung maaari.\nAng boses na ito ang gagayahin ng H3 kapag ginamit sa Cast bilang 'audio'.",
        need: "Mag-upload muna ng voice clip." },
    motion: { key: "video", icon: "🕺", player: "video", accept: "video/*",
        empty: "🕺 I-click o i-drag dito ang video ng galaw (mp4, mov, webm...)",
        tip: "Video ng galaw\nIsang tao, kita ang buong katawan, walang putol ang kuha. Hanggang unang 15 segundo lang ang gagamitin.\nHindi kasama ang tunog. Sa Cast, lagyan ito ng alias, hal. <sayaw>, at isulat sa prompt: <mara> performs the movement in <sayaw>.",
        need: "Mag-upload muna ng video ng galaw." },
};
// one [label, tip] per photo box
const PHOTO_BOXES = [
    ["Larawan 1\nfull body", "Tip: full body ng karakter."],
    ["Larawan 2\nclose-up", "Tip: close-up ng mukha."],
    ["Larawan 3", "Opsyonal: ibang anggulo."],
    ["Larawan 4", "Opsyonal: ibang anggulo."],
    ["Larawan 5", "Opsyonal: ibang anggulo."],
];
const SIDE_TIP = "Diretsong kuha ng isang pader ng kwarto. Sundan ang ikot ng kwarto: A, B, C, D.";
const LOCATION_BOXES = [
    ["Isometric", "Buong kwarto mula sa itaas, kita ang pwesto ng lahat ng gamit."],
    ["Side A", SIDE_TIP],
    ["Side B", SIDE_TIP],
    ["Side C", SIDE_TIP],
    ["Side D", SIDE_TIP],
];
const HELP_HTML = `
<b>Paano gumawa ng bagong RefPack</b>
<ol>
<li>Piliin ang uri sa itaas (Character, Item, Location, Voice, Motion...).</li>
<li><b>Larawan:</b> i-click o i-drag ang 1-5 na larawan sa mga kahon (sa <b>🏢 Location</b>: Isometric, Side A, B, C, D). <b>Voice:</b> mag-upload ng audio clip. <b>Motion:</b> mag-upload ng video ng galaw (hal. sayaw).</li>
<li><b>Character na may boses:</b> piliin ang <b>🧑 Character</b>, tapos sa selector na <b>🎤 Larawan + Boses</b> mag-upload ng voice clip. Isang file lang ang lalabas: mukha at boses.</li>
<li>I-type ang <b>name</b> sa ibaba (hal. <i>mara_v1</i>).</li>
<li>I-click ang <b>💾 I-save lang ito</b>. Ang node na ito lang (at ang VAE loader) ang tatakbo, hindi ang buong video.</li>
<li>Lalabas ang bagong RefPack sa Library ng <b>🎬 Cast</b> node.</li>
</ol>
Kailangang nakakabit ang <b>video_vae</b> (para sa larawan at motion) at <b>audio_vae</b> (para sa voice).
Naka-save ito sa <b>models/refpacks/&lt;folder ng uri&gt;/</b>.`;

function parse(w) {
    try { const d = JSON.parse(w.value || "{}"); return { photos: d.photos || [], audio: d.audio || "", video: d.video || "", voice: d.voice || "", with_voice: !!d.with_voice }; }
    catch { return { photos: [], audio: "", video: "", voice: "", with_voice: false }; }
}
function viewUrl(annotated) {
    const i = annotated.lastIndexOf("/");
    const sub = i >= 0 ? annotated.slice(0, i) : "";
    const fn = i >= 0 ? annotated.slice(i + 1) : annotated;
    return api.apiURL(`/view?filename=${encodeURIComponent(fn)}&subfolder=${encodeURIComponent(sub)}&type=input`);
}
async function upload(file) {
    const body = new FormData();
    body.append("image", file);
    body.append("subfolder", SUBFOLDER);
    body.append("type", "input");
    const r = await api.fetchApi("/upload/image", { method: "POST", body });
    if (!r.ok) throw new Error(t("Hindi na-upload: {status}", { status: r.status }));
    const j = await r.json();
    return (j.subfolder ? j.subfolder + "/" : "") + j.name;
}
function pickFile(accept) {
    return new Promise((res) => {
        const inp = document.createElement("input");
        inp.type = "file"; inp.accept = accept;
        inp.onchange = () => res(inp.files?.[0] || null);
        inp.click();
    });
}

const FIELDS = [
    ["name", "Pangalan", "Pangalan ng RefPack\nIto ang lalabas sa Library. Walang / o \\. Tip: lagyan ng _v1, _v2."],
    ["reference_megapixels", "Megapixels", "Laki ng larawan kapag na-encode\n0.3 = default ng H3 (magaan). 0.5-1.0 = mas pinong mukha/damit pero mas mabigat sa VRAM. Hindi ginagamit sa voice."],
    ["overwrite", "Palitan kung may kapareho", "Overwrite\nOFF = hindi papalitan ang file na may kaparehong pangalan (ligtas).\nON = papalitan ang lumang file."],
];

// Builds the upload/save panel. `fields` adds name/megapixels/overwrite inputs
// for nodes that hide those widgets (the combined RefPacks node).
export function buildNewPack(node, mw, { fields = false } = {}) {
    ensureCss();
    let media = parse(mw);
    const save = () => { mw.value = JSON.stringify(media); };

    const root = h("div", "h3s");
    const head = h("div", "h3s-head");
    const help = h("div", "h3s-help");
    setHtml(help, HELP_HTML);
    head.append(h("div", "h3s-title", "➕ Bagong RefPack"),
        button("❓ Tulong", "Paano gamitin\nIpakita o itago ang maikling gabay.", () => help.classList.toggle("show")));

    const chips = h("div", "h3s-chips");
    const photos = h("div", "h3s-photos");
    const voiceMode = h("div", "h3s-tabs");
    const voiceBox = h("div", "h3s-audio");
    const clipBox = h("div", "h3s-audio");
    const status = h("div", "h3s-status");
    const saveBtn = button("💾 I-save lang ito",
        "I-save ang RefPack\nI-o-on ang save_now at patatakbuhin LANG ang node na ito (at ang VAE loader nito). Hindi magge-generate ng video.\nPagkatapos, babalik sa OFF ang save_now at lalabas ang bagong pack sa Cast Library.",
        () => runSave(), "primary");
    const actions = h("div", "h3s-head");
    actions.append(saveBtn, status);
    const form = h("div", "h3s-form");
    const refreshers = [];
    if (fields) {
        for (const [name, label, tipText] of FIELDS) {
            const w = findWidget(node, name);
            if (!w) continue;
            const [input, refresh] = proxyInput(() => ({ node, w }), tipText);
            form.append(tip(h("div", null, label), tipText), input);
            refreshers.push(refresh);
        }
    }
    root.append(head, help, chips, photos, voiceMode, voiceBox, clipBox, form, actions);
    enableTips(root);
    forwardWheel(root);

    const category = () => findWidget(node, "category")?.value || "character";

    function renderChips() {
        chips.innerHTML = "";
        for (const [k, [label, desc]] of Object.entries(CAT_INFO)) {
            const c = h("div", "h3s-tab" + (category() === k ? " on" : ""), label);
            tip(c, label + "\n" + t(desc));
            c.onclick = () => { setWidget(node, "category", k); render(); };
            chips.appendChild(c);
        }
    }

    function renderPhotos() {
        photos.innerHTML = "";
        photos.style.display = CLIPS[category()] ? "none" : "grid";
        const isLocation = category() === "location";
        for (const [i, [label, desc]] of (isLocation ? LOCATION_BOXES : PHOTO_BOXES).entries()) {
            const f = media.photos[i];
            const d = h("div", "h3s-drop" + (f ? " has" : ""));
            if (f) d.style.backgroundImage = `url("${viewUrl(f)}")`;
            else d.textContent = "＋ " + t(label);
            tip(d, f ? t("Larawan {n}\n{file}\nI-click para palitan, ✕ para alisin.", { n: i + 1, file: f })
                : t("Larawan {n}\nI-click para pumili ng larawan, o i-drag dito ang file.", { n: i + 1 }) + "\n" + t(desc));
            if (f && isLocation) d.appendChild(h("div", "cap", label));
            const setFile = async (file) => {
                if (!file) return;
                status.className = "h3s-status"; status.textContent = t("Ina-upload...");
                try {
                    const name = await upload(file);
                    media.photos[i] = name;
                    save(); renderPhotos(); status.textContent = t("Na-upload: {name}", { name: file.name });
                } catch (e) { status.className = "h3s-status err"; status.textContent = String(e); }
            };
            d.onclick = async () => setFile(await pickFile("image/*"));
            d.ondragover = (e) => { e.preventDefault(); d.classList.add("over"); };
            d.ondragleave = () => d.classList.remove("over");
            d.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); d.classList.remove("over"); setFile(e.dataTransfer.files?.[0]); };
            if (f) {
                const x = h("div", "x", "✕");
                x.onclick = (e) => { e.stopPropagation(); media.photos[i] = null; save(); renderPhotos(); };
                d.appendChild(x);
            }
            photos.appendChild(d);
        }
    }

    function renderClip() {
        const clip = CLIPS[category()];
        clipBox.innerHTML = "";
        clipBox.style.display = clip ? "block" : "none";
        if (!clip) return;
        const file = media[clip.key];
        clipBox.className = "h3s-audio" + (file ? " has" : "");
        clipBox.appendChild(document.createTextNode(file ? clip.icon + " " + file.split("/").pop() + t("  (i-click para palitan)") : t(clip.empty)));
        if (file) {
            const player = document.createElement(clip.player);
            player.controls = true; player.src = viewUrl(file);
            if (clip.player === "video") player.style.cssText = "display:block;max-width:100%;max-height:320px;margin:8px auto 0";
            player.onclick = (e) => e.stopPropagation();
            clipBox.appendChild(player);
        }
        tip(clipBox, clip.tip);
        const setFile = async (f) => {
            if (!f) return;
            status.className = "h3s-status"; status.textContent = t("Ina-upload...");
            try { media[clip.key] = await upload(f); save(); renderClip(); status.textContent = t("Na-upload: {name}", { name: f.name }); }
            catch (e) { status.className = "h3s-status err"; status.textContent = String(e); }
        };
        clipBox.onclick = async () => setFile(await pickFile(clip.accept));
        clipBox.ondragover = (e) => e.preventDefault();
        clipBox.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); setFile(e.dataTransfer.files?.[0]); };
    }

    // a character can carry its voice: one file with the face and the voice
    function renderVoice() {
        const show = category() === "character";
        voiceMode.innerHTML = "";
        voiceMode.style.display = show ? "flex" : "none";
        voiceBox.style.display = show && media.with_voice ? "block" : "none";
        if (!show) return;
        for (const [on, label, desc] of [
            [false, "🖼️ Larawan lang", "Larawan lang\nRefPack ng mukha at itsura lang, walang boses."],
            [true, "🎤 Larawan + Boses", "Larawan + Boses\nIsasama ang voice clip sa iisang RefPack kasama ng mga larawan, para laging magkasama ang mukha at boses ng karakter.\nSa prompt: <pangalan> para sa tao, <pangalan_voice> para sa boses."],
        ]) {
            const c = tip(h("div", "h3s-tab" + (media.with_voice === on ? " on" : ""), label), desc);
            c.onclick = () => { media.with_voice = on; save(); renderVoice(); };
            voiceMode.appendChild(c);
        }
        voiceBox.innerHTML = "";
        voiceBox.className = "h3s-audio" + (media.voice ? " has" : "");
        voiceBox.appendChild(document.createTextNode(media.voice ? "🎤 " + media.voice.split("/").pop() + t("  (i-click para palitan)") : t("🎤 I-click o i-drag dito ang voice clip ng karakter (wav, mp3, flac...)")));
        if (media.voice) {
            const player = document.createElement("audio");
            player.controls = true; player.src = viewUrl(media.voice);
            player.onclick = (e) => e.stopPropagation();
            voiceBox.appendChild(player);
        }
        tip(voiceBox, "Boses ng karakter\nMalinaw na 5-15 segundo, isang tao lang, walang musika. Ito ang boses na gagayahin ng H3 kapag ginamit ang <pangalan_voice> sa prompt.");
        const setFile = async (f) => {
            if (!f) return;
            status.className = "h3s-status"; status.textContent = t("Ina-upload...");
            try { media.voice = await upload(f); save(); renderVoice(); status.textContent = t("Na-upload: {name}", { name: f.name }); }
            catch (e) { status.className = "h3s-status err"; status.textContent = String(e); }
        };
        voiceBox.onclick = async () => setFile(await pickFile("audio/*,video/*"));
        voiceBox.ondragover = (e) => e.preventDefault();
        voiceBox.ondrop = (e) => { e.preventDefault(); e.stopPropagation(); setFile(e.dataTransfer.files?.[0]); };
    }

    function render() { renderChips(); renderPhotos(); renderVoice(); renderClip(); }

    async function runSave() {
        const name = (findWidget(node, "name")?.value || "").trim();
        if (!name) { status.className = "h3s-status err"; status.textContent = t("Lagyan muna ng name."); return; }
        const clip = CLIPS[category()];
        const uploaded = clip ? media[clip.key] : media.photos.some(Boolean);
        const input = clip ? clip.input : "images";
        if (!uploaded && !node.inputs?.find((s) => s.name === input && s.link != null)) {
            status.className = "h3s-status err";
            status.textContent = t(clip ? clip.need : "Mag-upload muna ng kahit isang larawan.");
            return;
        }
        if (category() === "character" && media.with_voice && !media.voice && !node.inputs?.find((s) => s.name === "audio" && s.link != null)) {
            status.className = "h3s-status err";
            status.textContent = t("Naka-ON ang 🎤 Larawan + Boses. Mag-upload ng voice clip o piliin ang 🖼️ Larawan lang.");
            return;
        }
        setWidget(node, "save_now", true);
        status.className = "h3s-status"; status.textContent = t("Sine-save... (tingnan ang progress sa itaas)");
        try {
            await app.queuePrompt(0, 1, [String(node.id)]);
        } catch (e) {
            status.className = "h3s-status err";
            status.textContent = t("Hindi napatakbo: {error} — i-right-click ang node > Queue Selected Output Nodes.", { error: e?.message || e });
        }
    }

    // keep chips in sync when the category combo is changed directly
    const cw = findWidget(node, "category");
    if (cw) {
        const cb = cw.callback;
        cw.callback = function () { const r = cb?.apply(this, arguments); setTimeout(render, 0); return r; };
    }

    const reload = () => { media = parse(mw); render(); refreshers.forEach((r) => r()); };
    onLang(render);
    reload();
    return {
        root,
        reload,
        saved: (msg) => {
            setWidget(node, "save_now", false);
            status.className = "h3s-status ok";
            status.textContent = "✅ " + (msg?.text?.[0] || t("Na-save."));
            window.dispatchEvent(new CustomEvent(STUDIO_EVENT));
        },
        setStatus: (text) => { status.className = "h3s-status"; status.textContent = text; },
    };
}

function setupNewPack(node) {
    const mw = hideDataWidget(node, "media_data");
    if (!mw) return;
    const pack = buildNewPack(node, mw);
    const dom = node.addDOMWidget("h3s_newpack", "div", pack.root, { hideOnZoom: false, serialize: false });
    dom.serialize = false;
    dom.computeLayoutSize = () => ({ minHeight: 300, minWidth: 420 });
    node._h3sReload = pack.reload;
    node._h3sSaved = pack.saved;
    node._h3sStatus = pack.setStatus;
    if (!node.size || node.size[0] < 440) node.setSize([460, 640]);
}

app.registerExtension({
    name: "h3studio.newpack",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "H3StudioNewRefPack") return;
        const created = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = created?.apply(this, arguments);
            setupNewPack(this);
            return r;
        };
        const configure = nodeType.prototype.onConfigure;
        nodeType.prototype.onConfigure = function () {
            const r = configure?.apply(this, arguments);
            setTimeout(() => this._h3sReload?.(), 0);
            return r;
        };
        const executed = nodeType.prototype.onExecuted;
        nodeType.prototype.onExecuted = function (msg) {
            const r = executed?.apply(this, arguments);
            if (msg?.h3studio_saved?.length) this._h3sSaved?.(msg);
            else if (msg?.text?.length) this._h3sStatus?.(msg.text[0]);
            return r;
        };
    },
    setup() {
        // If a save run fails, switch save_now back off so normal runs stay fast.
        api.addEventListener("execution_error", (e) => {
            const id = String(e.detail?.node_id ?? "");
            const node = app.graph?.getNodeById?.(id);
            if (node?.type === "H3StudioNewRefPack" || node?.type === "H3StudioRefPacks") {
                setWidget(node, "save_now", false);
                node._h3sStatus?.("❌ " + (e.detail?.exception_message || t("May error. Tingnan ang console.")));
            }
        });
    },
});
