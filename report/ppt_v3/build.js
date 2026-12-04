// 第三版答辩 PPT（暗色·荧光绿数据终端风，内嵌网页版运营助手第三版截图与录屏），约 12 分钟。
// 运行：node report/ppt_v3/build.js（需要 pptxgenjs；素材先用 assets.py、icons.js 生成到 report/ppt_v3/assets）
// 输出：report/汇报PPT_第三版.pptx。所有数字来自 outputs/tables/*.csv、hm_scale_test.json 与期末报告（src/check_report.py 已核对）。
const pptxgen = require("pptxgenjs");
const fs = require("fs"), path = require("path");
const { execSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..", "..");
const FIG = path.join(ROOT, "outputs", "figures");
const A = path.join(__dirname, "assets");
const OUT = path.join(ROOT, "report", "汇报PPT_第三版.pptx");
const HM = JSON.parse(fs.readFileSync(path.join(ROOT, "outputs", "tables", "hm_scale_test.json"), "utf-8"));
const NCOMMIT = Number(execSync("git rev-list --count HEAD", { cwd: ROOT, encoding: "utf-8" }).trim());
const fmtN = (x) => Number(x).toLocaleString("en-US");

const YH = "Microsoft YaHei", NUM = "Segoe UI", NUML = "Consolas", NUMS = "Consolas", MONO = "Consolas";
// 荧光绿：翠绿为主色，青柠做最强调，青色/玫红/琥珀做辅助区分
const K = { bg: "060B09", card: "0D1813", card2: "122019", cardL: "17291F", bd: "1C3326", bd2: "28473A",
  fg: "E8FFF2", sub: "86B39A", dim: "4F7562", acc: "34D399", acc2: "A3E635", accd: "047857",
  cy: "22D3EE", cy2: "67E8F9", rose: "FB7185", rose2: "FDA4AF", amber: "FBBF24", up: "A3E635", ink: "052E1F" };
const ic = (n) => path.join(A, `ic_${n}.png`);
const fig = (f) => path.join(FIG, f);

const p = new pptxgen();
p.layout = "LAYOUT_WIDE";
p.title = "基于电商数据的用户行为分析与客群分群";
p.author = "罗祺骞、游泓柯";
p.defineSlideMaster({ title: "BG", background: { color: K.bg } });
// 等宽数字里的汉字单位（个、次、倍、分钟…）改用雅黑小一号，避免等宽字体把汉字撑得很宽
const cjkUnit = (text, o) => (typeof text === "string" && o && (o.fontFace === NUML || o.fontFace === NUMS) && /[一-鿿]/.test(text)
  ? text.split(/([一-鿿]+)/).filter(Boolean).map((t) => ({ text: t, options: /[一-鿿]/.test(t) ? { fontFace: YH, fontSize: Math.round((o.fontSize || 12) * 0.6) } : {} })) : text);
const T = (s, text, o) => s.addText(cjkUnit(text, o), { margin: 0, isTextBox: true, fontFace: YH, color: K.fg, valign: "top", fontSize: 12, ...o });
const img = (s, f, x, y, w, h, o) => s.addImage({ path: f, x, y, w, h, ...o });

// ---------- 组件 ----------
function card(s, x, y, w, h, o = {}) {
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: o.r ?? 0.14, fill: { color: o.fill || K.card }, line: { color: o.bd || K.bd, width: 0.75 } });
  if (o.glow) img(s, path.join(A, "cardglow.png"), x, y, Math.min(w, 3.6), Math.min(h, 2.4));
  if (o.edge !== false) img(s, path.join(A, "edge.png"), x + 0.1, y, w - 0.2, 0.03);
  if (o.top) s.addShape(p.shapes.RECTANGLE, { x: x + 0.3, y, w: w - 0.6, h: 0.04, fill: { color: o.top }, line: { type: "none" } });
}
function iconBox(s, x, y, icon, sz = 0.34) {
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x, y, w: sz, h: sz, rectRadius: 0.08, fill: { color: K.card2 }, line: { color: K.bd2, width: 0.5 } });
  img(s, ic(icon), x + sz * 0.2, y + sz * 0.2, sz * 0.6, sz * 0.6);
}
function cardHead(s, x, y, w, icon, title, pill) {
  iconBox(s, x + 0.22, y + 0.22, icon);
  T(s, title, { x: x + 0.68, y: y + 0.24, w: w - (pill ? 2.2 : 0.9), h: 0.32, fontSize: 13.5, bold: true, valign: "middle" });
  if (pill) {
    const pw = 0.34 + pill.length * 0.12;
    s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: x + w - pw - 0.22, y: y + 0.25, w: pw, h: 0.3, rectRadius: 0.15, fill: { color: K.card2 }, line: { color: K.bd2, width: 0.5 } });
    T(s, pill, { x: x + w - pw - 0.22, y: y + 0.25, w: pw, h: 0.3, fontSize: 9, color: K.sub, align: "center", valign: "middle" });
  }
}
const big = (n, c) => path.join(A, `big_${n}_${c}.png`);
const NAV = ["项目起点", "探索过程", "研究成果", "不足与总结"];
let pageNo = 0;
function slide(cur, title, sub, srcText) {
  const s = p.addSlide({ masterName: "BG" });
  s.background = { path: path.join(A, "bg_content.png") };
  pageNo += 1;
  // 左上 logo
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 0.55, y: 0.36, w: 0.42, h: 0.42, rectRadius: 0.1, fill: { color: K.accd }, line: { color: K.acc, width: 0.75 } });
  img(s, ic("LuTrendingUp"), 0.63, 0.44, 0.26, 0.26);
  T(s, [{ text: "> ", options: { color: K.acc2 } }, { text: "ecommerce-rfm-churn", options: { color: K.acc } }, { text: "_", options: { color: K.acc2 } }],
    { x: 1.08, y: 0.36, w: 2.9, h: 0.42, fontFace: MONO, fontSize: 11, valign: "middle" });
  // 药丸导航
  const x0 = 4.3, w = 1.3;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: x0 - 0.1, y: 0.34, w: NAV.length * w + 0.2, h: 0.46, rectRadius: 0.23, fill: { color: K.card }, line: { color: K.bd, width: 0.75 } });
  NAV.forEach((t, i) => {
    if (i === cur) s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: x0 + i * w, y: 0.39, w: w - 0.06, h: 0.36, rectRadius: 0.18, fill: { color: K.acc }, line: { type: "none" } });
    T(s, t, { x: x0 + i * w, y: 0.39, w: w - 0.06, h: 0.36, fontSize: 10.5, color: i === cur ? K.ink : K.sub, align: "center", valign: "middle", bold: i === cur });
  });
  // 右上页码
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 11.85, y: 0.36, w: 0.95, h: 0.42, rectRadius: 0.21, fill: { color: K.card }, line: { color: K.bd2, width: 0.75 } });
  T(s, [{ text: String(pageNo).padStart(2, "0"), options: { color: K.fg, fontFace: NUMS } }, { text: " / " + "TT", options: { color: K.dim, fontFace: MONO } }],
    { x: 11.85, y: 0.36, w: 0.95, h: 0.42, fontSize: 10.5, align: "center", valign: "middle" });
  T(s, title, { x: 0.6, y: 1.0, w: 12.1, h: 0.52, fontSize: 22, bold: true });
  s.addShape(p.shapes.RECTANGLE, { x: 0.6, y: 0.9, w: 0.36, h: 0.045, fill: { color: K.acc2 }, line: { type: "none" } });
  if (sub) T(s, sub, { x: 0.6, y: 1.5, w: 12.1, h: 0.3, fontSize: 11.5, color: K.sub });
  if (srcText) T(s, "来源：" + srcText, { x: 0.6, y: 7.1, w: 11, h: 0.22, fontSize: 8, color: K.dim });
  return s;
}
// 图片尺寸（PNG 头）；截图一律按原比例放置，不拉伸、不裁切
const CARDS = path.join(__dirname, "cards");
const fp = (f) => (path.isAbsolute(f) ? f : fig(f));
const dims = (f) => { const b = fs.readFileSync(fp(f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
// 在 w×h 的框里按原比例放图（contain），返回实际位置
function fit(s, f, x, y, w, h, o = {}) {
  const [iw, ih] = dims(f); let ww = w, hh = w * ih / iw;
  if (hh > h) { hh = h; ww = h * iw / ih; }
  const xx = x + (w - ww) / 2, yy = o.top ? y : y + (h - hh) / 2;
  img(s, fp(f), xx, yy, ww, hh);
  return { x: xx, y: yy, w: ww, h: hh };
}
// 截图：卡片裱框，截图按原比例放进去
function shot(s, f, x, y, w, cap, o = {}) {
  const [iw, ih] = dims(f);
  const pad = 0.1, ww = w - 2 * pad; let hh = ww * ih / iw;
  if (o.maxH && hh > o.maxH) hh = o.maxH;
  const h = hh + 2 * pad + (cap ? 0.36 : 0);
  card(s, x, y, w, h, { r: 0.1, bd: o.bd });
  fit(s, f, x + pad, y + pad, ww, hh);
  if (o.tag) {
    const tw = 0.3 + o.tag.length * 0.13;
    s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: x + 0.22, y: y + 0.22, w: tw, h: 0.3, rectRadius: 0.15, fill: { color: o.tagColor || K.accd }, line: { type: "none" } });
    T(s, o.tag, { x: x + 0.22, y: y + 0.22, w: tw, h: 0.3, fontSize: 9.5, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
  }
  if (cap) T(s, cap, { x: x + 0.15, y: y + pad + hh + 0.06, w: w - 0.3, h: 0.28, fontSize: 9.5, color: K.sub, align: "center", valign: "middle" });
  return h;
}
// 半页大截图：固定大小的卡片，标题 + 截图（原比例居中）+ 一句说明
function panel(s, f, x, y, w, h, icon, title, cap, pill) {
  card(s, x, y, w, h, { r: 0.12 });
  cardHead(s, x, y, w, icon, title, pill);
  const capH = cap ? 0.5 : 0;
  fit(s, f, x + 0.2, y + 0.7, w - 0.4, h - 0.85 - capH);
  if (cap) T(s, cap, { x: x + 0.25, y: y + h - 0.12 - capH, w: w - 0.5, h: capH, fontSize: 11, color: K.sub, valign: "middle", align: "center" });
}
// 结论条
function takeaway(s, x, y, w, h, text, label = "结论", color = K.acc) {
  card(s, x, y, w, h, { fill: K.card2, bd: K.bd2, edge: false });
  s.addShape(p.shapes.RECTANGLE, { x: x + 0.01, y: y + 0.16, w: 0.06, h: h - 0.32, fill: { color }, line: { type: "none" } });
  T(s, [{ text: label + "　", options: { bold: true, color: color === K.acc ? K.acc2 : color } }, { text }], { x: x + 0.3, y, w: w - 0.5, h, fontSize: 12.5, valign: "middle" });
}
// 统计小卡
function stat(s, x, y, w, h, icon, label, val, note, color = K.fg, o = {}) {
  card(s, x, y, w, h, { glow: o.glow, top: o.top });
  iconBox(s, x + 0.22, y + 0.22, icon);
  T(s, label, { x: x + 0.66, y: y + 0.22, w: w - 0.8, h: 0.34, fontSize: 10, color: K.sub, valign: "middle" });
  T(s, val, { x: x + 0.24, y: y + 0.64, w: w - 0.4, h: 0.6, fontFace: NUML, fontSize: o.size || 28, color });
  if (note) T(s, note, { x: x + 0.24, y: y + h - 0.42, w: w - 0.4, h: 0.3, fontSize: 9.5, color: o.noteColor || K.sub });
}
// 竖向渐变柱图（手绘）
function vbars(s, data, x0, base, top, bw, gap, o = {}) {
  const max = o.max || Math.max(...data.map((d) => d[0]));
  data.forEach(([v, lab, kind], i) => {
    const x = x0 + i * gap, hgt = Math.max((base - top) * (o.log ? Math.log10(v / o.min) / Math.log10(max / o.min) : v / max), 0.04), y = base - hgt;
    const pic = kind === "hi" ? "bar_hi" : kind === "cy" ? "bar_cy" : kind === "rose" ? "bar_rose" : "bar_lo";
    if (kind === "hi" || kind === "rose") img(s, path.join(A, "beam.png"), x - 0.3, top - 0.1, bw + 0.6, base - top + 0.1);
    img(s, path.join(A, pic + ".png"), x, y, bw, hgt);
    if (kind && kind !== "lo") img(s, path.join(A, "dot.png"), x + bw / 2 - 0.12, y - 0.14, 0.24, 0.24);
    const col = kind === "hi" ? K.acc2 : kind === "cy" ? K.cy2 : kind === "rose" ? K.rose2 : K.sub;
    T(s, o.fmt ? o.fmt(v) : String(v), { x: x - 0.3, y: y - 0.36, w: bw + 0.6, h: 0.28, fontFace: NUMS, fontSize: o.fs || 11.5, color: col, align: "center" });
    if (lab) T(s, lab, { x: x - 0.35, y: base + 0.08, w: bw + 0.7, h: 0.5, fontSize: 9.5, color: K.sub, align: "center" });
  });
  s.addShape(p.shapes.LINE, { x: x0 - 0.2, y: base, w: (data.length - 1) * gap + bw + 0.4, h: 0, line: { color: K.bd2, width: 0.75 } });
}
// 横向渐变条
function hbars(s, data, x, y0, maxW, rh, gap, o = {}) {
  const max = o.max || Math.max(...data.map((d) => d[1]));
  data.forEach(([l, v, kind], i) => {
    const y = y0 + i * gap, w = Math.max(maxW * v / max, 0.05);
    T(s, l, { x: x - (o.lw || 1.6) - 0.1, y, w: o.lw || 1.6, h: rh, fontSize: 10.5, color: kind ? K.fg : K.sub, align: "right", valign: "middle" });
    s.addShape(p.shapes.ROUNDED_RECTANGLE, { x, y, w: maxW, h: rh, rectRadius: 0.06, fill: { color: "0A140F" }, line: { type: "none" } });
    img(s, path.join(A, (kind === "cy" ? "hbar_cy" : kind === "rose" ? "hbar_rose" : kind ? "hbar_hi" : "hbar_lo") + ".png"), x, y, w, rh);
    T(s, o.fmt ? o.fmt(v) : String(v), { x: x + w + 0.08, y, w: 0.9, h: rh, fontFace: NUM, fontSize: 10, color: kind === "cy" ? K.cy2 : kind === "rose" ? K.rose2 : kind ? K.acc2 : K.sub, valign: "middle" });
  });
}
const NOTES = [];
// 讲稿统一放在 notes.json（按页顺序，约 12 分钟）；缺省时用页内默认文字
const NOTE_TXT = JSON.parse(fs.readFileSync(path.join(__dirname, "notes.json"), "utf-8")).map((t) => t.replace("{NCOMMIT}", NCOMMIT));
const speaker = (i) => (i <= 9 ? "游泓柯" : "罗祺骞"); // 第 1–9 页（项目起点、探索过程）游泓柯讲，其余罗祺骞讲
const note = (s, t) => { t = NOTE_TXT[pageNo - 1] || t; s.addNotes(`【${speaker(pageNo)}】` + t); NOTES.push(t); };

// ================= 1 封面 =================
let s = p.addSlide({ masterName: "BG" }); s.background = { path: path.join(A, "bg_cover.png") }; pageNo += 1;
s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 0.55, y: 0.5, w: 0.44, h: 0.44, rectRadius: 0.1, fill: { color: K.accd }, line: { color: K.acc, width: 0.75 } });
img(s, ic("LuTrendingUp"), 0.64, 0.59, 0.26, 0.26);
T(s, "数据科学导论 · 期末课题答辩", { x: 1.12, y: 0.5, w: 6, h: 0.44, fontSize: 12, color: K.sub, valign: "middle" });
s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 0.8, y: 1.95, w: 2.75, h: 0.42, rectRadius: 0.21, fill: { color: K.card }, line: { color: K.bd2, width: 0.75 } });
img(s, ic("LuSparkles"), 1.0, 2.05, 0.22, 0.22);
T(s, "RFM · 流失预测 · 时间序列", { x: 1.3, y: 1.95, w: 2.2, h: 0.42, fontSize: 10.5, color: K.acc2, valign: "middle" });
T(s, [{ text: "> ", options: { color: K.acc2 } }, { text: "ecommerce-rfm-churn", options: { color: K.acc } }, { text: "_", options: { color: K.acc2 } }], { x: 0.8, y: 1.3, w: 4, h: 0.35, fontFace: MONO, fontSize: 13 });
s.addShape(p.shapes.RECTANGLE, { x: 0.8, y: 2.55, w: 0.7, h: 0.05, fill: { color: K.acc2 }, line: { type: "none" } });
T(s, "基于电商数据的\n用户行为分析与客群分群", { x: 0.78, y: 2.72, w: 6.3, h: 1.9, fontSize: 38, bold: true });
T(s, "从一个 GitHub 开源半成品出发，做成可在任何店铺订单表上运行的“电商运营助手”", { x: 0.8, y: 4.7, w: 6.0, h: 0.7, fontSize: 13, color: K.sub });
["罗祺骞 · 分群主线", "游泓柯 · 预测主线"].forEach((t, i) => {
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 0.8 + i * 2.25, y: 5.65, w: 2.1, h: 0.48, rectRadius: 0.24, fill: { color: K.card }, line: { color: K.bd2, width: 0.75 } });
  T(s, t, { x: 0.8 + i * 2.25, y: 5.65, w: 2.1, h: 0.48, fontSize: 11.5, align: "center", valign: "middle" });
});
T(s, "github.com/kaikkkkkktfufif/ecommerce-rfm-churn", { x: 0.8, y: 6.4, w: 6, h: 0.3, fontSize: 11, color: K.cy2, fontFace: NUM });
shot(s, path.join(CARDS, "dash.png"), 7.2, 1.55, 5.6, "本机运行的电商运营助手（第三版界面）· 英国 UCI 示例");
[["5 个", "真实数据集", K.acc2], ["0.862", "流失模型 AUC", K.cy2], ["3,179 万", "行压力测试", K.rose2]].forEach(([n, l, c], i) => {
  const x = 7.2 + i * 1.9; card(s, x, 5.55, 1.8, 0.95);
  T(s, n, { x: x + 0.2, y: 5.68, w: 1.5, h: 0.42, fontFace: NUMS, fontSize: 18, color: c });
  T(s, l, { x: x + 0.2, y: 6.1, w: 1.5, h: 0.28, fontSize: 9.5, color: K.sub });
});
note(s, "各位老师好，我们的课题是基于电商数据的用户行为分析与客群分群。我们从 GitHub 上一个开源半成品出发，最后做成了一个任何店铺上传订单表就能用的电商运营助手。下面按项目起点、探索过程、研究成果、不足与总结四部分汇报。");

// ================= 2 项目总览 =================
s = slide(0, "我们的项目：全部开源在 GitHub，代码、报告、工具和录屏都能复现", `${NCOMMIT} 次提交 · 每天同步进度 · 71 个关键数字由脚本自动核对`, "GitHub 仓库 kaikkkkkktfufif/ecommerce-rfm-churn");
shot(s, "08_GitHub_仓库首页.png", 0.6, 2.0, 6.9, "仓库首页（截图）");
card(s, 7.75, 2.0, 5.05, 3.45); cardHead(s, 7.75, 2.0, 5.05, "LuFolderGit2", "仓库里有什么", "可复现");
[["LuCode", "src/", "研究脚本 01–05：清洗、分群、跨平台、流失、时序"], ["LuLayoutDashboard", "tool/", "网页版电商运营助手 + 19 项自动测试"],
 ["LuFileSpreadsheet", "report/", "期末报告与答辩 PPT 的生成脚本"], ["LuMonitorPlay", "video/", "本机真实运行的演示录屏与剪辑脚本"]].forEach(([icn, d, t], i) => {
  const y = 2.62 + i * 0.68;
  iconBox(s, 7.97, y, icn, 0.42);
  T(s, d, { x: 8.55, y, w: 1.0, h: 0.42, fontFace: NUMS, fontSize: 12, color: K.acc2, valign: "middle" });
  T(s, t, { x: 9.45, y, w: 3.2, h: 0.42, fontSize: 10.5, color: K.fg, valign: "middle" });
});
card(s, 7.75, 5.6, 5.05, 1.35);
s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 7.95, y: 5.72, w: 1.1, h: 1.1, rectRadius: 0.08, fill: { color: "FFFFFF" }, line: { type: "none" } });
img(s, fig("12_GitHub二维码.png"), 8.0, 5.77, 1.0, 1.0);
T(s, [{ text: "扫码查看项目", options: { bold: true, breakLine: true } }, { text: "依次运行 src/01–05 即可复现报告中的全部数字；工具双击“运营报表工具.bat”启动。", options: { color: K.sub, fontSize: 10.5 } }],
  { x: 9.25, y: 5.75, w: 3.4, h: 1.1, fontSize: 12.5 });
note(s, `这是我们的 GitHub 仓库，代码、报告、工具和演示录屏都在里面，一共 ${NCOMMIT} 次提交，每天同步进度。依次运行五个研究脚本就能复现报告里的全部数字，71 个关键数字由脚本自动核对。`);

// ================= 3 起点：开源半成品 =================
s = slide(0, "起点：GitHub 上一个只做了 RFM 分群的开源半成品", "基线项目 alifialistu/RFMAnalysis-KMeans（Apache-2.0）· 一个 Jupyter notebook", "docs/参考项目.md；baseline/RFMAnalysis-OnlineRetail.ipynb");
shot(s, "08_GitHub_基线半成品项目.png", 0.6, 2.0, 4.9, "开源半成品：只有 RFM + K-Means", { tag: "起点", tagColor: "3F5F50" });
card(s, 5.75, 2.0, 7.05, 4.95); cardHead(s, 5.75, 2.0, 7.05, "LuGitBranch", "半成品 → 我们的项目", "7 个方面");
T(s, "半成品", { x: 7.3, y: 2.62, w: 2.3, h: 0.3, fontSize: 10, color: K.dim, bold: true });
T(s, "我们的项目", { x: 9.75, y: 2.62, w: 2.9, h: 0.3, fontSize: 10, color: K.acc2, bold: true });
[["数据", "1 份旧数据，约 1 年", "5 个真实数据集（英、巴、美、台、H&M）"],
 ["分群", "不取对数，99.7% 落在同一档", "对数 + 三维 K-Means，CH 1,006→4,998"],
 ["流失预测", "无", "随机森林 / XGBoost + 7 个新特征"],
 ["时间维度", "无", "季节分解、节日效应、备货预警回测"],
 ["验证", "无", "3 家外部店铺 + 3,179 万行压力测试"],
 ["落地", "一个 notebook", "网页版运营助手 + Excel 报表"],
 ["可复现", "—", "全部开源，71 个数字自动核对"]].forEach(([k, a, b], i) => {
  const y = 2.98 + i * 0.555;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 5.95, y, w: 6.65, h: 0.47, rectRadius: 0.08, fill: { color: i % 2 ? K.card : K.card2 }, line: { type: "none" } });
  T(s, k, { x: 6.1, y, w: 1.1, h: 0.47, fontSize: 10.5, bold: true, valign: "middle" });
  T(s, a, { x: 7.3, y, w: 2.35, h: 0.47, fontSize: 10, color: K.sub, valign: "middle" });
  img(s, ic("LuArrowUpRight"), 9.47, y + 0.14, 0.2, 0.2);
  T(s, b, { x: 9.75, y, w: 2.85, h: 0.47, fontSize: 10, color: K.fg, valign: "middle" });
});
note(s, "我们的起点是 GitHub 上一个开源半成品，作者 alifialistu，只有一个 notebook，用旧版 UCI 数据做 RFM 加 K-Means。它没有流失预测、没有时间维度，分群也有问题：99.7% 的客户落在同一档。右边是我们在七个方面做的扩展。");

// ================= 4 研究问题与老师意见（图标流程，少文字） =================
s = slide(1, "出发点：三个运营痛点 + 中期老师的三点意见", null, "中期答辩方案；老师反馈（录音 2026-10-16）");
T(s, [{ text: "痛点", options: { color: K.fg, bold: true } }, { text: "  →  研究问题  →  方法", options: { color: K.sub } }], { x: 0.6, y: 1.55, w: 6, h: 0.3, fontSize: 11 });
[["LuUsers", "6EE7B7", "营销平均撒网", "客户分哪几类？", "RFM + K-Means 分群", K.acc, K.acc2],
 ["LuTriangleAlert", "FDA4AF", "客户走了才发现", "谁可能流失？", "随机森林 / XGBoost", K.rose, K.rose2],
 ["LuPackage", "67E8F9", "备货靠经验", "什么时候卖得多？", "季节分解 + Holt-Winters", K.cy, K.cy2]].forEach(([n, hex, pain, q, m, c, cl], i) => {
  const x = 0.6 + i * 4.12, w = 3.95, y = 1.95, h = 2.5;
  card(s, x, y, w, h, { top: c });
  s.addShape(p.shapes.OVAL, { x: x + 0.28, y: y + 0.3, w: 0.92, h: 0.92, fill: { color: K.card2 }, line: { color: c, width: 1.25 } });
  img(s, big(n, hex), x + 0.47, y + 0.49, 0.54, 0.54);
  T(s, "痛点", { x: x + 1.42, y: y + 0.34, w: 2.3, h: 0.28, fontSize: 9.5, color: K.dim });
  T(s, pain, { x: x + 1.42, y: y + 0.62, w: 2.4, h: 0.5, fontSize: 17, bold: true });
  img(s, big("LuArrowDown", "4F7562"), x + w / 2 - 0.12, y + 1.3, 0.24, 0.24);
  T(s, q, { x: x + 0.2, y: y + 1.5, w: w - 0.4, h: 0.4, fontSize: 15, bold: true, color: cl, align: "center", valign: "middle" });
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: x + 0.45, y: y + 1.97, w: w - 0.9, h: 0.36, rectRadius: 0.18, fill: { color: K.card2 }, line: { color: K.bd2, width: 0.6 } });
  T(s, m, { x: x + 0.45, y: y + 1.97, w: w - 0.9, h: 0.36, fontSize: 10.5, color: K.fg, align: "center", valign: "middle" });
});
// 老师意见 → 我们的回应（数字说话）
card(s, 0.6, 4.65, 2.55, 2.3, { glow: true });
s.addShape(p.shapes.OVAL, { x: 1.38, y: 4.9, w: 1.0, h: 1.0, fill: { color: K.card2 }, line: { color: K.acc2, width: 1.25 } });
img(s, big("LuGraduationCap", "A3E635"), 1.58, 5.1, 0.6, 0.6);
T(s, "中期老师意见", { x: 0.6, y: 6.05, w: 2.55, h: 0.36, fontSize: 14, bold: true, align: "center" });
T(s, "三点 → 期末逐条回应", { x: 0.6, y: 6.42, w: 2.55, h: 0.3, fontSize: 9.5, color: K.sub, align: "center" });
[["数据集太单一", "5 个", "真实数据集 · 英德法澳四国对比"],
 ["别只用常用模型与特征", "+7 个", "行为特征 · 以开源项目为基线对比"],
 ["要加时间维度和时序模型", "45 次", "备货预警回测 · Holt-Winters / SARIMA"]].forEach(([qt, v, d], i) => {
  const x = 3.3 + i * 3.2, w = 3.05, y = 4.65;
  card(s, x, y, w, 2.3);
  img(s, big("LuQuote", "FDA4AF"), x + 0.22, y + 0.24, 0.28, 0.28);
  T(s, qt, { x: x + 0.6, y: y + 0.2, w: w - 0.75, h: 0.36, fontSize: 12, bold: true, color: K.rose2, valign: "middle" });
  s.addShape(p.shapes.LINE, { x: x + 0.22, y: y + 0.72, w: w - 0.44, h: 0, line: { color: K.bd, width: 0.75, dashType: "dash" } });
  img(s, big("LuCircleCheck", "A3E635"), x + 0.22, y + 0.98, 0.3, 0.3);
  T(s, v, { x: x + 0.62, y: y + 0.86, w: w - 0.8, h: 0.6, fontFace: NUML, fontSize: 28, color: K.acc2, valign: "middle" });
  T(s, d, { x: x + 0.22, y: y + 1.55, w: w - 0.4, h: 0.55, fontSize: 10, color: K.sub });
});
note(s, "");

// ================= 5 探索①：数据（时间跨度 + 客户规模） =================
s = slide(1, "探索①　数据：5 个真实公开数据集，分别承担主分析、外部验证和规模测试", null, "docs/数据说明.md；outputs/tables/hm_scale_test.json");
card(s, 0.6, 1.95, 7.55, 5.0); cardHead(s, 0.6, 1.95, 7.55, "LuCalendar", "各数据集的时间跨度", "1997–2020");
const GX0 = 3.05, GX1 = 6.85, Y0 = 1996, Y1 = 2021, gx = (yr) => GX0 + (yr - Y0) / (Y1 - Y0) * (GX1 - GX0);
[2000, 2005, 2010, 2015, 2020].forEach((yr) => {
  s.addShape(p.shapes.LINE, { x: gx(yr), y: 2.7, w: 0, h: 3.55, line: { color: K.bd, width: 0.5, dashType: "dash" } });
  T(s, String(yr), { x: gx(yr) - 0.4, y: 6.3, w: 0.8, h: 0.26, fontFace: NUMS, fontSize: 9.5, color: K.dim, align: "center" });
});
const ROLE = { 主分析: [K.acc, K.acc2], 外部验证: [K.cy, K.cy2], 规模测试: [K.rose, K.rose2] };
[["美国 CDNOW", "唱片网店", "外部验证", 1997.0, 1998.5, "1997–1998"],
 ["台湾 Ta Feng", "超市", "外部验证", 2000.85, 2001.15, "2000–2001"],
 ["英国 UCI", "礼品批发", "主分析", 2009.92, 2011.95, "2009–2011"],
 ["巴西 Olist", "电商平台", "主分析", 2016.7, 2018.75, "2016–2018"],
 ["H&M", "服装零售", "规模测试", 2018.7, 2020.7, "2018–2020"]].forEach(([n, kind, role, a, b, lab], i) => {
  const y = 2.78 + i * 0.7, [c, cl] = ROLE[role];
  T(s, n, { x: 0.85, y, w: 2.1, h: 0.3, fontSize: 12, bold: true });
  T(s, [{ text: role, options: { color: cl } }, { text: " · " + kind, options: { color: K.dim } }], { x: 0.85, y: y + 0.3, w: 2.2, h: 0.26, fontSize: 9 });
  const x = gx(a), w = Math.max(gx(b) - x, 0.12);
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x, y: y + 0.12, w, h: 0.32, rectRadius: 0.08, fill: { color: c }, line: { type: "none" } });
  T(s, lab, { x: x + w + 0.08, y: y + 0.12, w: 1.1, h: 0.32, fontFace: NUMS, fontSize: 9.5, color: K.sub, valign: "middle" });
});
Object.entries(ROLE).forEach(([r, [c]], i) => {
  const x = 0.85 + i * 1.6;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x, y: 6.62, w: 0.26, h: 0.14, rectRadius: 0.07, fill: { color: c }, line: { type: "none" } });
  T(s, r, { x: x + 0.34, y: 6.55, w: 1.2, h: 0.28, fontSize: 9.5, color: K.sub, valign: "middle" });
});
card(s, 8.35, 1.95, 4.45, 5.0); cardHead(s, 8.35, 1.95, 4.45, "LuUsers", "客户数（对数刻度）", "实测");
s.addChart(p.charts.BAR, [{ name: "客户数", labels: ["英国 UCI", "巴西 Olist", "美国 CDNOW", "台湾 Ta Feng", "H&M"], values: [5860, 93358, 23502, 32266, HM.customers] }], { valAxisMaxVal: 20000000, valAxisMinVal: 1000,
  x: 8.45, y: 2.6, w: 4.25, h: 3.45, barDir: "bar", barGapWidthPct: 45, catAxisOrientation: "maxMin",
  chartColors: [K.acc, K.acc, K.cy, K.cy, K.rose], valAxisLogScaleBase: 10, valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
  catAxisLabelColor: K.sub, catAxisLabelFontSize: 10, catAxisLabelFontFace: YH, catAxisLineShow: false,
  showValue: true, dataLabelPosition: "outEnd", dataLabelColor: K.fg, dataLabelFontSize: 10, dataLabelFontFace: "Consolas", dataLabelFormatCode: "#,##0", showLegend: false });
T(s, [{ text: "英国 UCI：", options: { color: K.acc2, bold: true } }, { text: "106.7 万行 → 清洗后 77.3 万行" , options: { breakLine: true } },
  { text: "H&M：", options: { color: K.rose2, bold: true } }, { text: `${fmtN(HM.rows)} 行` }], { x: 8.6, y: 6.1, w: 4.1, h: 0.75, fontSize: 10, color: K.fg });
note(s, "");

// ================= 6 探索②：方法改进 =================
s = slide(1, "探索②　方法：先修好半成品的分群，再修正数据清洗，结果才可信", "基线：会员等级只看 M · 改进：对数变换 + 三维 K-Means（K=4）", "outputs/tables/02b_基线vs改进.csv；期末报告 3.1 节");
card(s, 0.6, 2.0, 7.3, 4.95); cardHead(s, 0.6, 2.0, 7.3, "LuChartColumn", "客户落在各群的比例（%）", "基线 vs 改进");
T(s, "基线：会员等级", { x: 0.95, y: 2.65, w: 2.6, h: 0.3, fontSize: 10.5, color: K.sub });
vbars(s, [[99.7, "Bronze", "rose"], [0.3, "Silver", "lo"], [0.0, "Gold", "lo"]], 1.0, 6.25, 3.3, 0.55, 0.85, { max: 100, fmt: (v) => v.toFixed(1) + "%", fs: 10.5 });
s.addShape(p.shapes.LINE, { x: 3.75, y: 2.75, w: 0, h: 3.9, line: { color: K.bd2, width: 0.75, dashType: "dash" } });
T(s, "改进：对数 + 三维 K-Means", { x: 4.05, y: 2.65, w: 3.6, h: 0.3, fontSize: 10.5, color: K.acc2 });
vbars(s, [[33.7, "沉睡", "lo"], [25.2, "流失风险", "lo"], [21.1, "新客户", "lo"], [20.1, "高价值", "hi"]], 4.1, 6.25, 3.3, 0.5, 0.88, { max: 100, fmt: (v) => v.toFixed(1) + "%", fs: 10.5 });
card(s, 8.1, 2.0, 4.7, 2.35); cardHead(s, 8.1, 2.0, 4.7, "LuScale", "聚类指标", "CH 越大越好");
[["RFM 总分（6 组）", "1,006", "最大群 56.7%", false], ["会员等级（3 档）", "94", "最大群 99.7%", false], ["改进（4 群）", "4,998", "最大群 33.7%", true]].forEach(([l, v, n, hi], i) => {
  const y = 2.62 + i * 0.52;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 8.3, y, w: 4.3, h: 0.44, rectRadius: 0.08, fill: { color: hi ? K.cardL : K.card2 }, line: { color: hi ? K.acc : K.bd, width: 0.6 } });
  T(s, l, { x: 8.45, y, w: 1.9, h: 0.44, fontSize: 10, color: hi ? K.fg : K.sub, valign: "middle" });
  T(s, n, { x: 10.3, y, w: 1.3, h: 0.44, fontSize: 9, color: K.dim, valign: "middle" });
  T(s, v, { x: 11.4, y, w: 1.05, h: 0.44, fontFace: NUMS, fontSize: 13, color: hi ? K.acc2 : K.fg, align: "right", valign: "middle" });
});
card(s, 8.1, 4.5, 4.7, 2.45); cardHead(s, 8.1, 4.5, 4.7, "LuWrench", "我们修正的四个问题");
T(s, [{ text: "① 不取对数：", options: { bold: true } }, { text: "极端大客户把分档拉偏", options: { breakLine: true } },
  { text: "② F 按行数算：", options: { bold: true } }, { text: "一单多件被当成多次购买", options: { breakLine: true } },
  { text: "③ 肘部法纳入客户编号：", options: { bold: true } }, { text: "编号被当成特征", options: { breakLine: true } },
  { text: "④ 被取消的原订单没删：", options: { bold: true, color: K.rose2 } }, { text: "造成虚假销量峰值，一一抵消 6,091 行" }],
  { x: 8.32, y: 5.08, w: 4.35, h: 1.8, fontSize: 10.5, paraSpaceAfter: 3 });
note(s, "方法上，我们先复现半成品：它的会员等级把 99.7% 的客户放在同一档，等于没分。我们修正了不取对数、F 按行数算、肘部法把客户编号当特征三个问题，改成对数变换加三维 K-Means，四个群规模均衡，CH 指数从 1006 提到 4998。另外在时间序列里发现异常峰值，原因是被取消的原订单没删，我们一一抵消了 6091 行，全部结果重算。");

// ================= 7 探索③：十轮迭代（四阶段时间轴） =================
s = slide(1, "探索③　十轮迭代：结果正确 → 方法通用 → 结论可信 → 工具可用", "每一轮都由真实使用中暴露的问题触发", "期末报告 8.4 节（主要迭代与遗留缺陷）；GitHub 提交记录");
const PH = [["结果正确", "LuBadgeCheck", "6EE7B7", K.acc, K.acc2, 2.75, ["基线复现", "清洗修正"], "4,998", "CH 指数（基线 1,006）", "抵消取消单 6,091 行"],
  ["方法通用", "LuWrench", "67E8F9", K.cy, K.cy2, 2.75, ["字段识别", "外部验证"], "13 项", "格式兼容测试通过", "外部店铺不改代码"],
  ["结论可信", "LuFlaskConical", "FBBF24", K.amber, K.amber, 2.3, ["A/B 检验"], "p=0.236", "A/A 检验没有误报", "A/B 工具可用"],
  ["工具可用", "LuRocket", "FDA4AF", K.rose, K.rose2, 4.0, ["桌面版", "网页版", "千万级提速", "模型分析", "第三版界面"], "约 6 分钟", "3,179 万行全流程", "看板给出结论依据"]];
s.addShape(p.shapes.LINE, { x: 0.75, y: 3.68, w: 11.9, h: 0, line: { color: K.bd2, width: 1.5 } });
img(s, path.join(A, "edge.png"), 0.75, 3.66, 11.9, 0.04);
let px = 0.6, nodeNo = 0;
PH.forEach(([t, icn, hex, c, cl, w, nodes, v, l, d], i) => {
  // 阶段头
  card(s, px, 1.95, w, 0.98, { top: c, edge: false });
  img(s, big(icn, hex), px + 0.22, 2.18, 0.52, 0.52);
  T(s, `阶段 ${i + 1}`, { x: px + 0.88, y: 2.12, w: w - 1, h: 0.26, fontSize: 9, color: K.dim });
  T(s, t, { x: px + 0.88, y: 2.36, w: w - 1, h: 0.42, fontSize: 16, bold: true, color: cl });
  // 节点
  nodes.forEach((nm, k) => {
    nodeNo += 1;
    const cx = px + w * (k + 0.5) / nodes.length, last = nodeNo === 10;
    if (last) img(s, path.join(A, "dot.png"), cx - 0.5, 3.18, 1.0, 1.0);
    s.addShape(p.shapes.OVAL, { x: cx - 0.29, y: 3.39, w: 0.58, h: 0.58, fill: { color: last ? c : K.card2 }, line: { color: c, width: 1.5 } });
    T(s, String(nodeNo), { x: cx - 0.29, y: 3.39, w: 0.58, h: 0.58, fontFace: NUMS, fontSize: 13, bold: true, color: last ? K.ink : cl, align: "center", valign: "middle" });
    T(s, nm, { x: cx - w / nodes.length / 2, y: 4.08, w: w / nodes.length, h: 0.5, fontSize: 10.5, color: last ? K.fg : K.sub, bold: last, align: "center" });
  });
  // 关键效果
  card(s, px, 4.75, w, 2.2, { glow: i === 3 });
  T(s, "效果", { x: px + 0.25, y: 4.95, w: 1, h: 0.26, fontSize: 9, color: K.dim });
  T(s, v, { x: px + 0.22, y: 5.22, w: w - 0.3, h: 0.66, fontFace: NUML, fontSize: v.length > 6 ? 24 : 28, color: cl, valign: "middle" });
  T(s, l, { x: px + 0.25, y: 5.92, w: w - 0.4, h: 0.32, fontSize: 11, color: K.fg });
  T(s, d, { x: px + 0.25, y: 6.27, w: w - 0.4, h: 0.3, fontSize: 9.5, color: K.sub });
  px += w + 0.13;
});
note(s, "");

// ================= 8 分工与统筹 =================
s = slide(1, "分工与统筹：两条主线并行，七天计划 + 三天缓冲，每天提交同步", `${NCOMMIT} 次提交 · 每完成一天：汇报 → 提交 GitHub → 再继续`, "CLAUDE.md 第 6 节七天计划；GitHub 提交记录（git log）");
const OWN = { 两人: [K.amber, K.amber], 罗祺骞: [K.acc, K.acc2], 游泓柯: [K.cy, K.cy2] };
card(s, 0.6, 1.95, 12.2, 2.05); cardHead(s, 0.6, 1.95, 12.2, "LuCalendar", "七天计划 + 缓冲日");
Object.entries(OWN).forEach(([o, [c]], i) => {
  const x = 9.3 + i * 1.15;
  s.addShape(p.shapes.OVAL, { x, y: 2.24, w: 0.16, h: 0.16, fill: { color: c }, line: { type: "none" } });
  T(s, o, { x: x + 0.22, y: 2.17, w: 0.9, h: 0.3, fontSize: 9.5, color: K.sub, valign: "middle" });
});
const PLAN = [["Day 1", "11/25", "环境 · 数据清洗", "两人"], ["Day 2", "11/26", "RFM + K-Means", "罗祺骞"], ["Day 3", "11/27", "跨平台对比", "罗祺骞"], ["Day 4", "11/28", "流失预测模型", "游泓柯"],
  ["Day 5", "11/29", "时间序列", "游泓柯"], ["Day 6", "11/30", "整合 · 写报告", "两人"], ["Day 7", "12/1", "检查定稿", "两人"], ["缓冲", "12/2–4", "工具 · 扩展 · 提交", "两人"]];
s.addShape(p.shapes.LINE, { x: 1.2, y: 3.13, w: 11.0, h: 0, line: { color: K.bd2, width: 1.25 } });
PLAN.forEach(([d, dt, t, o], i) => {
  const cx = 1.35 + i * 1.53, [c, cl] = OWN[o];
  T(s, [{ text: d, options: { color: K.fg, bold: true } }, { text: "  " + dt, options: { color: K.dim } }], { x: cx - 0.75, y: 2.66, w: 1.5, h: 0.3, fontFace: NUMS, fontSize: 10, align: "center" });
  s.addShape(p.shapes.OVAL, { x: cx - 0.11, y: 3.02, w: 0.22, h: 0.22, fill: { color: c }, line: { color: K.bg, width: 1.5 } });
  T(s, t, { x: cx - 0.76, y: 3.32, w: 1.52, h: 0.55, fontSize: 10.5, color: cl, align: "center" });
});
[["罗祺骞", "分群主线", "6EE7B7", K.acc, K.acc2, ["数据预处理", "RFM 指标", "K-Means 调参", "跨平台对比"]],
 ["游泓柯", "预测主线", "67E8F9", K.cy, K.cy2, ["特征工程", "流失模型", "时间序列", "可视化与策略"]]].forEach(([n, r, hex, c, cl, chips], i) => {
  const x = 0.6 + i * 4.1, y = 4.15, w = 3.95;
  card(s, x, y, w, 2.8, { top: c });
  s.addShape(p.shapes.OVAL, { x: x + 0.28, y: y + 0.3, w: 0.9, h: 0.9, fill: { color: K.card2 }, line: { color: c, width: 1.25 } });
  img(s, big("LuUserRound", hex), x + 0.46, y + 0.48, 0.54, 0.54);
  T(s, n, { x: x + 1.4, y: y + 0.32, w: 2.4, h: 0.45, fontSize: 19, bold: true });
  T(s, r, { x: x + 1.4, y: y + 0.8, w: 2.4, h: 0.32, fontSize: 11.5, color: cl });
  chips.forEach((t, k) => {
    const cx = x + 0.28 + (k % 2) * 1.73, cy = y + 1.45 + Math.floor(k / 2) * 0.58;
    s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: cx, y: cy, w: 1.6, h: 0.44, rectRadius: 0.1, fill: { color: K.card2 }, line: { color: K.bd2, width: 0.6 } });
    T(s, t, { x: cx, y: cy, w: 1.6, h: 0.44, fontSize: 10.5, align: "center", valign: "middle" });
  });
});
const CM = {}; execSync("git log --format=%ad --date=short", { cwd: ROOT, encoding: "utf-8" }).trim().split("\n").forEach((d) => (CM[d] = (CM[d] || 0) + 1));
const CMD = Object.keys(CM).sort();
card(s, 8.8, 4.15, 4.0, 2.8); cardHead(s, 8.8, 4.15, 4.0, "LuGithub", "每日 GitHub 提交", `${NCOMMIT} 次`);
s.addChart(p.charts.BAR, [{ name: "提交", labels: CMD.map((d) => `${+d.slice(5, 7)}/${+d.slice(8)}`), values: CMD.map((d) => CM[d]) }], {
  x: 8.9, y: 4.75, w: 3.8, h: 2.1, barDir: "col", barGapWidthPct: 40, chartColors: [K.acc2], valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
  catAxisLabelColor: K.sub, catAxisLabelFontSize: 8, catAxisLabelFontFace: "Consolas", catAxisLineShow: false,
  showValue: true, dataLabelPosition: "outEnd", dataLabelColor: K.fg, dataLabelFontSize: 8, dataLabelFontFace: "Consolas", showLegend: false });
note(s, "");

// ================= 8 探索④：界面演进 =================
s = slide(1, "探索④　界面三个版本：从桌面窗口，到网页看板，再到暗色仪表盘", "同一套分析，越来越容易被运营人员使用和看懂", "本机运行截图；期末报告 8.4 节");
[["06_运营报表工具_双击版.png", "第一版", "桌面窗口：能用，但布局拥挤，结果只能看 Excel", "3F5F50"],
 ["07_网页版_运营看板.png", "第二版", "网页看板：拖入订单表，三步得到交互式看板", "0E7490"],
 [path.join(CARDS, "dash.png"), "第三版", "暗色仪表盘：功能不变，重点数字与图表更醒目", K.acc]].forEach(([f, tag, d, c], i) => {
  const x = 0.6 + i * 4.12, w = 3.95;
  card(s, x, 2.0, w, 4.95, { glow: i === 2, bd: i === 2 ? K.acc : K.bd });
  fit(s, f, x + 0.15, 2.15, w - 0.3, 3.55);
  const tw = 0.95;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: x + 0.3, y: 2.3, w: tw, h: 0.32, rectRadius: 0.16, fill: { color: c }, line: { type: "none" } });
  T(s, tag, { x: x + 0.3, y: 2.3, w: tw, h: 0.32, fontSize: 10, bold: true, color: c === K.acc ? K.ink : "FFFFFF", align: "center", valign: "middle" });
  T(s, d, { x: x + 0.25, y: 5.88, w: w - 0.5, h: 0.9, fontSize: 11.5, color: i === 2 ? K.fg : K.sub, valign: "middle" });
  if (i < 2) img(s, ic("LuArrowUpRight"), x + w - 0.05, 4.0, 0.22, 0.22);
});
note(s, "界面也迭代了三版。第一版是桌面窗口，能用但拥挤；第二版重构为网页看板；第三版也就是现在的版本，改成暗色仪表盘风格，功能和计算结果完全不变，但关键数字和图表更醒目。");

// ================= 9 成果①：客群 =================
s = slide(2, "成果①　四分之一的英国客户处于流失风险：曾经买得多，但已半年没再买", "英国 UCI · 5,860 位客户 · 对数标准化后三维 K-Means 分 4 群（数值为中位数）", "outputs/tables/02_UCI客群画像.csv");
card(s, 0.6, 2.0, 3.6, 4.95); cardHead(s, 0.6, 2.0, 3.6, "LuUsers", "客群概览", "4 群");
[["LuCrown", "高价值活跃客户", "1,175 人", "20.1%", K.acc2], ["LuTriangleAlert", "流失风险客户", "1,474 人", "25.2%", K.rose2],
 ["LuSparkles", "新客户 / 潜力客户", "1,237 人", "21.1%", K.cy2], ["LuMoon", "沉睡低价值客户", "1,974 人", "33.7%", K.sub]].forEach(([icn, l, v, t, c], i) => {
  const y = 2.62 + i * 1.07;
  card(s, 0.78, y, 3.24, 0.92, { fill: K.card2, edge: false });
  iconBox(s, 0.96, y + 0.24, icn, 0.44);
  T(s, l, { x: 1.55, y: y + 0.14, w: 2.3, h: 0.28, fontSize: 10, color: K.sub });
  T(s, v, { x: 1.55, y: y + 0.44, w: 1.6, h: 0.38, fontFace: NUMS, fontSize: 16 });
  T(s, t, { x: 2.95, y: y + 0.44, w: 0.95, h: 0.38, fontFace: NUMS, fontSize: 13, color: c, align: "right" });
});
card(s, 4.4, 2.0, 5.1, 4.95); cardHead(s, 4.4, 2.0, 5.1, "LuChartColumn", "消费金额中位数（£，对数刻度）", "流失风险排第二");
vbars(s, [[5005, "高价值活跃", "hi"], [1449, "流失风险", "rose"], [725, "新客户", "cy"], [269, "沉睡低价值", "lo"]], 4.85, 6.25, 3.15, 0.72, 1.15,
  { log: true, min: 120, max: 5005, fmt: (v) => "£" + fmtN(v) });
card(s, 9.7, 2.0, 3.1, 2.4, { glow: true }); cardHead(s, 9.7, 2.0, 3.1, "LuClock", "流失风险客户");
T(s, [{ text: "184", options: { fontFace: NUML, fontSize: 40, color: K.rose2 } }, { text: " 天", options: { fontSize: 14, color: K.sub } }], { x: 9.95, y: 2.65, w: 2.7, h: 0.8 });
T(s, "距上次购买（中位数）；消费是新客户的 2 倍", { x: 9.95, y: 3.55, w: 2.65, h: 0.7, fontSize: 10.5, color: K.sub });
card(s, 9.7, 4.55, 3.1, 2.4); cardHead(s, 9.7, 4.55, 3.1, "LuTarget", "运营启示");
T(s, "挽回资源优先投给这 1,474 人：他们曾经买得多，召回价值最高；沉睡客户只做低成本群发。", { x: 9.95, y: 5.15, w: 2.65, h: 1.7, fontSize: 11.5, lineSpacingMultiple: 1.15 });
note(s, "研究成果第一部分是客群。英国 5860 个客户分成四群，其中四分之一是流失风险客户：中位数已经 184 天没买，但消费是新客户的两倍，所以挽回资源应该优先投给这 1474 人。");

// ================= 10 成果②：平台差异 =================
s = slide(2, "成果②　平台差异远大于国家差异：英国以反复购买为主，巴西 97% 的用户只买一次", "同一套方法用在英国 UCI（批发）与巴西 Olist（零售平台）", "outputs/tables/03_跨平台购买次数分布.csv、03_跨平台对比.csv、02_四国客群占比.csv");
card(s, 0.6, 2.0, 7.6, 4.95); cardHead(s, 0.6, 2.0, 7.6, "LuChartColumn", "用户按购买次数的分布（%）", "UCI vs Olist");
[["英国 UCI", "bar_hi"], ["巴西 Olist", "bar_cy"]].forEach(([t, b], i) => {
  img(s, path.join(A, b + ".png"), 5.2 + i * 1.45, 2.72, 0.16, 0.16); T(s, t, { x: 5.42 + i * 1.45, y: 2.65, w: 1.2, h: 0.3, fontSize: 9.5, color: K.sub });
});
(() => {
  const cats = ["1 次", "2 次", "3–4 次", "5–9 次", "10 次以上"], uk = [27.6, 16.2, 19.6, 20.1, 16.5], br = [97.0, 2.8, 0.2, 0.0, 0.0];
  const base = 6.3, top = 3.3, bw = 0.5;
  cats.forEach((c, i) => {
    const x = 1.05 + i * 1.42;
    [[uk[i], "bar_hi", K.acc2], [br[i], "bar_cy", K.cy2]].forEach(([v, b, col], j) => {
      const h = Math.max((base - top) * v / 100, 0.03), xx = x + j * (bw + 0.06);
      img(s, path.join(A, b + ".png"), xx, base - h, bw, h);
      T(s, v.toFixed(1), { x: xx - 0.2, y: base - h - 0.3, w: bw + 0.4, h: 0.26, fontFace: NUM, fontSize: 9.5, color: col, align: "center" });
    });
    T(s, c, { x: x - 0.2, y: base + 0.08, w: 1.45, h: 0.3, fontSize: 10, color: K.sub, align: "center" });
  });
  s.addShape(p.shapes.LINE, { x: 0.85, y: base, w: 7.1, h: 0, line: { color: K.bd2, width: 0.75 } });
})();
stat(s, 8.4, 2.0, 2.1, 1.55, "LuRepeat".replace("LuRepeat", "LuHistory"), "复购率 · 英国", "72.4%", "买过 ≥ 2 次", K.acc2);
stat(s, 10.7, 2.0, 2.1, 1.55, "LuHistory", "复购率 · 巴西", "3.0%", "买过 ≥ 2 次", K.cy2);
card(s, 8.4, 3.7, 4.4, 3.25); cardHead(s, 8.4, 3.7, 4.4, "LuGlobe", "国家之间差异较小");
T(s, [{ text: "英德法澳：", options: { bold: true } }, { text: "法国高价值客户最多（31.6%），德国沉睡客户最少（17.0%）；德、法各约 100 人，仅供参考。", options: { breakLine: true } },
  { text: "巴西四州：", options: { bold: true } }, { text: "复购率都在 2.9%–3.3%。", options: { breakLine: true } },
  { text: "启示：", options: { bold: true, color: K.acc2 } }, { text: "复购高的店重在留住老客；复购低的店重在促成第二单。" }],
  { x: 8.62, y: 4.3, w: 4.0, h: 2.55, fontSize: 10.5, paraSpaceAfter: 5 });
note(s, "第二，跨平台对比。英国 72.4% 的客户买过两次以上，巴西只有 3%，97% 的人只买一次；而英德法澳四国之间、巴西四个州之间差别都不大。所以平台类型比国家更决定运营重点。");

// ================= 11 成果③：流失预测 =================
s = slide(2, "成果③　流失模型把挽回资源集中到真正会流失的客户：前 20% 中 94.9% 确实流失", "随机森林 · 特征窗口截至 2011-06-09，之后 90 天没买记为流失 · 测试集 992 人", "outputs/tables/04_模型结果.csv、04_特征重要性.csv");
stat(s, 0.6, 2.0, 2.65, 1.75, "LuShieldCheck", "ROC-AUC（随机森林）", "0.862", "+0.014 vs 只用 RFM", K.fg, { noteColor: K.up });
stat(s, 3.4, 2.0, 2.65, 1.75, "LuTarget", "风险最高 20% 的流失率", "94.9%", "测试集整体 68.0%", K.acc2, { glow: true, noteColor: K.up });
stat(s, 6.2, 2.0, 2.65, 1.75, "LuUsers", "流失客户被找出", "550 / 675", "召回率 81.5%", K.cy2, { noteColor: K.up });
card(s, 0.6, 3.9, 8.25, 3.05); cardHead(s, 0.6, 3.9, 8.25, "LuChartColumn", "特征重要性（随机森林 · 前 6）", "新特征第一");
hbars(s, [["复购率（新）", 0.1997, true], ["R 最近购买", 0.1858], ["M 消费金额", 0.1453], ["平均购买间隔（新）", 0.1079, "cy"], ["F 购买次数", 0.0861], ["商品种类数（新）", 0.0817, "cy"]],
  2.55, 4.5, 5.3, 0.32, 0.39, { lw: 1.75, max: 0.2, fmt: (v) => v.toFixed(3) });
card(s, 9.05, 2.0, 3.75, 4.95); cardHead(s, 9.05, 2.0, 3.75, "LuBrain", "四个模型对比", "AUC");
[["随机森林 · RFM + 7 新特征", "0.862", true], ["XGBoost · 只用 RFM", "0.848"], ["随机森林 · 只用 RFM", "0.848"], ["XGBoost · RFM + 7 新特征", "0.847"]].forEach(([l, v, hi], i) => {
  const y = 2.62 + i * 0.62;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 9.25, y, w: 3.35, h: 0.5, rectRadius: 0.1, fill: { color: hi ? K.cardL : K.card2 }, line: { color: hi ? K.bd2 : K.bd, width: 0.6 } });
  if (hi) s.addShape(p.shapes.RECTANGLE, { x: 9.25, y: y + 0.1, w: 0.05, h: 0.3, fill: { color: K.acc }, line: { type: "none" } });
  T(s, l, { x: 9.42, y, w: 2.4, h: 0.5, fontSize: 9.5, color: hi ? K.fg : K.sub, valign: "middle" });
  T(s, v, { x: 11.6, y, w: 0.85, h: 0.5, fontFace: NUMS, fontSize: 13, color: hi ? K.acc2 : K.fg, align: "right", valign: "middle" });
});
T(s, [{ text: "怎么理解 AUC：", options: { bold: true, color: K.acc2, breakLine: true } }, { text: "随机取一个流失客户和一个留存客户，模型有 86% 的概率给前者更高的风险分。", options: { breakLine: true } },
  { text: "注意：", options: { bold: true, color: K.amber } }, { text: "这是离线测试结果，不等于真实挽回效果。" }],
  { x: 9.27, y: 5.18, w: 3.35, h: 1.7, fontSize: 10, color: K.sub, paraSpaceAfter: 4 });
note(s, "第三，流失预测。随机森林加上我们新增的 7 个行为特征，AUC 0.862；模型评分最高的 20% 客户里，94.9% 真的在 90 天内流失。最重要的信号是我们新加的复购率，而不只是多久没来。这是离线测试，不等于真实挽回效果。");

// ================= 12 成果④：时间规律（原生图表） =================
const csv = (f) => { const [h, ...rows] = fs.readFileSync(path.join(ROOT, "outputs", "tables", f), "utf-8").replace(String.fromCharCode(0xfeff), "").trim().split(String.fromCharCode(10)).map((l) => l.trim()).map((l) => (l.match(/("[^"]*"|[^,]*)(,|$)/g) || []).filter((c, k, a) => k < a.length - 1 || c !== "").map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "")));
  return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]]))); };
const HOL = csv("05_节日效应.csv"), hol = (ev) => +HOL.find((r) => r["事件"] === ev)["比前 30 天高%"];
s = slide(2, "成果④　英国旺季在 9–11 月（批发商提前进货），巴西由黑色星期五驱动", "英国 UCI 月销售额 · 节日期间营业日日均与前 30 天对比", "data/cleaned/uci_clean.csv（assets.py 汇总）；outputs/tables/05_节日效应.csv");
card(s, 0.6, 1.95, 7.1, 5.0); cardHead(s, 0.6, 1.95, 7.1, "LuChartColumn", "英国 UCI 月销售额（千英镑）", "2010 vs 2011");
const MON = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月"];
const V10 = [540, 494, 671, 584, 584, 616, 577, 580, 798, 1003, 1151], V11 = [463, 443, 587, 455, 667, 651, 592, 635, 940, 1002, 1142]; // assets.py 由 uci_clean.csv 汇总
s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 5.68, y: 2.72, w: 1.85, h: 3.5, rectRadius: 0.08, fill: { color: K.acc, transparency: 90 }, line: { color: K.acc, width: 0.5, dashType: "dash" } });
T(s, "旺季 9–11 月", { x: 5.68, y: 2.75, w: 1.85, h: 0.3, fontSize: 10, bold: true, color: K.acc2, align: "center" });
s.addChart(p.charts.BAR, [{ name: "2010 年", labels: MON, values: V10 }, { name: "2011 年", labels: MON, values: V11 }], {
  x: 0.7, y: 2.6, w: 6.9, h: 4.25, barDir: "col", barGapWidthPct: 35, barOverlapPct: -5, chartColors: ["2B5D47", K.acc2],
  valAxisMinVal: 0, valAxisMaxVal: 1300, valAxisMajorUnit: 300, valAxisLabelColor: K.dim, valAxisLabelFontSize: 9, valAxisLabelFontFace: "Consolas", valAxisLineShow: false,
  valGridLine: { color: "1C3326", size: 0.5 }, catGridLine: { style: "none" }, catAxisLabelColor: K.sub, catAxisLabelFontSize: 10, catAxisLabelFontFace: YH, catAxisLineShow: false,
  showLegend: true, legendPos: "b", legendColor: K.sub, legendFontSize: 10, legendFontFace: YH });
card(s, 7.9, 1.95, 4.9, 3.35); cardHead(s, 7.9, 1.95, 4.9, "LuCalendar", "英国：节日期间比前 30 天", "营业日日均");
const HE = [["旺季 2010", hol("9–11 月旺季 2010")], ["旺季 2011", hol("9–11 月旺季 2011")], ["黑五 2010", hol("黑五当天 2010")], ["黑五 2011", hol("黑五当天 2011")], ["圣诞前两周 2010", hol("圣诞前两周 2010")]];
s.addChart(p.charts.BAR, [{ name: "比前 30 天", labels: HE.map((r) => r[0]), values: HE.map((r) => +r[1].toFixed(1)) }], {
  x: 8.0, y: 2.55, w: 4.7, h: 2.7, barDir: "bar", barGapWidthPct: 40, catAxisOrientation: "maxMin", chartColors: HE.map((r) => (r[1] > 0 ? K.acc2 : K.rose)),
  valAxisHidden: true, valAxisMinVal: -80, valAxisMaxVal: 110, valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLabelPos: "low",
  catAxisLabelColor: K.sub, catAxisLabelFontSize: 10, catAxisLabelFontFace: YH, catAxisLineShow: false,
  showValue: true, dataLabelPosition: "outEnd", dataLabelColor: K.fg, dataLabelFontSize: 10, dataLabelFontFace: "Consolas", dataLabelFormatCode: '+0.0"%";-0.0"%"', showLegend: false });
const BR = hol("黑五当天 2017");
[["巴西黑五当天", `${(1 + BR / 100).toFixed(1)} 倍`, "前 30 天日均的倍数（2017）", K.cy2, "LuSparkles", true], ["英国黑五当天", `${hol("黑五当天 2011").toFixed(1).replace("-", "−")}%`, "批发客户已提前进货（2011）", K.rose2, "LuTriangleAlert", false]].forEach(([l, v, d, c, icn, g], i) => {
  const x = 7.9 + i * 2.5, w = 2.4; card(s, x, 5.45, w, 1.5, { glow: g });
  T(s, l, { x: x + 0.22, y: 5.6, w: w - 0.3, h: 0.28, fontSize: 10, color: K.sub });
  T(s, v, { x: x + 0.2, y: 5.9, w: w - 0.3, h: 0.55, fontFace: NUML, fontSize: 26, color: c, valign: "middle" });
  T(s, d, { x: x + 0.22, y: 6.5, w: w - 0.3, h: 0.3, fontSize: 9, color: K.dim });
});
note(s, "");

// ================= 13 成果⑤：预测与备货（高密度） =================
const BT = csv("05_预警规则回测.csv"), MP = csv("05_预测模型对比.csv");
s = slide(2, "成果⑤　日常预测用 Holt-Winters，旺季备货用“去年同期涨幅”", "预警规则：预计未来 30 天日均 > 过去 30 天日均 × 1.5 时提示备货 · 2011 年每周一个起点，共 45 次回测", "outputs/tables/05_预警规则回测.csv、05_预测模型对比.csv、05_预警回测汇总.csv");
card(s, 0.6, 1.95, 7.6, 3.2); cardHead(s, 0.6, 1.95, 7.6, "LuChartSpline", "未来 30 天日均：实际 vs 两种预测（千英镑）", `${BT.length} 个起点`);
const LBL = BT.map((r) => `${+r["起点"].slice(5, 7)}/${+r["起点"].slice(8)}`);
const kk = (k) => BT.map((r) => +(r[k] / 1000).toFixed(1));
s.addChart(p.charts.LINE, [
  { name: "实际", labels: LBL, values: kk("实际30天日均") },
  { name: "Holt-Winters", labels: LBL, values: kk("预测30天日均") },
  { name: "同比规则", labels: LBL, values: kk("同比预测30天日均") },
  { name: "预警线（过去 30 天 ×1.5）", labels: LBL, values: BT.map((r) => +(r["过去30天日均"] * 1.5 / 1000).toFixed(1)) }], {
  x: 0.7, y: 2.55, w: 7.4, h: 2.55, chartColors: [K.fg, K.cy, K.amber, K.rose], lineSize: 1.75, lineDataSymbol: "none",
  valAxisLabelColor: K.dim, valAxisLabelFontSize: 8, valAxisLabelFontFace: "Consolas", valAxisLineShow: false, valGridLine: { color: "1C3326", size: 0.5 }, catGridLine: { style: "none" },
  catAxisLabelColor: K.dim, catAxisLabelFontSize: 8, catAxisLabelFontFace: "Consolas", catAxisLabelFrequency: 4, catAxisLineShow: false,
  showLegend: true, legendPos: "t", legendColor: K.sub, legendFontSize: 9, legendFontFace: YH });
card(s, 8.4, 1.95, 4.4, 3.2); cardHead(s, 8.4, 1.95, 4.4, "LuChartColumn", "日销售额预测误差 MAPE", "越低越好");
s.addChart(p.charts.BAR, [{ name: "MAPE", labels: ["Holt-Winters", "SARIMA", "上周同一天"], values: MP.map((r) => +(+r["MAPE%"]).toFixed(1)) }], {
  x: 8.5, y: 2.5, w: 4.2, h: 2.2, barDir: "col", barGapWidthPct: 55, chartColors: [K.acc2, "2B5D47", "2B5D47"], valAxisHidden: true, valAxisMinVal: 0, valAxisMaxVal: 42,
  valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLabelColor: K.sub, catAxisLabelFontSize: 10, catAxisLabelFontFace: YH, catAxisLineShow: false,
  showValue: true, dataLabelPosition: "outEnd", dataLabelColor: K.fg, dataLabelFontSize: 12, dataLabelFontFace: "Consolas", dataLabelFormatCode: '0.0"%"', showLegend: false });
T(s, "MAE：" + MP.map((r) => "£" + fmtN(Math.round(+r["MAE（英镑）"]))).join(" / "), { x: 8.6, y: 4.72, w: 4.0, h: 0.3, fontFace: NUMS, fontSize: 9.5, color: K.dim, align: "center" });
card(s, 0.6, 5.3, 7.6, 1.65); cardHead(s, 0.6, 5.3, 7.6, "LuBell", "备货预警回测：实际需要备货 5 次");
["发出预警", "正确", "漏报", "误报"].forEach((h, j) => T(s, h, { x: [4.1, 5.15, 6.05, 6.95][j], y: 5.38, w: 1.0, h: 0.3, fontSize: 9, color: K.dim, align: "center", valign: "middle" }));
[["Holt-Winters 预测", ["2", "1", "4", "1"], false], ["去年同期涨幅（同比）", ["4", "3", "2", "1"], true]].forEach(([l, vs, hi], i) => {
  const y = 5.92 + i * 0.5;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 0.8, y, w: 7.2, h: 0.42, rectRadius: 0.08, fill: { color: hi ? K.cardL : K.card2 }, line: { color: hi ? K.amber : K.bd, width: 0.75 } });
  T(s, l, { x: 0.98, y, w: 3.0, h: 0.42, fontSize: 11, color: hi ? K.fg : K.sub, valign: "middle", bold: hi });
  vs.forEach((v, j) => T(s, v, { x: [4.1, 5.15, 6.05, 6.95][j], y, w: 1.0, h: 0.42, fontFace: NUMS, fontSize: 14, color: hi && j === 1 ? K.amber : K.fg, align: "center", valign: "middle" }));
});
card(s, 8.4, 5.3, 4.4, 1.65, { glow: true });
[["LuTrendingUp", "日常预测", "Holt-Winters", K.cy2], ["LuBell", "旺季备货", "同比规则", K.amber]].forEach(([icn, a, b, c], i) => {
  const y = 5.48 + i * 0.6; iconBox(s, 8.62, y, icn, 0.42);
  T(s, a, { x: 9.2, y, w: 1.3, h: 0.42, fontSize: 12, color: K.sub, valign: "middle" });
  T(s, b, { x: 10.45, y, w: 2.2, h: 0.42, fontSize: 15, bold: true, color: c, valign: "middle" });
});
note(s, "");

// ================= 14 成果⑥：运营助手 =================
s = slide(2, "成果⑥　把研究做成“电商运营助手”：上传订单表，三步得到运营看板", "每次都用店铺自己的订单重新训练；不绑定任何一份数据", "tool/web_app.py、tool/web/index.html（第三版界面）");
shot(s, path.join(CARDS, "dash.png"), 0.6, 2.0, 7.4, null, { tag: "运营看板" });
[["LuMousePointerClick", "① 选订单表", "CSV / Excel / zip，或真实店铺示例"], ["LuSearch", "② 确认列", "自动识别客户编号、时间、金额"], ["LuLayoutDashboard", "③ 运营看板", "客群、挽回名单、备货预警、模型分析"]].forEach(([icn, t, d], i) => {
  const y = 2.0 + i * 0.86; card(s, 8.2, y, 4.6, 0.74, { edge: false });
  iconBox(s, 8.38, y + 0.16, icn, 0.42);
  T(s, t, { x: 8.95, y: y + 0.08, w: 3.7, h: 0.32, fontSize: 12, bold: true, valign: "middle" });
  T(s, d, { x: 8.95, y: y + 0.4, w: 3.7, h: 0.28, fontSize: 9.5, color: K.sub, valign: "middle" });
});
card(s, 8.2, 4.65, 4.6, 2.3); cardHead(s, 8.2, 4.65, 4.6, "LuUsers", "谁用、看什么");
[["店长", "关键指标 + 模型可不可信"], ["营销", "各客群画像与策略"], ["客服", "挽回名单、单个客户流失概率"], ["采购", "备货预警、未来 7 天销量"]].forEach(([a, b], i) => {
  const y = 5.25 + i * 0.4;
  T(s, a, { x: 8.42, y, w: 0.7, h: 0.34, fontSize: 10.5, bold: true, color: [K.acc2, K.cy2, K.rose2, K.amber][i], valign: "middle" });
  T(s, b, { x: 9.15, y, w: 3.5, h: 0.34, fontSize: 10.5, color: K.fg, valign: "middle" });
});
note(s, "第六，我们把三项研究做成了电商运营助手。上传订单表，自动识别字段，就能得到运营看板，店长、营销、客服、采购各取所需。每次都用这家店自己的订单重新训练。");

// ================= 15–18 看板截图：每页两张，各占半页（第三版界面，本机 2 倍分辨率截图） =================
const C = (n) => path.join(CARDS, n + ".png");
[["看板①　客服视角：该联系谁、怎么联系，一眼可见", "rescue", 7.35, "LuUsers", "挽回名单", "流失概率 ≥ 50% 的高价值 / 流失风险客户，按消费排序，可搜索、可筛选", "前 300 人",
   "cbox", "LuSearch", "查客户", "输入编号：未来 90 天流失概率 78%，并给出挽回建议", "单个客户"],
 ["看板②　采购视角：备货预警可回看任意历史日期，检验当时准不准", "stock", 7.35, "LuBell", "备货预警（预警日 2011-09-05）", "预计未来 30 天上涨 57%，触发预警；事后实际上涨 68%", "回看历史",
   "fc", "LuChartSpline", "预测检验", "用之前的数据预测最后 28 天，与真实销量对比：MAPE 29%", "Holt-Winters"],
 ["看板③　分群依据：为什么分 4 群，各群差在哪", "k", 6.05, "LuLayers", "怎么选客群数量 K", "K = 3–6 中，K = 4 的轮廓系数最高（0.364），所以分 4 群", "轮廓系数",
   "radar", "LuTarget", "各客群 RFM 雷达图", "R、F、M 三项按 20–100 打分，越靠外越好", "4 个客群"],
 ["看板④　流失模型依据：ROC 曲线与混淆矩阵", "roc", 6.05, "LuShieldCheck", "ROC 曲线（测试集）", "曲线越靠左上越好；虚线为随机猜测", "AUC 0.771",
   "cm", "LuScale", "混淆矩阵（流失概率 ≥ 50% 判为流失）", "测试集 1,054 人：流失客户找出 71%，判为流失的人中 75% 确实流失", "测试集"]].forEach(([title, f1, w1, i1, t1, c1, p1, f2, i2, t2, c2, p2]) => {
  s = slide(2, title, "第三版界面 · 英国 UCI 示例 · 本机运行截图", "tool/web/index.html（本机运行）");
  panel(s, C(f1), 0.6, 1.95, w1, 5.0, i1, t1, c1, p1);
  panel(s, C(f2), 0.6 + w1 + 0.15, 1.95, 12.2 - w1 - 0.15, 5.0, i2, t2, c2, p2);
  note(s, "");
});

// ================= 16 成果⑧：演示视频 =================
s = slide(2, "成果⑧　现场演示：在本机真实运行电商运营助手", "本机录屏，自动配音与字幕；H&M 分析等待部分已快进", "video/电商运营助手_演示_2分钟.mp4（完整版：video/电商运营助手_完整演示.mp4）");
card(s, 0.6, 1.95, 8.6, 5.15, { bd: K.bd2 });
s.addMedia({ type: "video", path: path.join(ROOT, "video", "电商运营助手_演示_2分钟.mp4"), x: 0.72, y: 2.07, w: 8.36, h: 8.36 * 900 / 1440,
  cover: "image/png;base64," + fs.readFileSync(path.join(A, "video_cover.png")).toString("base64") });
card(s, 9.4, 1.95, 3.4, 5.15); cardHead(s, 9.4, 1.95, 3.4, "LuMonitorPlay", "演示内容");
["原始订单表：取消单与缺失编号", "上传 → 自动识别字段", "看板：客群、挽回名单、查客户", "备货预警回看历史日期", "模型分析与 Excel 报表", "H&M 3,179 万行实测"].forEach((t, i) => {
  const y = 2.6 + i * 0.72;
  s.addShape(p.shapes.OVAL, { x: 9.65, y: y + 0.05, w: 0.36, h: 0.36, fill: { color: i === 5 ? K.rose : K.acc }, line: { type: "none" } });
  T(s, String(i + 1), { x: 9.65, y: y + 0.05, w: 0.36, h: 0.36, fontSize: 10.5, bold: true, color: i === 5 ? "FFFFFF" : K.ink, align: "center", valign: "middle" });
  T(s, t, { x: 10.15, y, w: 2.5, h: 0.48, fontSize: 10.5, valign: "middle" });
});
note(s, "下面播放演示视频，大约一分半，全部是在本机真实运行录制的。（播放视频）");

// ================= 17 成果⑨：外部验证与规模 =================
s = slide(2, "成果⑨　三家没参与建模的店铺不改代码就能用；3,179 万行约 6 分钟跑完", "外部验证 AUC 0.735–0.836 · H&M 本机压力测试", "tool/tests/run_tests.py、scale_test.py；outputs/tables/hm_scale_test.json");
card(s, 0.6, 2.0, 6.0, 4.95); cardHead(s, 0.6, 2.0, 6.0, "LuShieldCheck", "各店铺流失模型 AUC", "工具实测");
hbars(s, [["英国 UCI（建模）", 0.771], ["巴西 Olist（建模）", 0.56, "rose"], ["美国 CDNOW", 0.823, true], ["台湾 Ta Feng", 0.735, true], ["H&M", HM.auc, "cy"]],
  2.55, 2.75, 3.1, 0.36, 0.62, { lw: 1.75, max: 1, fmt: (v) => v.toFixed(3).replace(/0$/, "") });
T(s, "巴西几乎人人只买一次，工具会提示“重点是提高复购”，不盲目给名单。工具以“最后 90 天”为窗口，0.771 与前面的 0.862 口径不同。", { x: 0.82, y: 5.95, w: 5.6, h: 0.9, fontSize: 9.5, color: K.sub });
shot(s, "13_网页版第三版_HM看板.png", 6.8, 2.0, 6.0, `H&M：${fmtN(HM.customers)} 个客户自动分为 ${HM.k} 群（本机运行）`, { maxH: 2.6 });
[["约 6 分钟", "3,179 万行全流程", K.acc2], [`${HM.peak_gb} GB`, "最高内存", K.cy2], [fmtN(HM.rescue), "挽回名单人数", K.rose2]].forEach(([v, l, c], i) => {
  const x = 6.8 + i * 2.05; card(s, x, 5.35, 1.9, 1.6);
  T(s, v, { x: x + 0.2, y: 5.6, w: 1.6, h: 0.55, fontFace: NUMS, fontSize: 18, color: c });
  T(s, l, { x: x + 0.2, y: 6.2, w: 1.6, h: 0.5, fontSize: 9.5, color: K.sub });
});
note(s, `验证方面，美国 CDNOW 和台湾大丰没有参与建模，不改代码就能跑，AUC 0.823 和 0.735。H&M 三千一百七十九万行、${Math.round(HM.customers / 1e4)} 万客户，本机约 6 分钟跑完，AUC ${HM.auc}。`);

// ================= 18 AI 辅助（图标为主、短句、留白） =================
s = slide(3, "AI 辅助：Claude 写代码，我们定方向、做验收", "Claude 作为编程助手参与全程", "GitHub 提交记录；期末报告 8.6 节");
// 左：Claude 图标 + 两个对话气泡
img(s, path.join(A, "halo.png"), 1.0, 2.35, 4.2, 4.2);
s.addShape(p.shapes.OVAL, { x: 2.15, y: 3.5, w: 1.9, h: 1.9, fill: { color: K.card2 }, line: { color: K.bd2, width: 1 } });
img(s, big("SiClaude", "D97757"), 2.6, 3.95, 1.0, 1.0);
T(s, "Claude", { x: 2.15, y: 5.5, w: 1.9, h: 0.35, fontFace: MONO, fontSize: 13, color: K.fg, align: "center" });
function bubble(x, y, w, icon, who, txt, col) {
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 0.72, rectRadius: 0.36, fill: { color: K.card }, line: { color: col, width: 0.9 } });
  img(s, icon, x + 0.18, y + 0.16, 0.4, 0.4);
  T(s, [{ text: who + "　", options: { bold: true, color: col } }, { text: txt, options: { color: K.fg } }], { x: x + 0.7, y, w: w - 0.85, h: 0.72, fontSize: 12.5, valign: "middle" });
}
bubble(0.6, 2.2, 3.3, big("LuMessageSquareText", "A3E635"), "团队", "定方向 · 做判断", K.acc2);
bubble(2.25, 6.05, 3.3, big("LuMessageSquareText", "6EE7B7"), "Claude", "写代码 · 跑实验", K.acc);
// 右：六个图标格
[["LuSearchCheck", "6EE7B7", "定位问题", "异常峰值溯源", K.acc],
 ["LuListChecks", "6EE7B7", "核对数字", "71 个全部一致", K.acc],
 ["LuWrench", "67E8F9", "通用工具", "换店不改代码", K.cy],
 ["LuDatabase", "67E8F9", "检索数据", "3 家外部店铺", K.cy],
 ["LuGauge", "FDA4AF", "千万级提速", "约 6 分钟跑完", K.rose],
 ["LuMonitorPlay", "FDA4AF", "界面录屏", "三版界面迭代", K.rose]].forEach(([n, ic2, t, d, c], i) => {
  const x = 6.15 + (i % 3) * 2.25, y = 2.15 + Math.floor(i / 3) * 1.95;
  card(s, x, y, 2.05, 1.75, { edge: false });
  s.addShape(p.shapes.RECTANGLE, { x: x + 0.75, y, w: 0.55, h: 0.04, fill: { color: c }, line: { type: "none" } });
  img(s, big(n, ic2), x + 0.72, y + 0.28, 0.6, 0.6);
  T(s, t, { x, y: y + 0.98, w: 2.05, h: 0.36, fontSize: 13.5, bold: true, align: "center" });
  T(s, d, { x, y: y + 1.32, w: 2.05, h: 0.28, fontSize: 9.5, color: K.sub, align: "center" });
});
img(s, big("LuShieldCheck", "A3E635"), 6.2, 6.17, 0.42, 0.42);
T(s, [{ text: "AI 提速，", options: { color: K.fg } }, { text: "人来把关", options: { color: K.acc2, bold: true } }], { x: 6.75, y: 6.12, w: 5, h: 0.52, fontSize: 15, valign: "middle" });
note(s, "我们用 Claude 作为编程助手：它写代码、跑实验，帮我们定位清洗问题、核对 71 个数字、做成通用工具、检索公开数据、解决千万级数据的速度问题，并完成界面和录屏。研究方向、判断和验收由我们负责。体会是：AI 提速，人来把关。");

// ================= 19 不足与反思（循环迭代图） =================
s = slide(3, "反思：每一轮都是复盘 → 改进 → 验证 → 再出发", "下面四点是这一轮复盘留下的问题", "期末报告 9.2–9.3 节");
img(s, path.join(A, "ring.png"), 1.25, 2.2, 4.5, 4.5);
img(s, big("LuRefreshCw", "A3E635"), 3.05, 3.85, 0.9, 0.9);
T(s, "持续迭代", { x: 2.5, y: 4.85, w: 2.0, h: 0.36, fontSize: 13, bold: true, color: K.acc2, align: "center" });
[["复盘", 3.5, 2.45], ["改进", 5.5, 4.45], ["验证", 3.5, 6.45], ["再出发", 1.5, 4.45]].forEach(([t, cx, cy]) => {
  const w = t.length > 2 ? 1.0 : 0.82;
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: cx - w / 2, y: cy - 0.19, w, h: 0.38, rectRadius: 0.19, fill: { color: K.card2 }, line: { color: K.bd2, width: 0.75 } });
  T(s, t, { x: cx - w / 2, y: cy - 0.19, w, h: 0.38, fontSize: 11, color: K.fg, align: "center", valign: "middle" });
});
[["LuHistory", "6EE7B7", "数据偏旧", "近年完整订单数据难以公开获取，用经典数据验证方法", K.acc],
 ["LuMapPinOff", "FDA4AF", "缺大陆数据", "天池需登录认证，且没有金额", K.rose],
 ["LuMegaphone", "67E8F9", "未真实投放", "挽回效果待店铺 A/B 验证", K.cy],
 ["LuHourglass", "FBBF24", "时间跨度短", "仅两年数据，AUC 为离线结果", K.amber]].forEach(([n, ic2, t, d, c], i) => {
  const y = 2.2 + i * 1.05;
  s.addShape(p.shapes.OVAL, { x: 6.9, y, w: 0.78, h: 0.78, fill: { color: K.card2 }, line: { color: c, width: 1 } });
  img(s, big(n, ic2), 7.07, y + 0.17, 0.44, 0.44);
  T(s, t, { x: 7.95, y: y + 0.02, w: 4.6, h: 0.4, fontSize: 15.5, bold: true });
  T(s, d, { x: 7.95, y: y + 0.42, w: 4.8, h: 0.32, fontSize: 11, color: K.sub });
  if (i < 3) s.addShape(p.shapes.LINE, { x: 7.95, y: y + 0.92, w: 4.8, h: 0, line: { color: K.bd, width: 0.6 } });
});
img(s, big("LuRepeat", "A3E635"), 6.98, 6.47, 0.4, 0.4);
T(s, [{ text: "下一步　", options: { bold: true, color: K.acc2 } }, { text: "接入大陆真实订单，与店铺做 A/B 投放", options: { color: K.fg } }], { x: 7.6, y: 6.42, w: 5.2, h: 0.5, fontSize: 12.5, valign: "middle" });
note(s, "最后是反思。我们每一轮都是复盘、改进、验证、再出发。这一轮留下四个问题：主数据是 2009 到 2011 年的英国批发数据，比较旧；中国大陆数据拿不到，天池要登录和学生认证，而且没有金额；挽回名单还没在真实店铺做 A/B 投放；只有两年数据，AUC 是离线结果。下一步是接入大陆真实订单，并和店铺合作做投放验证。");

// ================= 20 致谢（极简） =================
s = p.addSlide({ masterName: "BG" }); s.background = { path: path.join(A, "bg_cover.png") }; pageNo += 1;
T(s, [{ text: "> ", options: { color: K.acc2 } }, { text: "ecommerce-rfm-churn", options: { color: K.acc } }, { text: "_", options: { color: K.acc2 } }],
  { x: 0.9, y: 2.25, w: 5, h: 0.35, fontFace: MONO, fontSize: 13 });
s.addShape(p.shapes.RECTANGLE, { x: 0.9, y: 2.85, w: 0.7, h: 0.05, fill: { color: K.acc2 }, line: { type: "none" } });
T(s, "感谢聆听", { x: 0.86, y: 3.0, w: 7, h: 1.2, fontSize: 56, bold: true });
T(s, "请各位老师和同学批评指正", { x: 0.9, y: 4.25, w: 7, h: 0.45, fontSize: 17, color: K.sub });
["罗祺骞", "游泓柯"].forEach((t, i) => {
  s.addShape(p.shapes.ROUNDED_RECTANGLE, { x: 0.9 + i * 1.55, y: 5.2, w: 1.4, h: 0.48, rectRadius: 0.24, fill: { color: K.card }, line: { color: K.bd2, width: 0.75 } });
  T(s, t, { x: 0.9 + i * 1.55, y: 5.2, w: 1.4, h: 0.48, fontSize: 12.5, align: "center", valign: "middle" });
});
T(s, "数据科学导论 · 期末课题答辩", { x: 0.9, y: 6.55, w: 6, h: 0.3, fontSize: 10.5, color: K.dim });
note(s, "以上是我们的汇报，谢谢各位老师和同学，请批评指正。");

// 页码总数回填
const TOTAL = pageNo;
for (const sl of p.slides) for (const o of sl._slideObjects || []) if (o.text) for (const r of o.text) if (r.text === " / TT") r.text = " / " + String(TOTAL).padStart(2, "0");

p.writeFile({ fileName: OUT }).then(() => {
  const zh = NOTES.join("").match(/[一-鿿]/g).length;
  console.log(`已生成：${OUT}（${TOTAL} 页；讲稿约 ${zh} 个汉字，按每分钟 250 字约 ${(zh / 250).toFixed(1)} 分钟，另有视频约 1.5 分钟）`);
});
