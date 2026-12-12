// 🎬 H3 Studio · Cast — organised RefPack library + ordered cast slots.
import { app } from "../../scripts/app.js";
import {
    STUDIO_EVENT, ensureCss, enableTips, tip, h, button, hideDataWidget, forwardWheel,
    fetchLibrary, thumbUrl, packIcon, popupMenu, hideTip, setHtml,
} from "./h3studio_common.js";
import { t, onLang } from "./h3studio_i18n.js";

const ROLES = {
    character: "Tao / karakter. Nagiging <Character N> at Subject.",
    item: "Bagay / object (bag, sasakyan, armas...). Nagiging <Item N>.",
    outfit: "Damit / kasuotan. Banggitin ang alias nito sa prompt.",
    location: "Lugar / background (opisina, kalye, hotel...).",
    style: "Visual style o itsura ng buong video. <Style N>.",
    reference: "Pangkalahatang larawan na walang tiyak na papel. <Picture N>.",
    subject: "Generic na subject (lumang paraan).",
    audio: "Boses o tunog (para sa voice RefPack).",
    motion: "Galaw galing sa video RefPack. <Video N>.",
    video: "Video reference.",
};
const MAX_SLOTS = 16;
// a RefPack that holds a face (pictures) and a voice (audio) in one file
const isVoiced = (p) => !!(p?.kinds?.includes("image") && p.kinds.includes("audio"));
const hasPictures = (p) => !!p && (p.kinds?.includes("image") || !p.kinds?.includes("audio"));

const HELP_HTML = `
<b>Paano gamitin ang Cast</b>
<ol>
<li><b>Pumili ng slot</b> sa itaas (i-click, magiging asul ang border).</li>
<li><b>I-click ang isang card</b> sa Library sa ibaba para ilagay ito sa slot. Puwede ring i-drag ang card papunta sa slot.</li>
<li>Piliin ang <b>role</b> (character, item, location...). Awtomatiko na ito batay sa folder.</li>
<li>Opsyonal: lagyan ng <b>alias</b> (hal. <i>Mara</i>), tapos gamitin ang <b>&lt;Mara&gt;</b> sa prompt.</li>
<li>Siguraduhing <b>ON</b> (berde) ang toggle ng mga slot na gagamitin.</li>
</ol>
Ang pagkakasunod ng mga naka-ON na larawan ang <b>Picture 1, Picture 2...</b> sa prompt. Gamitin ang ▲▼ para ayusin.<br>
Gumawa ng bagong RefPack sa tab na <b>➕ Bagong RefPack</b> (o sa node na <b>➕ H3 Studio · Bagong RefPack</b>). Lalabas ito dito pagkatapos i-save (i-click ang 🔄 kung hindi pa).<br>
Folder ng mga RefPack: <b>ComfyUI/models/refpacks/&lt;characters|items|outfits|locations|styles|voices|motions&gt;</b>.
`;

function parse(widget) {
    try {
        const d = JSON.parse(widget.value || "{}");
        if (!Array.isArray(d.slots)) d.slots = [];
        return d;
    } catch { return { slots: [] }; }
}

// Builds the cast board for `widget` (the cast_data JSON widget). Shared by the
// Cast node and the combined RefPacks node.
export function buildCast(node, widget) {
    ensureCss();

    let lib = { packs: [], categories: {} };
    let tab = "all", query = "", active = 0;
    let data = parse(widget);
    while (data.slots.length < 8) data.slots.push({ file: "", role: "character", alias: "", enabled: false });

    const save = () => {
        widget.value = JSON.stringify(data);
        node.setDirtyCanvas?.(true, true);
    };
    const packOf = (file) => lib.packs.find((p) => p.file === file);

    // ------------------------------------------------------------ layout
    const root = h("div", "h3s");
    const head = h("div", "h3s-head");
    const title = h("div", "h3s-title", "🎬 Cast · RefPacks");
    const help = h("div", "h3s-help");
    setHtml(help, HELP_HTML);
    head.append(
        title,
        button("➕ Slot", "Magdagdag ng slot\nHanggang 16 slot. Para sa higit pa, magkabit ng isa pang Cast node sa 'references' input.", () => {
            if (data.slots.length >= MAX_SLOTS) return;
            data.slots.push({ file: "", role: "character", alias: "", enabled: false });
            active = data.slots.length - 1; save(); renderSlots();
        }),
        button("🔄", "I-refresh ang Library\nBasahin ulit ang mga RefPack file sa models/refpacks (hal. pagkatapos mag-save ng bago o maglipat ng file).", () => load()),
        button("📂", "Buksan ang folder\nBuksan sa File Explorer ang folder ng kasalukuyang tab.", async () => {
            await fetch("/h3studio/refpacks/open_folder", { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ category: tab }) });
        }),
        button("❓ Tulong", "Paano gamitin\nIpakita o itago ang maikling gabay.", () => help.classList.toggle("show")),
    );

    const slotsLabel = tip(h("div", "h3s-section", "Cast — mga slot (Picture 1 → N)"),
        "Mga Slot\nAng bawat slot ay isang RefPack na isasama sa generation, sa ganitong pagkakasunod.\nI-click ang slot para piliin ito, tapos i-click ang card sa Library.");
    const slotsEl = h("div", "h3s-slots");

    const libLabel = tip(h("div", "h3s-section", "Library"),
        "Library\nLahat ng naka-save na RefPack, nakaayos ayon sa folder. I-click ang card para ilagay sa napiling slot.\nI-hover ang card para sa detalye; ⋯ para ilipat sa ibang folder.");
    const tabsEl = h("div", "h3s-tabs");
    const bar = h("div", "h3s-libbar");
    const search = h("input");
    search.type = "text";
    search.placeholder = t("🔍 Hanapin...");
    tip(search, "Hanapin\nI-type ang bahagi ng pangalan ng RefPack para i-filter ang Library.");
    search.oninput = () => { query = search.value.toLowerCase(); renderGrid(); };
    bar.append(search);
    const grid = h("div", "h3s-grid");
    const info = tip(h("div", "h3s-info", "Pagkatapos mag-run, lalabas dito kung aling slot ang Picture 1, 2, ..."),
        "Cast info\nBuod mula sa huling run: aling RefPack ang naging Picture 1, Picture 2, atbp., at ang mga alias na puwede mong gamitin sa prompt.");

    root.append(head, help, slotsLabel, slotsEl, libLabel, tabsEl, bar, grid, info);
    enableTips(root);
    forwardWheel(root);

    // ------------------------------------------------------------ slots
    function assign(i, pack) {
        const cat = lib.categories[pack.category] || {};
        const s = data.slots[i];
        s.file = pack.file;
        s.role = cat.role || (pack.kinds?.includes("audio") ? "audio" : pack.kinds?.includes("video") ? "motion" : "character");
        s.enabled = true;
        if (isVoiced(pack) && !s.alias) s.alias = pack.name;  // the voice is then <alias>_voice in the prompt
        // move focus to the next empty slot for fast casting
        const next = data.slots.findIndex((x, j) => j > i && !x.file);
        active = next >= 0 ? next : i;
        save(); renderSlots(); renderGrid();
    }

    function renderSlots() {
        slotsEl.innerHTML = "";
        let pic = 0;
        data.slots.forEach((s, i) => {
            const p = s.file ? packOf(s.file) : null;
            const voiced = isVoiced(p);
            const isImage = p ? !(p.kinds?.includes("video") || (p.kinds?.includes("audio") && !voiced)) : true;
            let tag = "";
            if (s.enabled && s.file) tag = voiced ? `Picture ${++pic} + Audio` : isImage ? `Picture ${++pic}` : (p?.kinds?.includes("audio") ? "Audio" : "Video");

            const row = h("div", "h3s-slot" + (i === active ? " active" : "") + (s.enabled && s.file ? "" : " off"));
            row.onclick = () => { active = i; renderSlots(); };
            row.ondragover = (e) => { e.preventDefault(); row.classList.add("active"); };
            row.ondragleave = () => { if (i !== active) row.classList.remove("active"); };
            row.ondrop = (e) => {
                e.preventDefault();
                const f = e.dataTransfer.getData("text/h3s-pack");
                const pk = packOf(f);
                if (pk) assign(i, pk);
            };

            const num = tip(h("div", "h3s-num", String(i + 1)),
                tag ? t("Slot {n}\nIto ay {tag} sa prompt.", { n: i + 1, tag }) : t("Slot {n}\nHindi kasama (walang laman o naka-OFF).", { n: i + 1 }));

            const th = h("div", "h3s-sthumb" + (p ? " has" : ""));
            if (hasPictures(p)) th.style.backgroundImage = `url("${thumbUrl(p.file, p.mtime)}")`;
            else th.textContent = p ? packIcon(p) : "＋";
            tip(th, p ? `${p.name}\n${p.file}` : "Walang laman\nPiliin ang slot na ito tapos i-click ang isang card sa Library.");

            const nm = h("div", "h3s-sname");
            nm.textContent = s.file ? (p?.name || s.file.split("/").pop().replace(/\.safetensors$/, "")) : t("— walang laman —");
            const sm = h("small", null, s.file ? (tag || t("naka-OFF")) + (s.alias ? (voiced ? t(" · sa prompt: <{alias}> at <{alias}_voice>", { alias: s.alias }) : t(" · sa prompt: <{alias}>", { alias: s.alias })) : "") + (p ? "" : t(" · ⚠ wala ang file")) : t("i-click para piliin"));
            nm.appendChild(sm);
            if (s.file && !p) tip(nm, "Hindi makita ang file\nNailipat o nabura ang RefPack na ito. Pumili ng iba o i-click ang 🔄.");

            const role = h("select");
            for (const r of Object.keys(ROLES)) {
                const o = h("option", null, r); o.value = r; role.appendChild(o);
            }
            role.value = s.role || "character";
            role.onclick = (e) => e.stopPropagation();
            role.onchange = () => { s.role = role.value; save(); renderSlots(); };
            tip(role, t("Role\nAno ang papel ng RefPack na ito sa eksena:") + "\n" +
                Object.entries(ROLES).map(([k, v]) => `• ${k}: ${t(v)}`).join("\n") + "\n\n" +
                t("Para sa larawan: character, item, outfit, location, style, reference. Para sa boses: audio. Para sa video: motion/video."));

            const alias = h("input");
            alias.type = "text";
            alias.placeholder = "alias";
            alias.value = s.alias || "";
            alias.onclick = (e) => e.stopPropagation();
            alias.oninput = () => { s.alias = alias.value.replace(/[<>]/g, "").trim(); save(); };
            alias.onchange = () => renderSlots();
            tip(alias, "Alias (opsyonal)\nIsang natatanging pangalan, hal. Mara o Ang Opisina.\nSa prompt, isulat bilang <Mara> sa halip na <Character 1>. Walang < > dito.");

            const tg = h("div", "h3s-toggle" + (s.enabled ? " on" : ""));
            tg.onclick = (e) => { e.stopPropagation(); s.enabled = !s.enabled; save(); renderSlots(); renderGrid(); };
            tip(tg, "ON / OFF\nBerde = kasama ang slot sa generation. Abo = hindi kasama (pero hindi nabubura ang napili).");

            const mini = h("div", "h3s-mini");
            mini.append(
                button("▲", "Iakyat\nIlipat ang slot pataas (mas maagang Picture number).", () => {
                    if (i === 0) return;
                    [data.slots[i - 1], data.slots[i]] = [data.slots[i], data.slots[i - 1]];
                    active = i - 1; save(); renderSlots();
                }),
                button("▼", "Ibaba\nIlipat ang slot pababa.", () => {
                    if (i >= data.slots.length - 1) return;
                    [data.slots[i + 1], data.slots[i]] = [data.slots[i], data.slots[i + 1]];
                    active = i + 1; save(); renderSlots();
                }),
                button("✕", "Alisin\nAlisin ang RefPack sa slot na ito. Kapag walang laman ang huling slot, aalisin ang slot mismo.\n(Hindi nabubura ang file.)", () => {
                    if (!s.file && data.slots.length > 1 && i === data.slots.length - 1) data.slots.pop();
                    else Object.assign(s, { file: "", alias: "", enabled: false });
                    active = Math.min(active, data.slots.length - 1); save(); renderSlots(); renderGrid();
                }, "danger"),
            );
            row.append(num, th, nm, role, alias, tg, mini);
            slotsEl.appendChild(row);
        });
    }

    // ------------------------------------------------------------ library
    function renderTabs() {
        tabsEl.innerHTML = "";
        const counts = {};
        lib.packs.forEach((p) => { counts[p.category] = (counts[p.category] || 0) + 1; });
        const entries = [["all", "Lahat", lib.packs.length], ...Object.entries(lib.categories).map(([k, v]) => [k, v.label, counts[k] || 0])];
        for (const [k, label, n] of entries) {
            if (k === "other" && !n) continue;
            const te = h("div", "h3s-tab" + (tab === k ? " on" : ""), label);
            const c = h("span", null, n); te.appendChild(c);
            tip(te, k === "all" ? "Lahat\nIpakita ang lahat ng RefPack." :
                k === "other" ? "Iba pa\nMga RefPack na nasa labas ng mga category folder (hal. mga luma). I-click ang ⋯ sa card para ilipat sa tamang folder." :
                t("{label}\nMga RefPack sa models/refpacks/{folder}. Default role: {role}.", { label, folder: k === "voice" ? "voices" : label.toLowerCase(), role: lib.categories[k].role }));
            te.onclick = () => { tab = k; renderTabs(); renderGrid(); };
            tabsEl.appendChild(te);
        }
    }

    function renderGrid() {
        grid.innerHTML = "";
        const used = new Set(data.slots.filter((s) => s.enabled && s.file).map((s) => s.file));
        const list = lib.packs.filter((p) => (tab === "all" || p.category === tab)
            && (!query || p.name.toLowerCase().includes(query) || p.file.toLowerCase().includes(query)));
        if (!list.length) {
            grid.appendChild(h("div", "h3s-empty", lib.packs.length
                ? "Walang tugma sa filter na ito."
                : "Wala pang RefPack. Gumawa gamit ang ➕ H3 Studio · Bagong RefPack node, tapos i-click ang 🔄."));
            return;
        }
        for (const p of list) {
            const card = h("div", "h3s-card");
            card.draggable = true;
            card.ondragstart = (e) => { hideTip(); e.dataTransfer.setData("text/h3s-pack", p.file); };
            const img = h("div", "img");
            if (!hasPictures(p)) img.textContent = packIcon(p);
            else img.style.backgroundImage = `url("${thumbUrl(p.file, p.mtime)}")`;
            const label = h("div", "lbl", p.name);
            const cat = lib.categories[p.category]?.label || p.category;
            card.append(img, label, h("div", "badge", (isVoiced(p) ? "🎤 " : "") + `${p.count}× ${p.kinds.join("/")}`));
            if (used.has(p.file)) card.appendChild(h("div", "used", "✓ cast"));
            const more = h("div", "more", "⋯");
            more.onclick = (e) => {
                e.stopPropagation();
                popupMenu(e.clientX, e.clientY, t("Ilipat sa folder:"), Object.entries(lib.categories)
                    .filter(([k]) => k !== p.category)
                    .map(([k, v]) => ({ label: v.label, action: () => movePack(p, k) })));
            };
            tip(more, "Ilipat\nIlipat ang file sa ibang category folder.\nPaalala: ang mga lumang workflow na tumutukoy sa lumang path ay kailangang piliin ulit.");
            card.appendChild(more);
            tip(card, t("{name}\nFolder: {cat}\nFile: {file}\nLaman: {count} {kinds}\nLaki: {mb} MB\n\nI-click para ilagay sa slot {slot}.",
                { name: p.name, cat, file: p.file, count: p.count, kinds: p.kinds.join(", "), mb: (p.size / 1048576).toFixed(1), slot: active + 1 }));
            card.onclick = () => assign(active, p);
            grid.appendChild(card);
        }
    }

    async function movePack(p, category) {
        const r = await fetch("/h3studio/refpacks/move", { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ file: p.file, category }) });
        const j = await r.json();
        if (!r.ok) { alert(j.error || t("Hindi nailipat.")); return; }
        data.slots.forEach((s) => { if (s.file === p.file) s.file = j.file; });
        save();
        window.dispatchEvent(new CustomEvent(STUDIO_EVENT));
    }

    async function load() {
        try {
            lib = await fetchLibrary();
        } catch (e) {
            grid.innerHTML = "";
            grid.appendChild(h("div", "h3s-empty", String(e)));
            return;
        }
        if (tab !== "all" && !lib.categories[tab]) tab = "all";
        renderTabs(); renderSlots(); renderGrid();
    }

    // ------------------------------------------------------------ wiring
    const onLib = () => load();
    window.addEventListener(STUDIO_EVENT, onLib);
    const offLang = onLang(() => { search.placeholder = t("🔍 Hanapin..."); renderTabs(); renderSlots(); renderGrid(); });
    load();
    return {
        root,
        reload: () => { data = parse(widget); renderSlots(); renderGrid(); },
        setInfo: (text) => { info.textContent = text; },
        dispose: () => { window.removeEventListener(STUDIO_EVENT, onLib); offLang(); },
    };
}

function setupCast(node) {
    const widget = hideDataWidget(node, "cast_data");
    if (!widget) return;
    const cast = buildCast(node, widget);
    const dom = node.addDOMWidget("h3s_cast", "div", cast.root, { hideOnZoom: false, serialize: false });
    dom.serialize = false;
    dom.computeLayoutSize = () => ({ minHeight: 560, minWidth: 620 });
    node._h3sReload = cast.reload;
    node._h3sInfo = cast.setInfo;
    const prevRemoved = node.onRemoved;
    node.onRemoved = function () { cast.dispose(); return prevRemoved?.apply(this, arguments); };
    if (!node.size || node.size[0] < 640) node.setSize([680, 760]);
}

app.registerExtension({
    name: "h3studio.cast",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== "H3StudioCast") return;
        const created = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = created?.apply(this, arguments);
            setupCast(this);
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
            if (msg?.text?.length) this._h3sInfo?.(msg.text.join("\n"));
            return r;
        };
    },
});
