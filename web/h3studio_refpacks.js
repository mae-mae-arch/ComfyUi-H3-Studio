// 🎬 H3 Studio · RefPacks — Cast board and New RefPack maker as two tabs of one node.
import { app } from "../../scripts/app.js";
import { ensureCss, enableTips, tip, h, hideDataWidget, forwardWheel, langPicker } from "./h3studio_common.js";
import { buildCast } from "./h3studio_cast.js";
import { buildNewPack } from "./h3studio_newpack.js";

const TYPE = "H3StudioRefPacks";
const HIDDEN = ["cast_data", "category", "name", "reference_megapixels", "overwrite", "save_now", "media_data", "video_vae_name", "audio_vae_name"];

function setupRefPacks(node) {
    ensureCss();
    const w = Object.fromEntries(HIDDEN.map((n) => [n, hideDataWidget(node, n)]));
    if (!w.cast_data || !w.media_data) return;

    const cast = buildCast(node, w.cast_data);
    const pack = buildNewPack(node, w.media_data, { fields: true });

    const root = h("div", "h3s");
    const tabs = h("div", "h3s-tabs");
    const pages = [
        ["🎬 Cast (gamitin sa eksena)", "Cast\nPiliin kung aling RefPack ang kasama sa clip na ito. Ang mga naka-ON ay Picture 1, 2, ... sa prompt.", cast.root],
        ["➕ Bagong RefPack (i-save)", "Bagong RefPack\nMag-upload ng larawan o boses at i-save. Ang pag-save ay hindi nagge-generate ng video.", pack.root],
    ];
    let current = 0;
    const show = (i) => {
        current = i;
        pages.forEach(([, , el], j) => { el.style.display = j === i ? "flex" : "none"; });
        [...tabs.children].forEach((t, j) => t.classList.toggle("on", j === i));
    };
    pages.forEach(([label, tipText, el], i) => {
        const t = tip(h("div", "h3s-tab", label), tipText);
        t.onclick = () => show(i);
        tabs.appendChild(t);
        el.style.border = "none";
        el.style.padding = "0";
        el.style.flex = "1";
        el.style.minHeight = "0";
    });
    tabs.style.fontSize = "13px";
    const picker = langPicker();
    picker.style.marginLeft = "auto";
    tabs.append(picker);
    tabs.style.alignItems = "center";
    root.append(tabs, cast.root, pack.root);
    // the two pages bring their own tips and wheel forwarding
    enableTips(tabs);
    forwardWheel(tabs);
    show(0);

    const dom = node.addDOMWidget("h3s_refpacks", "div", root, { hideOnZoom: false, serialize: false });
    dom.serialize = false;
    dom.computeLayoutSize = () => ({ minHeight: 600, minWidth: 640 });

    node._h3sReload = () => { cast.reload(); pack.reload(); };
    node._h3sExecuted = (msg) => {
        if (msg?.text?.length) cast.setInfo(msg.text.join("\n"));
        if (msg?.h3studio_saved?.length) { pack.saved({ text: msg.saved_text }); show(1); }
    };
    node._h3sStatus = pack.setStatus;
    const prevRemoved = node.onRemoved;
    node.onRemoved = function () { cast.dispose(); return prevRemoved?.apply(this, arguments); };
    if (!node.size || node.size[0] < 660) node.setSize([700, 820]);
}

app.registerExtension({
    name: "h3studio.refpacks",
    async beforeRegisterNodeDef(nodeType, nodeData) {
        if (nodeData.name !== TYPE) return;
        const created = nodeType.prototype.onNodeCreated;
        nodeType.prototype.onNodeCreated = function () {
            const r = created?.apply(this, arguments);
            setupRefPacks(this);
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
            this._h3sExecuted?.(msg);
            return r;
        };
    },
});
