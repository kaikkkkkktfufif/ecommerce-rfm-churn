// 生成汇报 PPT：report/汇报PPT.pptx
// 运行：node report/build_ppt.js（需要 npm 包 pptxgenjs@3；图标需要 react-icons、react、react-dom 和 Python 的 pymupdf，没有时用编号代替）
// 主题颜色用 pptx 技能的 apply_theme.js 写入（环境变量 APPLY_THEME 指向它）。
// PPT 里的数字全部来自报告（已由 src/check_report.py 核对）、outputs/tables/ 和 git 记录。
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const FIG = path.join(ROOT, "outputs", "figures");
const OUT = path.join(ROOT, "report", "汇报PPT.pptx");
const APPLY_THEME = process.env.APPLY_THEME;

const THEME = {
  name: "Ecommerce Ink",
  headFontFace: "Microsoft YaHei",
  bodyFontFace: "Microsoft YaHei",
  colors: {
    dk1: "1F2A2A", lt1: "FFFFFF", dk2: "0F3D3E", lt2: "F1F5F5",
    accent1: "2F6F6E", accent2: "E8833A", accent3: "B83A2E", accent4: "2E7D4F",
    accent5: "93A9A7", accent6: "F2C14E", hlink: "2F6F6E", folHlink: "6B7B7B",
  },
};
const H = THEME.colors;

// git 记录与大数据测试结果
const git = (c) => execSync(c, { cwd: ROOT, encoding: "utf-8" }).trim();
const NCOMMIT = Number(git("git rev-list --count HEAD"));
const HM = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "outputs", "tables", "hm_scale_test.json"), "utf-8")); } catch { return null; } })();
const fmtN = (x) => Number(x).toLocaleString("en-US");
const FULL = process.env.FULL === "1"; // 默认生成 15 分钟版（20 页）；FULL=1 生成完整版（24 页）
const NOTES = require("./ppt_notes.js")(HM); // 每页的演讲备注（15 分钟版）

// ---------- 图标（可选） ----------
const ICONS = {};
async function loadIcons(names) {
  try {
    // react-icons 生成 SVG，再用 Python 的 pymupdf 转成 PNG（环境变量 PYTHON 指定解释器）
    const React = require("react");
    const RDS = require("react-dom/server");
    const fa = require("react-icons/fa6");
    const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "icons-"));
    for (const n of names) {
      const svg = RDS.renderToStaticMarkup(React.createElement(fa[n], { color: "#FFFFFF", size: 256 }));
      fs.writeFileSync(path.join(dir, n + ".svg"), svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'));
    }
    const py = "import sys,glob,pymupdf\nfor f in glob.glob(sys.argv[1]+'/*.svg'):\n" +
      "    d=pymupdf.open(f,filetype='svg'); d[0].get_pixmap(matrix=pymupdf.Matrix(1,1),alpha=True).save(f[:-4]+'.png')\n";
    fs.writeFileSync(path.join(dir, "conv.py"), py);
    execSync(`"${process.env.PYTHON || "python"}" -I "${path.join(dir, "conv.py")}" "${dir}"`, { stdio: "ignore" });
    for (const n of names) ICONS[n] = "image/png;base64," + fs.readFileSync(path.join(dir, n + ".png")).toString("base64");
  } catch (e) {
    console.log("（没有图标库，用编号代替：" + e.message.split("\n")[0] + "）");
  }
}

async function build() {
  const pres = new pptxgen();
  pres.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 英寸
  pres.title = "基于电商数据的用户行为分析与客群分群";
  pres.author = "罗祺骞、游泓柯";
  pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
  const C = pres.SchemeColor;

  // ---------- 版式 ----------
  pres.defineSlideMaster({ title: "COVER", background: { color: C.text2 }, objects: [] });
  pres.defineSlideMaster({ title: "LIGHT", background: { color: C.background1 }, objects: [] });  // 封面、结尾：白底简洁风格（与中期答辩一致）
  pres.defineSlideMaster({
    title: "CONTENT",
    background: { color: C.background2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.68, w: 12.1, h: 0.8, fontSize: 30, bold: true,
        color: C.text2, valign: "middle", align: "left", margin: 0 }, text: "" } },
      { text: { text: "基于电商数据的用户行为分析与客群分群", options: { x: 0.6, y: 7.0, w: 8, h: 0.3, fontSize: 10,
        color: "8A9A99", margin: 0 } } },
    ],
    slideNumber: { x: 12.2, y: 7.0, w: 0.5, h: 0.3, fontSize: 10, color: "8A9A99", align: "right" },
  });
  pres.defineSlideMaster({
    title: "DARK_CONTENT",
    background: { color: C.text2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.68, w: 12.1, h: 0.8, fontSize: 30, bold: true,
        color: C.background1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    ],
  });

  // ---------- 小工具 ----------
  const pngSize = (f) => { const b = fs.readFileSync(path.join(FIG, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  const T = (s, text, o) => s.addText(text, { margin: 0, isTextBox: true, color: C.text1, valign: "top", ...o });
  function page(section, title, notes) {
    const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section.replace(/^\d+\s+/, "") });
    T(s, section, { x: 0.6, y: 0.32, w: 8, h: 0.32, fontSize: 13, bold: true, color: C.accent2, charSpacing: 2, objectName: "栏目" });
    s.addText(title, { placeholder: "title" });
    const n = NOTES[title] || notes;
    if (n) s.addNotes(n);
    return s;
  }
  function img(s, file, x, y, maxW, maxH, name, opt = {}) {
    const [w, h] = pngSize(file);
    const sc = Math.min(maxW / w, maxH / h);
    const W = w * sc, Hh = h * sc;
    const X = opt.alignLeft ? x : x + (maxW - W) / 2, Y = opt.alignTop === false ? y + (maxH - Hh) / 2 : y;
    if (opt.frame) {
      s.addShape(pres.shapes.RECTANGLE, { x: X, y: Y, w: W, h: Hh, fill: { color: C.background1 }, line: { color: "D5DEDD", width: 0.75 },
        shadow: { type: "outer", color: "0F3D3E", opacity: 0.16, blur: 8, offset: 3, angle: 90 }, objectName: name + "_框" });
    }
    s.addImage({ path: path.join(FIG, file), x: X, y: Y, w: W, h: Hh, altText: name, objectName: name });
    if (opt.caption) T(s, opt.caption, { x: X, y: Y + Hh + 0.1, w: W, h: 0.3, fontSize: 11, color: "6B7B7B", align: "center", objectName: name + "_说明" });
    return { X, Y, W, H: Hh };
  }
  function badge(s, x, y, d, icon, fill, label, name) {
    s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill }, line: { type: "none" }, objectName: name + "_圆" });
    if (icon && ICONS[icon]) {
      const k = d * 0.5;
      s.addImage({ data: ICONS[icon], x: x + (d - k) / 2, y: y + (d - k) / 2, w: k, h: k, altText: name, objectName: name + "_图标" });
    } else {
      T(s, label || "", { x, y, w: d, h: d, fontSize: d * 22, bold: true, color: C.background1, align: "center", valign: "middle",
        objectName: name + "_号" });
    }
  }
  // 卡片：默认白底 + 柔和阴影（每次新建阴影对象，pptxgenjs 会改写传入的对象）
  function panel(s, x, y, w, h, name, fill) {
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill || C.background1 }, line: { type: "none" },
      rectRadius: 0.1, shadow: { type: "outer", color: "0F3D3E", opacity: 0.10, blur: 10, offset: 2, angle: 90 }, objectName: name });
  }
  // 章节过渡页：深色底、大号编号
  function divider(num, title, desc, file) {
    const s = pres.addSlide({ masterName: "COVER", sectionTitle: title });
    T(s, num, { x: 0.7, y: 1.5, w: 3.5, h: 1.6, fontSize: 96, bold: true, color: C.accent2, objectName: "章节号" });
    T(s, title, { x: 0.7, y: 3.2, w: 6.4, h: 0.9, fontSize: 40, bold: true, color: C.background1, objectName: "章节名" });
    T(s, desc, { x: 0.7, y: 4.2, w: 6.2, h: 1.2, fontSize: 18, color: "C9D9D7", objectName: "章节说明" });
    if (file) img(s, file, 7.6, 1.3, 5.2, 4.9, "章节配图", { frame: true, alignTop: false });
    if (NOTES["章节" + num]) s.addNotes(NOTES["章节" + num]);
    return s;
  }
  function stat(s, x, y, w, big, label, color, name) {
    panel(s, x, y, w, 1.4, name + "_底");
    T(s, big, { x: x + 0.25, y: y + 0.16, w: w - 0.5, h: 0.65, fontSize: 30, bold: true, color, valign: "middle", objectName: name + "_数" });
    T(s, label, { x: x + 0.25, y: y + 0.82, w: w - 0.5, h: 0.5, fontSize: 13, color: "4A5A5A", objectName: name + "_说明" });
  }
  function bullets(s, items, x, y, w, h, size = 15, name = "要点") {
    s.addText(items.map((t, i) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: i < items.length - 1 } })),
      { x, y, w, h, fontSize: size, color: C.text1, valign: "top", paraSpaceAfter: 10, margin: 0, isTextBox: true, objectName: name });
  }
  const hdr = (t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: C.text2 }, valign: "middle" } });
  const tableOpt = (o) => ({ fontSize: 13, color: C.text1, fill: { color: "FFFFFF" }, border: { type: "solid", pt: 0.75, color: "D5DEDD" },
    valign: "middle", margin: [4, 6, 4, 6], ...o });
  const axis = () => ({
    catAxisLabelColor: "4A5A5A", valAxisLabelColor: "4A5A5A", catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
    catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 12,
    dataLabelColor: "1F2A2A", valGridLine: { color: "E3EAEA", size: 0.75 }, catGridLine: { style: "none" },
    titleFontFace: "+mn-lt", titleColor: "0F3D3E", titleFontSize: 14,
  });

  const S1 = "01  研究背景与目标", S2 = "02  数据与方法", S3 = "03  研究结果", S4 = "04  工具化与迭代", S5 = "05  协作与心得", S6 = "06  总结";

  // ================= 封面（白底简洁，延续中期答辩的风格） =================
  pres.addSection({ title: "封面" });
  let s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "封面" });
  T(s, "数据科学导论 · 期末课题汇报", { x: 0.9, y: 1.05, w: 6.6, h: 0.4, fontSize: 15, color: C.accent1, charSpacing: 2, objectName: "封面栏目" });
  T(s, "基于电商数据的\n用户行为分析与客群分群", { x: 0.9, y: 1.5, w: 7.0, h: 1.9, fontSize: 40, bold: true, color: C.text2,
    valign: "middle", objectName: "封面标题" });
  s.addShape(pres.shapes.LINE, { x: 0.9, y: 3.6, w: 1.2, h: 0, line: { color: C.accent2, width: 3 }, objectName: "封面短线" });
  T(s, "RFM 客群分群 · 流失预测 · 时间序列备货预警", { x: 0.9, y: 3.8, w: 6.8, h: 0.45, fontSize: 17, color: "4A5A5A", objectName: "封面副标题" });
  [[HM ? "5 家" : "4 家", "真实店铺验证"], [HM ? "3,179 万行" : "9 万客户", "最大测试规模"], ["0.862", "流失预测 AUC"]].forEach(([v, l], i) => {
    const x = 0.9 + i * 2.25;
    if (i) s.addShape(pres.shapes.LINE, { x: x - 0.2, y: 4.65, w: 0, h: 0.85, line: { color: "D5DEDD", width: 1 }, objectName: `封面分隔${i}` });
    T(s, v, { x, y: 4.55, w: 2.0, h: 0.55, fontSize: 26, bold: true, color: i === 2 ? C.accent2 : C.text2, objectName: `封面数字${i + 1}` });
    T(s, l, { x, y: 5.1, w: 2.0, h: 0.35, fontSize: 12, color: "6B7B7B", objectName: `封面数字${i + 1}_说明` });
  });
  T(s, "汇报人：罗祺骞（分群主线）｜ 游泓柯（预测主线）　澳门城市大学", { x: 0.9, y: 6.1, w: 7.0, h: 0.4, fontSize: 14, color: "4A5A5A", objectName: "封面成员" });
  img(s, "07_网页版_运营看板.png", 8.2, 1.25, 4.6, 4.6, "封面_运营看板", { frame: true, alignTop: false });
  T(s, "电商运营助手（网页版）", { x: 8.2, y: 6.05, w: 4.6, h: 0.35, fontSize: 12, color: "6B7B7B", align: "center", objectName: "封面配图说明" });
  s.addNotes(NOTES.封面);

  // ================= GitHub 项目介绍（放在开头） =================
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "封面" });
  T(s, "PROJECT ON GITHUB", { x: 0.6, y: 0.32, w: 8, h: 0.32, fontSize: 13, bold: true, color: C.accent2, charSpacing: 4, objectName: "栏目" });
  s.addText("项目已在 GitHub 开源", { placeholder: "title" });
  if (NOTES["项目已在 GitHub 开源"]) s.addNotes(NOTES["项目已在 GitHub 开源"]);
  img(s, "08_GitHub_仓库首页.png", 0.6, 1.75, 7.6, 5.0, "仓库首页截图", { frame: true });
  panel(s, 8.55, 1.75, 4.15, 5.0, "仓库信息_底");
  s.addImage({ path: path.join(FIG, "12_GitHub二维码.png"), x: 8.85, y: 2.0, w: 1.45, h: 1.45, altText: "GitHub 二维码", objectName: "二维码" });
  T(s, [{ text: "扫码查看项目", options: { bold: true, color: C.text2, breakLine: true } },
    { text: "github.com/kaikkkkkktfufif/\necommerce-rfm-churn", options: { fontSize: 11, color: "6B7B7B" } }],
    { x: 10.45, y: 2.05, w: 2.15, h: 1.4, fontSize: 14, valign: "middle", objectName: "二维码说明" });
  [["FaFolderOpen", "仓库内容", "建模脚本 src/、运营工具 tool/、报告与 PPT report/、演示视频 video/"],
    ["FaLockOpen", "过程公开", `${NCOMMIT} 次提交，完整记录每次修改`],
    ["FaRotate", "结果可复现", "依次运行脚本即可复现报告数字，71 个关键数字自动核对"]].forEach(([ic, t, d], i) => {
    const y = 3.75 + i * 0.95;
    badge(s, 8.85, y + 0.05, 0.55, ic, i === 0 ? C.text2 : i === 1 ? C.accent1 : C.accent2, String(i + 1), `仓库${i + 1}`);
    T(s, [{ text: t, options: { bold: true, color: C.text2, breakLine: true } }, { text: d, options: { fontSize: 11.5, color: "4A5A5A" } }],
      { x: 9.55, y, w: 3.0, h: 0.9, fontSize: 14, objectName: `仓库${i + 1}_说明` });
  });

  // ================= 从中期答辩到期末 =================
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "封面" });
  T(s, "FROM MID-TERM TO FINAL", { x: 0.6, y: 0.32, w: 8, h: 0.32, fontSize: 13, bold: true, color: C.accent2, charSpacing: 4, objectName: "栏目" });
  s.addText("从中期答辩到期末：计划与完成情况", { placeholder: "title" });
  if (NOTES["从中期答辩到期末：计划与完成情况"]) s.addNotes(NOTES["从中期答辩到期末：计划与完成情况"]);
  panel(s, 0.6, 1.75, 4.4, 5.0, "中期计划_底", "E8EFEF");
  T(s, "中期答辩时的计划", { x: 0.9, y: 2.0, w: 3.9, h: 0.45, fontSize: 18, bold: true, color: "4A5A5A", objectName: "中期计划_标题" });
  bullets(s, ["一个公开电商数据集", "客群画像：RFM + K-Means", "流失预测：随机森林 / XGBoost", "数据驱动的运营策略", "预期三项产出：客群画像、流失预测模型、运营策略"],
    0.9, 2.65, 3.85, 3.9, 15, "中期计划_内容");
  s.addShape(pres.shapes.RIGHT_ARROW, { x: 5.15, y: 3.95, w: 0.45, h: 0.55, fill: { color: C.accent2 }, line: { type: "none" }, objectName: "中期箭头" });
  panel(s, 5.75, 1.75, 6.95, 5.0, "期末完成_底");
  T(s, "期末完成情况", { x: 6.05, y: 2.0, w: 6.4, h: 0.45, fontSize: 18, bold: true, color: C.text2, objectName: "期末完成_标题" });
  [[true, "客群画像", "英国 4 个客群，并完成四国对比与巴西 Olist 跨平台对比"],
    [true, "流失预测", "随机森林 AUC 0.862，在 RFM 之外新增 7 个行为特征"],
    [true, "运营策略", HM ? "形成网页版运营助手，在五家真实店铺验证" : "形成网页版运营助手，在四家真实店铺验证"],
    [false, "新增：时间维度", "季节分解、节日效应、销量预测与备货预警（回应老师意见）"],
    [false, "新增：开源与可复现", "全部代码与报告开源，结果可由脚本复现与核对"]].forEach(([done, t, d], i) => {
    const y = 2.6 + i * 0.8;
    badge(s, 6.05, y + 0.05, 0.5, done ? "FaCheck" : "FaPlus", done ? C.accent4 : C.accent2, done ? "✓" : "+", `期末${i + 1}`);
    T(s, [{ text: t + "　", options: { bold: true, color: C.text2 } }, { text: d, options: { color: "4A5A5A" } }],
      { x: 6.75, y, w: 5.8, h: 0.62, fontSize: 14, valign: "middle", objectName: `期末${i + 1}_说明` });
  });

  // ================= 目录 =================
  s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "封面" });
  T(s, "CONTENTS", { x: 0.6, y: 0.32, w: 8, h: 0.32, fontSize: 13, bold: true, color: C.accent2, charSpacing: 4, objectName: "栏目" });
  s.addText("汇报内容", { placeholder: "title" });
  s.addNotes(NOTES.目录);
  const toc = [
    ["01", "研究背景与目标", "现实问题、研究问题与中期意见的回应"],
    ["02", "数据与方法", "数据来源与筛选、清洗规则、方法框架"],
    ["03", "研究结果", "客群画像、跨平台对比、流失预测、时间规律"],
    ["04", "工具化与迭代", "应用场景、运营助手、迭代过程与缺陷"],
    ["05", "协作与心得", "人机协作的分工与研究心得"],
    ["06", "总结", "结论、局限与改进方向"],
  ];
  toc.forEach(([n, t, d], i) => {
    const x = 0.6 + (i % 3) * 4.1, y = 1.85 + Math.floor(i / 3) * 2.45;
    panel(s, x, y, 3.85, 2.15, `目录${n}_底`);
    T(s, n, { x: x + 0.35, y: y + 0.25, w: 1.5, h: 0.7, fontSize: 34, bold: true, color: C.accent2, objectName: `目录${n}_号` });
    T(s, t, { x: x + 0.35, y: y + 0.98, w: 3.2, h: 0.45, fontSize: 19, bold: true, color: C.text2, objectName: `目录${n}_名` });
    T(s, d, { x: x + 0.35, y: y + 1.45, w: 3.25, h: 0.55, fontSize: 13, color: "4A5A5A", objectName: `目录${n}_说明` });
  });

  // ================= 01 研究背景 =================
  pres.addSection({ title: "研究背景与目标" });
  divider("01", "研究背景与目标", "电商运营的三个现实问题，以及我们提出的研究问题", null);
  s = page(S1, "研究背景：电商运营面临的三个问题",
    "电商运营普遍面临三个问题：获客成本上升、营销资源分配不精准、客户流失难以及时发现。据此我们提出三个研究问题：客户由哪些群体构成，哪些客户可能流失，以及销售何时出现高峰。");
  const pains = [
    ["FaArrowTrendUp", "获客成本上升", "流量红利减弱，新客获取成本持续上升，存量客户运营的重要性提高。", C.accent2],
    ["FaBullseye", "营销资源分配不精准", "优惠与营销资源平均分配，高价值客户未获得重点维护。", C.accent1],
    ["FaUserMinus", "客户流失难以及时发现", "流失往往在客户停止购买之后才被察觉，挽回时机已经错过。", C.accent3],
  ];
  pains.forEach(([ic, t, d, col], i) => {
    const y = 1.85 + i * 1.6;
    badge(s, 0.6, y + 0.1, 0.85, ic, col, String(i + 1), `痛点${i + 1}`);
    T(s, t, { x: 1.7, y, w: 4.9, h: 0.45, fontSize: 19, bold: true, color: C.text2, objectName: `痛点${i + 1}_名` });
    T(s, d, { x: 1.7, y: y + 0.5, w: 4.9, h: 0.85, fontSize: 14, color: "4A5A5A", objectName: `痛点${i + 1}_说明` });
  });
  panel(s, 7.0, 1.75, 5.7, 4.95, "研究问题_底", C.text2);
  T(s, "研究问题", { x: 7.4, y: 2.0, w: 5.0, h: 0.45, fontSize: 18, bold: true, color: C.accent6, objectName: "研究问题_标题" });
  [["客户由哪些群体构成？", "RFM + K-Means 客群分群"], ["哪些客户可能流失？", "随机森林 / XGBoost 流失预测"], ["销售何时出现高峰？", "季节分解、Holt-Winters / ARIMA 与备货预警"]]
    .forEach(([q, m], i) => {
      T(s, `Q${i + 1}`, { x: 7.4, y: 2.7 + i * 1.25, w: 0.8, h: 0.5, fontSize: 22, bold: true, color: C.accent2, objectName: `问题${i + 1}_号` });
      T(s, [{ text: q, options: { fontSize: 19, bold: true, color: C.background1, breakLine: true } },
        { text: m, options: { fontSize: 13, color: "C9D9D7" } }], { x: 8.2, y: 2.65 + i * 1.25, w: 4.3, h: 1.0, objectName: `问题${i + 1}` });
    });

  s = page(S1, "对中期答辩意见的回应",
    "中期答辩后，老师提出三点意见：数据集较单一、模型与特征较常规、缺少时间维度。我们逐条进行了补充，对应工作如图所示。");
  const fb = [
    ["FaDatabase", "数据集较为单一", ["增加巴西 Olist 零售平台数据", "英、德、法、澳四国对比", "英国与巴西跨平台对比", "另以两家真实店铺做外部验证"]],
    ["FaFlask", "模型与特征较为常规", ["在 RFM 之外新增 7 个行为特征", "以 GitHub 开源项目为基线做对比实验", "增加 A/B 检验工具与 A/A 验证"]],
    ["FaChartLine", "缺少时间维度", ["季节分解与节日、旺季效应分析", "Holt-Winters 与 SARIMA 销量预测", "同比备货预警规则及历史回测"]],
  ];
  fb.forEach(([ic, t, items], i) => {
    const x = 0.6 + i * 4.1;
    panel(s, x, 1.9, 3.85, 4.2, `意见${i + 1}_底`);
    badge(s, x + 0.35, 2.1, 0.8, ic, i === 0 ? C.accent1 : i === 1 ? C.accent2 : C.text2, String(i + 1), `意见${i + 1}`);
    T(s, `意见 ${i + 1}`, { x: x + 1.35, y: 2.1, w: 2.3, h: 0.35, fontSize: 13, color: "6B7B7B", objectName: `意见${i + 1}_序` });
    T(s, t, { x: x + 1.35, y: 2.45, w: 2.4, h: 0.5, fontSize: 18, bold: true, color: C.text2, objectName: `意见${i + 1}_名` });
    bullets(s, items, x + 0.35, 3.3, 3.25, 3.2, 15, `意见${i + 1}_回应`);
  });

  // ================= 02 数据与方法 =================
  pres.addSection({ title: "数据与方法" });
  divider("02", "数据与方法", "五家真实店铺的数据，以及从清洗到预测的四步方法", "09_原始订单表节选.png");
  s = page(S2, "数据来源与筛选",
    "我们对多份公开数据进行了评估。英国 UCI 与巴西 Olist 作为主分析数据；CDNOW 与台湾大丰超市用于外部验证。阿里天池的淘宝数据需登录认证，且缺少金额字段；另一份来源不明的“中国电商订单数据”经检验为程序生成的数据，均未采用。");
  const srcs = [
    [true, "英国 UCI Online Retail II", "主数据集 · 礼品批发 · 2009–2011 · 免登录"],
    [true, "巴西 Olist", "零售平台 · 跨平台对比 · GitHub 公开镜像"],
    [true, "美国 CDNOW", "外部验证 · 未参与建模的网店 · 论文作者公开"],
    [true, "台湾大丰（Ta Feng）超市", "外部验证 · 中文地区真实交易 · 含年龄段"],
    ...(HM ? [[true, "H&M 服装零售", `大规模测试 · ${Math.round(HM.rows / 1e4).toLocaleString("en-US")} 万行 · Kaggle 数据公开副本`]] : []),
    [false, "淘宝用户行为（阿里天池）", "需登录与学生认证；仅有行为记录，无金额"],
    [false, "“中国电商订单数据”", "来源不明；分布高度均匀，判定为程序生成"],
  ];
  const rh = HM ? 0.66 : 0.76;
  srcs.forEach(([ok, n, d], i) => {
    const y = 1.75 + i * (rh + 0.08);
    panel(s, 0.6, y, 8.3, rh, `数据${i + 1}_底`);
    badge(s, 0.78, y + (rh - 0.46) / 2, 0.46, ok ? "FaCheck" : "FaXmark", ok ? C.accent4 : C.accent3, ok ? "✓" : "✗", `数据${i + 1}`);
    T(s, n, { x: 1.4, y, w: 3.1, h: rh, fontSize: 15, bold: true, color: C.text2, valign: "middle", objectName: `数据${i + 1}_名` });
    T(s, d, { x: 4.5, y, w: 4.25, h: rh, fontSize: 12.5, color: ok ? "4A5A5A" : C.accent3, valign: "middle", objectName: `数据${i + 1}_说明` });
  });
  img(s, "08_天池点下载后.png", 9.25, 1.8, 3.45, 3.0, "天池登录截图", { frame: true, caption: "阿里天池：未登录无法下载" });
  panel(s, 9.25, 5.45, 3.45, 1.25, "数据核验_底");
  T(s, [{ text: "数据核验", options: { bold: true, color: C.accent3, breakLine: true } },
    { text: "外部数据在使用前先检查分布特征与来源，避免以生成数据得出结论。" }],
    { x: 9.45, y: 5.55, w: 3.1, h: 1.1, fontSize: 12.5, objectName: "数据核验" });

  if (FULL) { // 15 分钟版不放这一页，要点并入其他页和备注
  s = page(S2, "主数据集概况与清洗",
    "主数据集为英国 UCI 礼品批发数据与巴西 Olist 零售平台数据。清洗过程中，除删除退货、无客户编号、单价异常与重复记录外，还将被整单取消的原订单与取消记录一一抵消。");
  stat(s, 0.6, 1.8, 2.85, "5,860", "英国 UCI 客户（2009–2011，礼品批发）", C.accent1, "英国客户");
  stat(s, 3.68, 1.8, 2.85, "93,358", "巴西 Olist 用户（2016–2018，零售）", C.accent2, "巴西客户");
  stat(s, 6.76, 1.8, 2.85, "41", "UCI 覆盖的国家与地区数", C.accent1, "国家数");
  stat(s, 9.84, 1.8, 2.86, "6,091", "清洗时抵消的“被取消原订单”行", C.accent3, "取消订单");
  bullets(s, [
    "UCI：106.7 万行交易，清洗后 77.3 万行；删除无客户编号、退货、单价 ≤ 0 与重复记录，并抵消被整单取消的原订单（£612,901）",
    "Olist：仅保留已交付订单 96,478 个；以 customer_unique_id 识别同一用户",
    "局限：两份数据均无年龄信息；非英国国家样本较少（澳大利亚仅 14 人），国家对比仅供参考",
  ], 0.6, 3.6, 5.6, 3.2, 14, "数据说明");
  img(s, "09_原始订单表节选.png", 6.6, 3.55, 6.1, 2.95, "原始订单表", { frame: true, caption: "原始订单表节选：红色为取消订单，黄色为缺失客户编号" });

  } // FULL
  s = page(S2, "研究方法框架",
    "研究分为四个步骤：数据清洗、客户分群、流失预测与时间规律分析。流失预测中，特征窗口与标签窗口在时间上不重叠，避免信息泄露。");
  const steps = [
    ["FaBroom", "数据清洗", ["两份数据集", "去重、去退货", "抵消被取消订单"]],
    ["FaLayerGroup", "客户分群", ["RFM 对数变换", "K-Means 聚类", "轮廓系数选 K"]],
    ["FaUserClock", "流失预测", ["RFM + 7 个新特征", "随机森林 / XGBoost", "90 天流失定义"]],
    ["FaChartLine", "时间规律", ["季节分解、节日效应", "Holt-Winters / SARIMA", "备货预警与回测"]],
  ];
  steps.forEach(([ic, t, d], i) => {
    const x = 0.6 + i * 3.1;
    panel(s, x, 1.85, 2.85, 3.3, `步骤${i + 1}_底`);
    badge(s, x + 0.3, 2.15, 0.8, ic, i % 2 ? C.accent1 : C.text2, String(i + 1), `步骤${i + 1}`);
    T(s, `0${i + 1}`, { x: x + 1.95, y: 2.2, w: 0.7, h: 0.5, fontSize: 18, bold: true, color: C.accent5, align: "right", objectName: `步骤${i + 1}_序` });
    T(s, t, { x: x + 0.3, y: 3.15, w: 2.4, h: 0.5, fontSize: 19, bold: true, color: C.text2, objectName: `步骤${i + 1}_名` });
    T(s, d.join("\n"), { x: x + 0.3, y: 3.7, w: 2.4, h: 1.3, fontSize: 14, color: "4A5A5A", paraSpaceAfter: 4, objectName: `步骤${i + 1}_说明` });
    if (i < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.88, y: 3.35, w: 0.2, h: 0.3, fill: { color: C.accent5 }, line: { type: "none" }, objectName: `步骤${i + 1}_箭头` });
  });
  panel(s, 0.6, 5.5, 12.1, 1.15, "流失定义_底", "FBEEE3");
  T(s, [{ text: "流失定义：", options: { bold: true, color: C.accent2 } },
    { text: "以 2011-06-09 之前的行为构造特征，此后 90 天内未再购买即记为流失；特征与标签时间不重叠" }],
    { x: 0.9, y: 5.5, w: 11.5, h: 1.15, fontSize: 15, valign: "middle", objectName: "流失定义" });

  // ================= 03 研究结果 =================
  pres.addSection({ title: "研究结果" });
  divider("03", "研究结果", "客户分群、跨平台对比、流失预测与时间规律", "02_客群雷达图.png");
  s = page(S3, "英国客户可划分为四个客群",
    "RFM 经对数变换与标准化后进行 K-Means 聚类，轮廓系数确定 K = 4。流失风险客户占 25.2%，其历史购买较多但近半年未再购买，是挽回工作的重点对象。");
  img(s, "02_客群雷达图.png", 0.6, 1.7, 5.4, 5.1, "客群雷达图", { alignTop: false });
  const segs = [
    ["20.1%", "高价值活跃客户", "最近 16 天内购买，累计 13 次", "VIP 维护", C.accent4],
    ["25.2%", "流失风险客户", "累计约 4 次，但已半年未购买", "召回挽留", C.accent2],
    ["21.1%", "新客户 / 潜力客户", "近期购买，累计约 3 次", "促进复购", C.accent1],
    ["33.7%", "沉睡低价值客户", "约 400 天未购买，仅 1 次", "低成本触达", C.accent5],
  ];
  segs.forEach(([p, n, d, act, col], i) => {
    const y = 1.8 + i * 1.22;
    panel(s, 6.4, y, 6.3, 1.05, `客群${i + 1}_底`);
    T(s, p, { x: 6.6, y, w: 1.4, h: 1.05, fontSize: 24, bold: true, color: col, valign: "middle", objectName: `客群${i + 1}_占比` });
    T(s, [{ text: n, options: { bold: true, fontSize: 17, color: C.text2, breakLine: true } }, { text: d, options: { fontSize: 13, color: "4A5A5A" } }],
      { x: 8.05, y: y + 0.12, w: 3.2, h: 0.85, valign: "middle", objectName: `客群${i + 1}_说明` });
    T(s, act, { x: 11.2, y, w: 1.35, h: 1.05, fontSize: 14, bold: true, color: col, align: "right", valign: "middle", objectName: `客群${i + 1}_策略` });
  });

  s = page(S3, "分群过程：选择 K 与四国对比");
  img(s, "02_选K_肘部法_轮廓系数.png", 0.6, 1.75, 5.85, 3.5, "选K图", { frame: true, caption: "K ≥ 3 中 K = 4 的轮廓系数最高（0.364），肘部也约在 4" });
  img(s, "02_四国客群占比对比.png", 6.85, 1.75, 5.85, 3.5, "四国客群图", { frame: true, caption: "法国高价值客户占比最高（31.6%），德国沉睡客户最少（17.0%）" });
  panel(s, 0.6, 5.95, 12.1, 0.85, "四国说明底");
  T(s, "德国、法国客户最近购买更近（R 中位数 48 天、39 天，英国 98 天），消费金额也更高；澳大利亚仅 14 人，对比仅供参考。",
    { x: 0.85, y: 5.95, w: 11.6, h: 0.85, fontSize: 14, valign: "middle", objectName: "四国说明" });

  s = page(S3, "与 GitHub 基线项目的对比",
    "以开源项目 alifialistu/RFMAnalysis-KMeans 为基线，在同一数据上复现其方法。基线的会员等级中 99.7% 的客户落入同一档；改进方法的 Calinski-Harabasz 指数约为基线的 5 倍。");
  img(s, "02b_基线vs改进_群人数分布.png", 0.6, 1.7, 12.1, 3.55, "基线对比图");
  stat(s, 0.6, 5.4, 3.9, "99.7%", "基线“会员等级”：几乎全部客户落入 Bronze", C.accent3, "基线问题");
  stat(s, 4.7, 5.4, 3.9, "4,998 vs 1,006", "聚类质量 CH 指数：改进方法约为基线 5 倍", C.accent4, "CH指数");
  stat(s, 8.8, 5.4, 3.9, "3 处缺陷", "未取对数、F 以行数计、肘部法纳入客户编号", C.accent2, "基线缺陷");

  s = page(S3, "英国与巴西：两类平台的用户画像差异显著",
    "同一方法用于两个平台，结论差异明显。英国以批发型复购客户为主，巴西以一次性零售消费者为主，平台差异远大于巴西各州之间的地区差异。");
  img(s, "03_跨平台用户画像对比.png", 0.6, 1.75, 7.5, 2.3, "跨平台画像图", { frame: true });
  img(s, "03_跨平台客群构成.png", 0.6, 4.3, 7.5, 2.65, "跨平台客群图", { frame: true });
  [["英国：留存导向", "72.4% 的客户发生复购，销售额集中于大客户，运营重点在于维护老客户。", C.accent1],
    ["巴西：复购导向", "约 97% 的用户仅购买一次，销售额分散，运营重点在于促成第二次购买。", C.accent2],
    ["地区差异较小", "巴西四个州之间的客群结构差别很小，平台差异远大于地区差异。", C.accent5]].forEach(([t, d, col], i) => {
    panel(s, 8.3, 1.8 + i * 1.65, 4.4, 1.45, `跨平台${i + 1}_底`);
    T(s, t, { x: 8.55, y: 1.95 + i * 1.65, w: 4.0, h: 0.4, fontSize: 16, bold: true, color: col, objectName: `跨平台${i + 1}_名` });
    T(s, d, { x: 8.55, y: 2.38 + i * 1.65, w: 4.0, h: 0.8, fontSize: 13, color: "4A5A5A", objectName: `跨平台${i + 1}_说明` });
  });

  s = page(S3, "巴西 Olist：用户分群与地区对比");
  img(s, "03_Olist客群雷达图.png", 0.6, 1.75, 5.0, 4.4, "Olist雷达图", { frame: true, caption: "K = 3：复购用户在 F、M 上明显领先" });
  img(s, "03_巴西四州客群占比.png", 6.0, 1.75, 6.7, 3.3, "巴西四州图", { frame: true, caption: "四个州差别不大，地区差异远小于平台差异" });
  bullets(s, ["沉睡一次性用户 76.5%，近期一次性用户 20.5%，高消费复购用户仅 3.0%",
    "绝大多数用户只买一次，运营重点是促成第二次购买"], 6.0, 5.55, 6.7, 1.3, 14, "Olist要点");

  s = page(S3, "流失预测：模型能够提前识别高风险客户",
    "随机森林的 ROC-AUC 为 0.862。模型评分最高的 20% 客户中，94.9% 在之后 90 天确实流失。新增特征“复购率”的重要性最高。");
  stat(s, 0.6, 1.8, 2.85, "0.862", "随机森林 ROC-AUC（XGBoost 0.847）", C.accent1, "AUC");
  stat(s, 3.65, 1.8, 2.85, "94.9%", "风险最高 20% 客户的实际流失比例（整体 68.0%）", C.accent3, "命中率");
  bullets(s, [
    "最重要的特征为新增的“复购率”（活跃月份占比）",
    "加入 7 个新特征后，随机森林 AUC 由 0.848 提升至 0.862",
    "XGBoost 基本无变化，新特征的作用需审慎看待",
  ], 0.6, 3.6, 5.9, 3.0, 15, "流失要点");
  panel(s, 6.75, 1.65, 6.0, 5.2, "重要性图_底");
  s.addChart(pres.charts.BAR, [{ name: "重要性", labels: ["复购率", "R", "M", "F", "平均购买间隔", "购买间隔标准差", "商品种类数"],
    values: [0.296, 0.135, 0.112, 0.090, 0.084, 0.073, 0.068] }],
  { x: 6.9, y: 1.7, w: 5.8, h: 5.1, barDir: "bar", chartColors: [H.accent1], showValue: true, dataLabelPosition: "outEnd",
    dataLabelFormatCode: "0.000", catAxisOrientation: "maxMin", valAxisHidden: true, showLegend: false,
    showTitle: true, title: "特征重要性（两个模型平均）", ...axis(), objectName: "特征重要性图" });

  s = page(S3, "流失模型评估：ROC 曲线与混淆矩阵");
  img(s, "04_ROC曲线.png", 0.6, 1.75, 4.9, 4.55, "ROC图", { frame: true, caption: "加入新特征（实线）的随机森林整体略高" });
  img(s, "04_混淆矩阵.png", 5.9, 1.75, 6.8, 2.95, "混淆矩阵图", { frame: true, caption: "随机森林识别出 675 个流失客户中的 550 个" });
  bullets(s, ["测试集 992 人，阈值 0.5；随机森林 F1 0.841，精确率 0.869，召回率 0.815",
    "另有 83 个留存客户被误判为流失"], 5.9, 5.3, 6.8, 1.5, 14, "评估要点");

  s = page(S3, "时间规律：英国旺季在 9–11 月，巴西在黑色星期五",
    "英国客户以批发商为主，于 9 至 11 月集中进货，黑色星期五与圣诞节当周反而没有增长；巴西以普通消费者为主，黑色星期五当天销售额约为前 30 天日均的 6.4 倍。");
  img(s, "05_节日效应.png", 0.6, 1.7, 12.1, 3.6, "节日效应图");
  stat(s, 0.6, 5.4, 3.9, "+47% ~ +57%", "英国 9–11 月日均销售额高于全年日均（两年一致）", C.accent2, "英国旺季");
  stat(s, 4.7, 5.4, 3.9, "≈ 0%", "英国黑五当天几乎无增长；圣诞前两周 −27%", C.accent1, "英国黑五");
  stat(s, 8.8, 5.4, 3.9, "6.4 倍", "巴西黑五当天销售额 / 前 30 天日均", C.accent3, "巴西黑五");

  s = page(S3, "季节分解与销量预测");
  img(s, "05_季节分解.png", 0.6, 1.75, 6.4, 4.45, "季节分解图", { frame: true, caption: "趋势在每年 9–11 月抬升；一周中周四最高，周六几乎不营业" });
  img(s, "05_预测图.png", 7.35, 1.75, 5.35, 2.0, "预测图", { frame: true, caption: "测试期预测与未来 30 天预测" });
  bullets(s, ["Holt-Winters 与 SARIMA 都抓住了周内起伏，但低估了个别高峰日",
    "未来 30 天预测日均约 £3.5 万，未超过预警线"], 7.35, 4.35, 5.35, 2.0, 14, "预测要点");

  s = page(S3, "销量预测与备货预警",
    "Holt-Winters 的预测误差最低。在 2011 年 45 个时间点的回测中，以去年同期涨幅为依据的预警正确 3 次，优于 Holt-Winters 的 1 次。建议日常补货采用 Holt-Winters，季度备货参考去年同期。");
  panel(s, 0.6, 1.65, 5.6, 5.1, "MAPE图_底");
  s.addChart(pres.charts.BAR, [{ name: "MAPE", labels: ["Holt-Winters", "SARIMA", "上周同一天"], values: [26.7, 33.9, 33.9] }],
    { x: 0.6, y: 1.7, w: 5.6, h: 5.0, barDir: "col", chartColors: [H.accent1], showValue: true, dataLabelPosition: "outEnd",
      dataLabelFormatCode: "0.0\"%\"", valAxisLabelFormatCode: "0\"%\"", valAxisMaxVal: 40, showLegend: false,
      showTitle: true, title: "预测误差 MAPE（越低越准）", ...axis(), objectName: "MAPE图" });
  s.addTable([
    [hdr("预警方法（45 个回测起点）"), hdr("需备货"), hdr("预警正确"), hdr("误报")],
    ["Holt-Winters 预测", "5", "1", "1"],
    [{ text: "去年同期涨幅（同比）", options: { bold: true } }, "5", { text: "3", options: { bold: true, color: C.accent4 } }, "1"],
  ], tableOpt({ x: 6.6, y: 1.85, w: 6.1, colW: [2.9, 1.1, 1.1, 1.0], fontSize: 14, align: "center", rowH: 0.55 }));
  bullets(s, [
    "预警规则：预计未来 30 天日均 > 过去 30 天日均 × 1.5 时，提示提前备货",
    "Holt-Winters 仅捕捉到周内规律，未能提前预警 9 月的销量上升",
    "建议：日常补货采用 Holt-Winters，季度备货参考去年同期",
  ], 6.6, 3.85, 6.1, 2.9, 15, "预警要点");

  // ================= 04 工具化与迭代 =================
  pres.addSection({ title: "工具化与迭代" });
  divider("04", "工具化与迭代", "把研究方法做成任何店铺都能使用的网页版运营助手", "07_网页版_运营看板.png");
  if (FULL) { // 15 分钟版不放这一页，要点并入其他页和备注
  s = page(S4, "应用场景：面向店铺不同岗位",
    "研究成果被整理为运营工具，服务店铺中的不同岗位：管理者查看总览，营销人员按客群制定策略，客服按挽回名单回访，采购人员依据备货预警安排进货。");
  const roles = [
    ["FaUserTie", "店铺管理者", "每月例会", "查看总览：客户规模、模型可信度与备货结论", C.text2],
    ["FaBullhorn", "营销人员", "活动策划前", "按客群制定策略：VIP 专属优惠、流失风险客户召回、新客促进复购", C.accent1],
    ["FaHeadset", "客服人员", "每周", "按挽回名单开展一对一回访（UCI 示例 960 人，高风险标红）", C.accent3],
    ["FaBoxesStacked", "采购与仓储", "旺季之前", "参考备货预警：去年同期涨幅与未来 7 天逐日预测", C.accent2],
  ];
  roles.forEach(([ic, r, w, d, col], i) => {
    const x = 0.6 + (i % 2) * 6.15, y = 1.8 + Math.floor(i / 2) * 2.0;
    panel(s, x, y, 5.95, 1.8, `角色${i + 1}_底`);
    badge(s, x + 0.3, y + 0.42, 0.95, ic, col, String(i + 1), `角色${i + 1}`);
    T(s, [{ text: r, options: { bold: true, color: C.text2 } }, { text: "　" + w, options: { fontSize: 13, color: col } }],
      { x: x + 1.5, y: y + 0.25, w: 4.2, h: 0.45, fontSize: 18, objectName: `角色${i + 1}_名` });
    T(s, d, { x: x + 1.5, y: y + 0.78, w: 4.2, h: 0.85, fontSize: 14, color: "4A5A5A", objectName: `角色${i + 1}_说明` });
  });
  panel(s, 0.6, 5.95, 12.1, 0.8, "新店诊断_底", C.text2);
  T(s, [{ text: "新店与小店诊断：", options: { bold: true, color: C.accent6 } },
    { text: "当绝大多数客户仅购买一次时（如巴西 Olist），工具提示运营重点应为提升复购，而非防止流失。" }],
    { x: 0.9, y: 5.95, w: 11.5, h: 0.8, fontSize: 14, color: C.background1, valign: "middle", objectName: "新店诊断" });

  } // FULL
  s = page(S4, "电商运营助手：任何店铺上传订单表即可使用",
    "工具以网页形式运行于本机：上传订单表，自动识别字段，生成运营看板与 Excel 报表。我们在多家未参与建模的真实店铺上进行了验证，无需修改代码。");
  img(s, "07_网页版_运营看板.png", 0.6, 1.75, 6.3, 5.0, "网页版运营看板", { frame: true });
  const shops = [
    [hdr("店铺（真实数据）"), hdr("客户数"), hdr("流失模型")],
    ["英国 UCI 礼品批发", "5,860", "AUC 0.771，可用"],
    ["巴西 Olist 平台", "93,358", "提示：重点提升复购"],
    ["美国 CDNOW 唱片网店", "23,502", "AUC 0.823，可用"],
    ["台湾 Ta Feng 超市", "32,266", "AUC 0.735，含年龄画像"],
    ...(HM ? [["H&M 服装零售", fmtN(HM.customers), `AUC ${HM.auc}，大规模测试`]] : []),
  ];
  s.addTable(shops, tableOpt({ x: 7.3, y: 1.8, w: 5.4, colW: [2.0, 1.1, 2.3], rowH: 0.5 }));
  bullets(s, [
    "流程：上传订单表 → 自动识别字段 → 运营看板 + Excel 报表",
    "场景：管理者看总览，营销按客群定策略，客服按挽回名单回访，采购看备货预警",
    "模型不可信时自动提示，避免误用名单",
  ], 7.3, HM ? 5.05 : 4.6, 5.4, 1.8, 14, "工具要点");

  // 运营看板的主要图表（两页，截图来自本机运行的网页版）
  s = page(S4, "运营看板（一）：客群构成、挽回名单与客户查询");
  img(s, "10_看板_客群构成.png", 0.6, 1.8, 3.5, 4.3, "看板_客群构成", { frame: true, caption: "客群构成：四个客群的人数占比" });
  img(s, "10_看板_挽回名单.png", 4.4, 1.8, 5.4, 4.3, "看板_挽回名单", { frame: true, caption: "挽回名单：可检索、按风险筛选，高风险标红" });
  img(s, "10_看板_查客户.png", 10.1, 1.8, 2.6, 4.3, "看板_查客户", { frame: true, caption: "客户查询：流失概率与跟进建议" });
  panel(s, 0.6, 6.1, 12.1, 0.7, "看板一_说明底");
  T(s, "示例：英国 UCI 礼品批发店。点击名单中的客户，右侧即显示其客群、最近购买、流失概率与建议措施。",
    { x: 0.85, y: 6.1, w: 11.6, h: 0.7, fontSize: 14, valign: "middle", objectName: "看板一_说明" });

  s = page(S4, "运营看板（二）：备货预警与客群画像");
  img(s, "10_看板_备货预警.png", 0.6, 1.8, 7.3, 4.3, "看板_备货预警", { frame: true, caption: "备货预警：选择 2011-09-05 回看，预计上涨 57%，事后实际上涨 68%" });
  img(s, "10_看板_客群画像_年龄.png", 8.25, 1.8, 4.45, 4.3, "看板_客群画像", { frame: true, caption: "客群画像：各客群的年龄构成（台湾 Ta Feng）" });
  panel(s, 0.6, 6.15, 12.1, 0.65, "看板二_说明底");
  T(s, "备货预警可回看任一历史日期，检验当时的预警是否准确；数据含年龄、性别等属性时，自动生成各客群的属性画像。",
    { x: 0.85, y: 6.15, w: 11.6, h: 0.65, fontSize: 14, valign: "middle", objectName: "看板二_说明" });

  s = page(S4, "运营看板（三）：模型分析");
  img(s, "11_看板_模型分析_上.png", 0.6, 1.7, 6.0, 5.1, "看板_模型分析上", { frame: true, caption: "选 K 曲线、RFM 雷达图、ROC 曲线、混淆矩阵" });
  img(s, "11_看板_模型分析_下.png", 6.75, 1.7, 5.95, 5.1, "看板_模型分析下", { frame: true, caption: "月度与星期规律、趋势分解、预测检验" });

  // 迭代过程：每轮一张卡片（问题 → 改进 → 效果 → 遗留缺陷），三页
  const ITERS = [
    ["基线复现与改进", "R、F、M 分别聚类且未取对数，99.7% 客户落入同一等级", "对数变换 + 三维 K-Means，轮廓系数选 K", "CH 指数 1,006 → 4,998", "仅用 RFM 三个维度"],
    ["数据清洗修正", "时间序列出现异常峰值：被取消的原订单未删除", "取消记录与原订单一一抵消，重算全部结果", "71 个关键数字核对一致", "部分退货仅以退货率反映"],
    ["通用化", "字段名、日期与文件格式写死，无法用于其他店铺", "配置化字段映射与自动识别，兼容多种导出格式", "13 项格式与容错测试通过", "使用前需安装 Python"],
    ["外部验证", "仅在课题数据上验证；“活跃”判定在部分店铺失真", "引入 CDNOW、Ta Feng；“活跃”改为绝对标准", "无需改代码，AUC 0.823 / 0.735", "未在中国大陆电商平台验证"],
    ["结果可信度", "挽回名单的实际效果缺乏检验手段", "A/B 检验工具 + 历史数据 A/A 检验", "p = 0.236，未出现误报", "样本量不足，需真实投放"],
    ["桌面版界面", "需编写配置、执行命令，非技术人员难以使用", "桌面图形界面，选择文件后自动识别字段", "四家店铺字段识别全部正确", "布局拥挤，结果仅在 Excel"],
    ["网页版界面", "桌面界面不直观，缺少可视化", "网页版运营助手：拖入订单表、交互式看板", "四家店铺全流程走通，6 项接口测试通过", "仍需本机 Python 环境"],
    ...(HM ? [["大规模数据", "测试前排查出三处瓶颈：日期解析、Excel 行数、全量训练", "唯一值转换、分层抽样训练、完整名单另存 CSV", `${fmtN(HM.rows)} 行约 ${Math.round(HM.seconds / 60)} 分钟完成`, "大店模型基于抽样训练"]] : []),
    ["看板加入模型分析", "看板只给结论，使用者看不到结论的依据", "看板新增“模型分析”：选 K、ROC、混淆矩阵、季节规律等", "每家店铺自动生成，无需写代码", "截断数据会使预测检验误差偏大（已加提示）"],
  ];
  const ITER_TITLES = ["迭代过程（一）：让结果正确、方法通用", "迭代过程（二）：让结果可信、工具可用", "迭代过程（三）：让工具好用、可扩展"];
  for (let g = 0; g < 3; g++) {
    const part = ITERS.slice(g * 3, g * 3 + 3);
    if (!part.length) break;
    s = page(S4, ITER_TITLES[g]);
    part.forEach(([name, q, fix, eff, gap], k) => {
      const n = g * 3 + k + 1, x = 0.6 + k * 4.1, y = 1.75, w = 3.85, h = 5.0;
      panel(s, x, y, w, h, `迭代${n}_底`);
      badge(s, x + 0.3, y + 0.3, 0.62, null, n <= 2 ? C.accent2 : n <= 5 ? C.accent1 : C.text2, String(n), `迭代${n}`);
      T(s, name, { x: x + 1.08, y: y + 0.3, w: w - 1.3, h: 0.62, fontSize: 18, bold: true, color: C.text2, valign: "middle", objectName: `迭代${n}_名` });
      [["发现的问题", q, C.accent3], ["改进措施", fix, C.text2], ["效果", eff, C.accent4], ["遗留缺陷", gap, "8A6D3B"]].forEach(([lab, txt, col], r) => {
        const yy = y + 1.15 + r * 0.95;
        T(s, lab, { x: x + 0.3, y: yy, w: w - 0.6, h: 0.3, fontSize: 12, bold: true, color: col, objectName: `迭代${n}_${lab}` });
        T(s, txt, { x: x + 0.3, y: yy + 0.3, w: w - 0.6, h: 0.62, fontSize: 13, color: C.text1, objectName: `迭代${n}_${lab}内容` });
      });
    });
  }

  if (FULL) { // 15 分钟版不放这一页，要点并入其他页和备注
  s = page(S4, "界面演进：从桌面窗口到网页看板",
    "同一套分析，最初只能通过命令行运行；第一版桌面窗口实现了功能，但布局拥挤、结果不直观；第二版网页看板提供了拖入文件、自动识别与交互式图表。");
  T(s, "改进前：桌面窗口", { x: 0.6, y: 1.65, w: 4.9, h: 0.4, fontSize: 16, bold: true, color: "6B7B7B", align: "center", objectName: "改进前标题" });
  T(s, "改进后：网页版运营看板", { x: 6.1, y: 1.65, w: 6.6, h: 0.4, fontSize: 16, bold: true, color: C.accent4, align: "center", objectName: "改进后标题" });
  img(s, "06_运营报表工具_双击版.png", 0.6, 2.15, 4.9, 3.6, "改进前_桌面窗口", { frame: true, alignTop: false });
  img(s, "07_网页版_运营看板.png", 6.1, 2.15, 6.6, 3.6, "改进后_网页看板", { frame: true });
  s.addShape(pres.shapes.RIGHT_ARROW, { x: 5.62, y: 3.7, w: 0.38, h: 0.42, fill: { color: C.accent2 }, line: { type: "none" }, objectName: "改进箭头" });
  bullets(s, ["改进前：布局拥挤，风格陈旧，结果只能在 Excel 中查看",
    "改进后：拖入订单表 → 自动识别字段 → 交互式看板；支持名单检索、客户查询与备货曲线回看"], 0.6, 6.0, 12.1, 0.9, 14, "界面对比要点");

  } // FULL
  if (HM) {
    s = page(S4, `大规模数据验证：${fmtN(HM.rows)} 行真实交易`,
      `为检验工具在大型店铺上的可用性，我们使用 H&M 公开交易数据进行压力测试。测试前针对大数据排查并改进了三处瓶颈，全部分析约 ${Math.round(HM.seconds / 60)} 分钟完成，原有店铺的结果保持不变。`);
    stat(s, 0.6, 1.8, 2.85, fmtN(HM.rows), `行交易（${HM.range}）`, C.accent1, "HM行数");
    stat(s, 3.68, 1.8, 2.85, fmtN(HM.customers), "个客户", C.accent1, "HM客户");
    stat(s, 6.76, 1.8, 2.85, `${Math.round(HM.seconds / 60)} 分钟`, `完成全部分析，最高内存 ${HM.peak_gb} GB`, C.accent4, "HM耗时");
    stat(s, 9.84, 1.8, 2.86, String(HM.auc), "流失模型 ROC-AUC", C.accent2, "HMAUC");
    s.addTable([
      [hdr("大数据下的瓶颈"), hdr("改进措施")],
      ["数千万行日期逐条解析，耗时过长", "重复的日期与客户编号只转换一次，再映射回每一行"],
      ["客户数超出 Excel 单页约 104 万行的上限", "Excel 保留风险最高的 10 万行，完整名单另存 CSV"],
      ["百万级客户训练随机森林耗时过长", "按流失比例分层抽样 20 万人训练，对全部客户评分"],
    ], tableOpt({ x: 0.6, y: 3.5, w: 6.5, colW: [2.9, 3.6], fontSize: 13, rowH: 0.62 }));
    T(s, "注：改动前后，四家原有店铺的分析结果逐行一致；H&M 公布的价格经过缩放，本测试不解读金额。",
      { x: 0.6, y: 6.15, w: 6.5, h: 0.6, fontSize: 12, color: "6B7B7B", objectName: "大数据说明" });
    img(s, "09_HM大数据看板.png", 7.45, 3.5, 5.25, 3.0, "HM看板截图", { frame: true, caption: "网页版运营看板：H&M 1,362,281 个客户" });
  }

  // ================= 05 开源与协作 =================
  pres.addSection({ title: "协作与心得" });
  divider("05", "协作与心得", "人机协作的分工，以及我们在探索过程中的体会", "11_看板_模型分析_上.png");
  s = page(S5, "人机协作：AI 编程助手与团队的分工",
    "本项目使用 AI 编程助手 Claude Code 辅助开发。AI 主要承担代码编写、实验运行与文档生成；研究方向、需求与评价标准、问题发现和结果核验由团队负责。");
  const aiRows = [
    [hdr("环节"), hdr("AI 编程助手承担的工作"), hdr("团队承担的工作")],
    ["研究设计", "按既定计划拆分任务", "确定研究问题，解读中期意见，安排优先级"],
    ["代码实现", "编写清洗、建模、时间序列、通用工具与网页版代码", "提出需求，审阅结果，决定是否采纳修改"],
    ["数据获取", "检索公开数据，确认获取方式", "确定使用的数据；对外部数据先检验后使用"],
    ["实验分析", "运行实验、绘图、基线对比与回测", "判断结果合理性，提出“数据时效”“能否用于其他店铺”等问题"],
    ["质量改进", "按意见修改", "指出界面不直观、演示需真实录屏等问题"],
    ["报告撰写", "以脚本生成报告与 PPT，自动核对 71 个数字", "确定结构与重点，最终审定"],
  ];
  s.addTable(aiRows, tableOpt({ x: 0.6, y: 1.75, w: 12.1, colW: [1.6, 5.0, 5.5], rowH: 0.66, fontSize: 14 }));

  s = page(S5, "研究心得",
    "回顾整个探索过程，我们总结了五点心得：问题来自真实使用场景；研究应按正确、通用、易用的顺序推进；模型评价要兼顾可信度；外部数据需先核验；AI 能提高效率，但方向与核验须由研究者负责。");
  const lessons = [
    ["FaMagnifyingGlass", "问题来自真实使用", "清洗缺陷由时间序列异常峰值暴露，客群命名问题在外部店铺验证中发现；仅审阅代码难以发现。", C.accent1],
    ["FaStairs", "先正确，再通用，后易用", "方法 → 工具 → 界面，每一阶段以前一阶段通过真实数据检验为前提。", C.accent2],
    ["FaScaleBalanced", "兼顾准确性与可信度", "除 AUC 外，还进行了历史回测、A/A 检验，并在模型不可信时给出提示。", C.accent4],
    ["FaShieldHalved", "外部数据先核验", "一份看似合适的“中国电商数据”经检验为生成数据；真实数据获取受限时，应如实说明并寻找替代。", C.accent3],
    ["FaRobot", "AI 提效，人负责判断", "AI 显著缩短了开发时间；但方向、标准与核验必须由研究者负责，AI 生成的结果同样需要核对。", C.text2],
  ];
  lessons.forEach(([ic, t, d, col], i) => {
    const big = i < 2, x = big ? 0.6 + i * 6.15 : 0.6 + (i - 2) * 4.1, y = big ? 1.75 : 4.3;
    const w = big ? 5.95 : 3.85, h = big ? 2.3 : 2.4;
    panel(s, x, y, w, h, `心得${i + 1}_底`);
    badge(s, x + 0.3, y + 0.3, 0.7, ic, col, String(i + 1), `心得${i + 1}`);
    T(s, t, { x: x + 1.2, y: y + 0.38, w: w - 1.45, h: 0.5, fontSize: 17, bold: true, color: C.text2, objectName: `心得${i + 1}_名` });
    T(s, d, { x: x + 0.3, y: y + 1.15, w: w - 0.6, h: h - 1.3, fontSize: 13.5, color: "4A5A5A", objectName: `心得${i + 1}_说明` });
  });

  // ================= 06 总结 =================
  pres.addSection({ title: "总结" });
  s = page(S6, "结论与局限");
  s.addNotes(NOTES.结论);
  const endCards = [
    ["FaCircleCheck", "主要结论", ["英国客户可分为 4 个客群，聚类质量约为基线的 5 倍", "英国与巴西复购率分别为 72.4% 与 3.0%，平台差异显著",
      "随机森林流失预测 ROC-AUC 为 0.862", "英国旺季为 9–11 月，巴西高峰在黑色星期五",
      HM ? "运营工具已在五家真实店铺验证，可处理 3,000 万行以上数据" : "运营工具已在四家真实店铺验证"], C.accent4],
    ["FaTriangleExclamation", "局限与改进方向", ["UCI 数据年代较早，客户以批发商为主", "尚未在中国大陆电商平台的真实订单上验证", "挽回名单效果需在真实店铺开展 A/B 测试",
      "工具运行需本机 Python 环境"], C.accent2],
  ];
  endCards.forEach(([ic, t, items, col], i) => {
    const x = 0.6 + i * 6.15;
    panel(s, x, 1.75, 5.95, 5.0, `结尾卡${i + 1}`);
    badge(s, x + 0.35, 2.0, 0.6, ic, col, i ? "!" : "✓", `结尾卡${i + 1}_图标`);
    T(s, t, { x: x + 1.15, y: 2.0, w: 4.5, h: 0.6, fontSize: 20, bold: true, color: C.text2, valign: "middle", objectName: `结尾卡${i + 1}_标题` });
    bullets(s, items, x + 0.4, 2.9, 5.2, 3.7, 15, `结尾卡${i + 1}_内容`);
  });

  s = pres.addSlide({ masterName: "LIGHT", sectionTitle: "总结" });
  s.addNotes(NOTES.致谢);
  T(s, "感谢聆听", { x: 0.9, y: 2.0, w: 7.0, h: 1.2, fontSize: 52, bold: true, color: C.text2, objectName: "致谢" });
  s.addShape(pres.shapes.LINE, { x: 0.9, y: 3.4, w: 1.2, h: 0, line: { color: C.accent2, width: 3 }, objectName: "致谢短线" });
  T(s, "请各位老师与同学批评指正", { x: 0.9, y: 3.6, w: 7.0, h: 0.6, fontSize: 22, color: "4A5A5A", objectName: "致谢副" });
  T(s, "罗祺骞 ｜ 游泓柯　·　数据科学导论 · 澳门城市大学", { x: 0.9, y: 4.6, w: 7.0, h: 0.4, fontSize: 14, color: "6B7B7B", objectName: "致谢成员" });
  panel(s, 9.0, 1.6, 3.4, 4.1, "致谢二维码_底");
  s.addImage({ path: path.join(FIG, "12_GitHub二维码.png"), x: 9.35, y: 1.85, w: 2.7, h: 2.7, altText: "GitHub 二维码", objectName: "致谢二维码" });
  T(s, [{ text: "扫码查看 GitHub 项目", options: { bold: true, color: C.text2, breakLine: true } },
    { text: "代码 · 报告 · 运营工具 · 演示视频", options: { fontSize: 11, color: "6B7B7B" } }],
    { x: 9.0, y: 4.7, w: 3.4, h: 0.85, fontSize: 14, align: "center", valign: "middle", objectName: "致谢二维码说明" });
  T(s, "github.com/kaikkkkkktfufif/ecommerce-rfm-churn", { x: 8.3, y: 5.95, w: 4.8, h: 0.35, fontSize: 12, color: C.accent1, align: "center", objectName: "致谢仓库" });

  await pres.writeFile({ fileName: OUT });
  if (APPLY_THEME) {
    const { applyTheme } = require(APPLY_THEME);
    await applyTheme(OUT, THEME);
  }
  console.log("已生成：" + OUT + `（${pres.slides.length} 页，图标 ${Object.keys(ICONS).length} 个）`);
}

(async () => {
  await loadIcons(["FaArrowTrendUp", "FaBullseye", "FaUserMinus", "FaDatabase", "FaFlask", "FaChartLine", "FaBroom", "FaLayerGroup",
    "FaUserClock", "FaUserTie", "FaBullhorn", "FaHeadset", "FaBoxesStacked", "FaLockOpen", "FaRotate", "FaMagnifyingGlass", "FaStairs",
    "FaScaleBalanced", "FaShieldHalved", "FaRobot", "FaCheck", "FaXmark", "FaPlus", "FaFolderOpen", "FaCircleCheck", "FaTriangleExclamation"]);
  await build();
})();
