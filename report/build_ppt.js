// 生成答辩 PPT：report/汇报PPT.pptx（咨询报告风格：白底、深海军蓝、结论式标题、原生图表）
// 运行：node report/build_ppt.js（需要 npm 包 pptxgenjs@3；主题颜色用 pptx 技能的 apply_theme.js 写入，环境变量 APPLY_THEME 指向它）
// 所有数字来自 outputs/tables/*.csv、outputs/tables/hm_scale_test.json 和期末报告（src/check_report.py 已核对），讲解备注在 report/ppt_notes.js。
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const FIG = path.join(ROOT, "outputs", "figures");
const OUT = path.join(ROOT, "report", "汇报PPT.pptx");
const APPLY_THEME = process.env.APPLY_THEME;

// 配色：深海军蓝为主，灰与浅蓝为辅，少量蓝绿色只用于关键数据
const THEME = {
  name: "Consulting Navy",
  headFontFace: "Microsoft YaHei",
  bodyFontFace: "Microsoft YaHei",
  colors: {
    dk1: "1F2937", lt1: "FFFFFF", dk2: "14284B", lt2: "F3F5F8",
    accent1: "14284B", accent2: "4A6FA5", accent3: "1A9E8F", accent4: "9AA5B4",
    accent5: "DCE6F2", accent6: "B23A3A", hlink: "4A6FA5", folHlink: "6B7280",
  },
};
const H = THEME.colors;
const GRAY = "5F6B7A", LGRAY = "C9CED6", RULE = "D9DEE5";

const git = (c) => execSync(c, { cwd: ROOT, encoding: "utf-8" }).trim();
const NCOMMIT = Number(git("git rev-list --count HEAD"));
const HM = JSON.parse(fs.readFileSync(path.join(ROOT, "outputs", "tables", "hm_scale_test.json"), "utf-8"));
const NOTES = require("./ppt_notes.js");
const fmtN = (x) => Number(x).toLocaleString("en-US");

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 英寸
pres.title = "基于电商数据的用户行为分析与客群分群";
pres.author = "罗祺骞、游泓柯";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

// ---------- 版式 ----------
pres.defineSlideMaster({ title: "PLAIN", background: { color: C.background1 }, objects: [] });
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.62, w: 12.1, h: 0.95, fontSize: 24, bold: true,
      color: C.text2, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.25, y: 7.02, w: 0.45, h: 0.28, fontSize: 9, color: "8A94A3", align: "right" },
});

// ---------- 图标（深蓝圆底白色线条图标；没有图标库时自动省略） ----------
const ICONS = {};
(function loadIcons(names) {
  try {
    const React = require("react"), RDS = require("react-dom/server"), fa = require("react-icons/fa6");
    const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "icons-"));
    for (const n of names) fs.writeFileSync(path.join(dir, n + ".svg"),
      RDS.renderToStaticMarkup(React.createElement(fa[n], { color: "#FFFFFF", size: 256 })).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"').replace(/currentColor/g, "#FFFFFF"));
    fs.writeFileSync(path.join(dir, "conv.py"), "import sys,glob,pymupdf\nfor f in glob.glob(sys.argv[1]+'/*.svg'):\n    pymupdf.open(f,filetype='svg')[0].get_pixmap(alpha=True).save(f[:-4]+'.png')\n");
    execSync(`"${process.env.PYTHON || "python"}" -I "${path.join(dir, "conv.py")}" "${dir}"`, { stdio: "ignore" });
    for (const n of names) ICONS[n] = "image/png;base64," + fs.readFileSync(path.join(dir, n + ".png")).toString("base64");
  } catch (e) { console.log("（没有图标库，图标省略：" + e.message.split("\n")[0] + "）"); }
})(["FaUsers", "FaGlobe", "FaUserClock", "FaCalendarDays", "FaRocket", "FaMagnifyingGlass", "FaChartColumn", "FaScrewdriverWrench",
  "FaCircleCheck", "FaDatabase", "FaStore"]);

// ---------- 小工具 ----------
const SECTIONS = new Set();
const sec = (name) => { if (!SECTIONS.has(name)) { pres.addSection({ title: name }); SECTIONS.add(name); } return name; };
const T = (s, text, o) => s.addText(text, { margin: 0, isTextBox: true, color: C.text1, valign: "top", fontSize: 13, ...o });
const pngSize = (f) => { const b = fs.readFileSync(path.join(FIG, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
function slide(tracker, title, source) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: sec(tracker.split("｜")[0].trim()) });
  T(s, tracker, { x: 0.6, y: 0.28, w: 9, h: 0.28, fontSize: 10.5, color: "8A94A3", charSpacing: 1, objectName: "导航" });
  s.addText(title, { placeholder: "title" });
  if (source) T(s, "来源：" + source, { x: 0.6, y: 7.02, w: 11.2, h: 0.28, fontSize: 9, color: "8A94A3", objectName: "来源" });
  if (NOTES[title]) s.addNotes(NOTES[title]);
  else if (tracker.startsWith("附录")) s.addNotes("备用页：答辩时不主动讲解；老师问到相关内容时翻到这一页，按图下说明回答。");
  else console.log("（缺少备注）" + title);
  return s;
}
function img(s, file, x, y, maxW, maxH, name, opt = {}) {
  const [w, h] = pngSize(file);
  const sc = Math.min(maxW / w, maxH / h);
  const W = w * sc, Hh = h * sc;
  const X = opt.center === false ? x : x + (maxW - W) / 2, Y = opt.middle ? y + (maxH - Hh) / 2 : y;
  s.addShape(pres.shapes.RECTANGLE, { x: X, y: Y, w: W, h: Hh, fill: { color: "FFFFFF" }, line: { color: LGRAY, width: 0.75 }, objectName: name + "_框" });
  s.addImage({ path: path.join(FIG, file), x: X, y: Y, w: W, h: Hh, altText: name, objectName: name });
  if (opt.caption) T(s, opt.caption, { x: X, y: Y + Hh + 0.08, w: W, h: 0.3, fontSize: 10, color: GRAY, objectName: name + "_说明" });
  return { X, Y, W, H: Hh };
}
// “启示”框：浅蓝底，把结论落到行动
function takeaway(s, x, y, w, h, text, label = "启示") {
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: H.accent5 }, line: { type: "none" }, objectName: label + "_底" });
  T(s, [{ text: label + "　", options: { bold: true, color: C.text2 } }, { text, options: { color: C.text1 } }],
    { x: x + 0.2, y, w: w - 0.4, h, fontSize: 13, valign: "middle", objectName: label });
}
// 小标题（栏目名），下方一条细灰线分隔内容
function head(s, text, x, y, w, name) {
  T(s, text, { x, y, w, h: 0.32, fontSize: 13, bold: true, color: C.text2, objectName: name });
  s.addShape(pres.shapes.LINE, { x, y: y + 0.36, w, h: 0, line: { color: RULE, width: 1 }, objectName: name + "_线" });
}
// 咨询风格表格：深蓝表头，正文只有横线
function table(s, rows, opt) {
  const rule = { pt: 0.75, color: RULE }, none = { type: "none" };
  const body = rows.map((r, i) => r.map((c) => {
    const cell = typeof c === "object" ? c : { text: String(c) };
    const o = { ...(cell.options || {}) };
    if (i === 0) Object.assign(o, { bold: true, color: "FFFFFF", fill: { color: H.dk2 } });
    o.border = [none, none, rule, none];
    return { text: cell.text, options: o };
  }));
  s.addTable(body, { fontSize: 12, color: H.dk1, valign: "middle", margin: [3, 6, 3, 6], fill: { color: "FFFFFF" }, ...opt });
}
const axis = (o = {}) => ({
  catAxisLabelColor: GRAY, valAxisLabelColor: GRAY, catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
  catAxisLabelFontSize: 11, valAxisLabelFontSize: 10, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 11, dataLabelColor: H.dk1,
  valGridLine: { color: "E5E8EC", size: 0.75 }, catGridLine: { style: "none" }, catAxisLineColor: LGRAY, valAxisLineShow: false,
  titleFontFace: "+mn-lt", titleColor: H.dk2, titleFontSize: 12, showLegend: false, ...o,
});
const B = (t) => ({ text: t, options: { bold: true } });
function icon(s, name, x, y, d, fill, label) {
  s.addShape(pres.shapes.OVAL, { x, y, w: d, h: d, fill: { color: fill || H.dk2 }, line: { type: "none" }, objectName: label + "_圆" });
  if (ICONS[name]) s.addImage({ data: ICONS[name], x: x + d * 0.25, y: y + d * 0.25, w: d * 0.5, h: d * 0.5, altText: label, objectName: label + "_图标" });
}
const HL = (t) => ({ text: t, options: { bold: true, color: H.accent3 } });

// ---------- 支撑图表页：原始研究图表与工具截图，穿插在对应内容之后 ----------
const P1_ = "研究问题与方法", P2_ = "研究发现", P3_ = "从研究到工具";
const FIGS = {
  数据: [`${P1_}｜数据`, "原始订单表中有取消订单和缺失客户编号，必须先清洗；淘宝数据未登录无法下载",
    [["09_原始订单表节选.png", "UCI 原始订单表节选（红：取消订单；黄：缺失客户编号）"], ["08_天池点下载后.png", "阿里天池“淘宝用户行为”：点击下载提示“未登录”"]], "data/raw/online_retail_II.xlsx；tianchi.aliyun.com/dataset/649"],
  选K: [`${P1_}｜方法`, "选 K：英国与巴西都在 K ≥ 3 中按轮廓系数选择（英国 K = 4，巴西 K = 3）",
    [["02_选K_肘部法_轮廓系数.png", "英国 UCI：K = 4 的轮廓系数 0.364"], ["03_Olist选K_肘部法_轮廓系数.png", "巴西 Olist：K = 3 的轮廓系数 0.418"]], "outputs/tables/02_选K结果.csv、03_Olist选K结果.csv"],
  基线: [`${P2_}｜方法改进`, "基线对比原图：改进方法的 CH 指数约为“RFM 总分”方案的 5 倍",
    [["02b_基线vs改进_群人数分布.png", "各方案的群人数分布"], ["02b_基线vs改进_聚类指标.png", "聚类指标对比（轮廓系数、CH、DB）"], ["08_GitHub_基线半成品项目.png", "基线项目 alifialistu/RFMAnalysis-KMeans"]], "outputs/tables/02b_基线vs改进.csv；github.com/alifialistu/RFMAnalysis-KMeans"],
  跨平台: [`${P2_}｜平台与国家`, "跨平台原图：英国客户反复下单、销售集中；巴西用户几乎只买一次、销售分散",
    [["03_跨平台用户画像对比.png", "跨平台用户画像对比：购买次数、销售集中度、客单价"], ["03_跨平台客群构成.png", "两个平台的客群构成"]], "outputs/tables/03_跨平台对比.csv"],
  四国: [`${P2_}｜平台与国家`, "四国对比：德、法客户购买更近、消费更高，但样本量小，仅供参考",
    [["02_四国RFM分布对比.png", "四国客户 RFM 分布"], ["02_四国客群占比对比.png", "四国客群构成"]], "outputs/tables/02_四国RFM对比.csv、02_四国客群占比.csv"],
  Olist: [`${P2_}｜平台与国家`, "巴西 Olist：76.5% 是沉睡的一次性用户，四个州之间差别很小",
    [["03_Olist客群雷达图.png", "Olist 各用户群 RFM 雷达图"], ["03_巴西四州客群占比.png", "巴西人口最多四州的客群构成"]], "outputs/tables/03_Olist客群画像.csv、03_巴西四州客群占比.csv"],
  特征: [`${P2_}｜流失信号`, "两个模型都把“复购率”排在第一位，XGBoost 对它的依赖尤其明显",
    [["04_特征重要性.png", "特征重要性：随机森林与 XGBoost 分别计算（标“新”的是 RFM 之外的新特征）"]], "outputs/tables/04_特征重要性.csv"],
  节日: [`${P2_}｜时间规律`, "节日效应原图：英国 9–11 月连续两年明显高于其他月份，巴西黑五一枝独秀",
    [["05_节日效应.png", "左：英国 UCI 月销售额（橙色 = 9–11 月）；右：各节日事件与前 365 天、前 30 天日均比较"]], "outputs/tables/05_节日效应.csv"],
  看板1: [`${P3_}｜运营助手`, "看板（一）：客群构成、客群策略、挽回名单与客户查询",
    [["10_看板_客群构成.png", "客群构成"], ["10_看板_客群策略.png", "各客群的画像与策略"], ["10_看板_挽回名单.png", "挽回名单"], ["10_看板_查客户.png", "客户查询"]], "本机运行网页版截图（英国 UCI 示例）"],
  看板2: [`${P3_}｜运营助手`, "看板（二）：备货预警可回看历史日期，并给出模型可信度与客群画像",
    [["10_看板_备货预警.png", "备货预警：回看 2011-09-05"], ["10_看板_模型可信度.png", "模型可信度"], ["10_看板_客群画像_年龄.png", "客群年龄画像（台湾 Ta Feng）"]], "本机运行网页版截图"],
  看板3: [`${P3_}｜运营助手`, "看板（三）：模型分析——选 K、ROC、混淆矩阵、季节规律等",
    [["11_看板_模型分析_上.png", "模型分析（上）：选 K、雷达图、ROC、混淆矩阵"], ["11_看板_模型分析_下.png", "模型分析（下）：月度与星期规律、趋势、预测检验"]], "本机运行网页版截图（英国 UCI 示例）"],
  界面: [`${P3_}｜迭代过程`, "界面演进：从桌面窗口到网页看板，再到千万级数据",
    [["06_运营报表工具_双击版.png", "第一版：桌面窗口"], ["07_网页版_选订单表.png", "网页版：选择订单表"], ["09_HM大数据看板.png", "网页版：H&M 136 万客户"]], "本机运行截图"],
};
function apx(id) {
  const [tracker, title, imgs, src] = FIGS[id];
  const s = slide(tracker, title, src);
  const n = imgs.length, gap = 0.3;
  const wide = imgs.every(([f]) => { const [w, h] = pngSize(f); return w / h > 2.5; });
  if (n === 1) {
    img(s, imgs[0][0], 0.6, 1.8, 12.1, 4.75, "支撑图1", { caption: imgs[0][1] });
  } else if (n === 2 && wide) {  // 两张都很宽：上下排
    imgs.forEach(([f, cap], k) => img(s, f, 0.6, 1.8 + k * 2.5, 12.1, 2.05, "支撑图" + (k + 1), { caption: cap }));
  } else if (n === 3 && imgs.slice(0, 2).every(([f]) => { const [w, h] = pngSize(f); return w / h > 2.5; })) {
    // 前两张很宽：左侧上下排，第三张放右侧
    imgs.slice(0, 2).forEach(([f, cap], k) => img(s, f, 0.6, 1.8 + k * 2.5, 7.9, 2.05, "支撑图" + (k + 1), { caption: cap }));
    img(s, imgs[2][0], 8.8, 1.8, 3.9, 4.65, "支撑图3", { caption: imgs[2][1] });
  } else if (n === 2) {
    const w = (12.1 - gap) / 2;
    imgs.forEach(([f, cap], k) => img(s, f, 0.6 + k * (w + gap), 1.8, w, 4.65, "支撑图" + (k + 1), { caption: cap }));
  } else {
    const cols = n === 3 ? 3 : 2, rows = Math.ceil(n / cols), w = (12.1 - gap * (cols - 1)) / cols, h = (4.85 - 0.45 * rows) / rows;
    imgs.forEach(([f, cap], k) => img(s, f, 0.6 + (k % cols) * (w + gap), 1.8 + Math.floor(k / cols) * (h + 0.45), w, h, "支撑图" + (k + 1), { caption: cap }));
  }
}

const P1 = "研究问题与方法", P2 = "研究发现", P3 = "从研究到工具", P4 = "验证与总结";

// ================= 1 封面 =================
let s = pres.addSlide({ masterName: "PLAIN", sectionTitle: sec("开场") });
s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: 4.4, h: 7.5, fill: { color: H.dk2 }, line: { type: "none" }, objectName: "封面左栏" });
T(s, "数据科学导论\n期末课题答辩", { x: 0.6, y: 0.9, w: 3.4, h: 1.0, fontSize: 16, color: "FFFFFF", bold: true, objectName: "封面课程" });
T(s, "澳门城市大学\n2026 年 12 月", { x: 0.6, y: 6.0, w: 3.4, h: 0.8, fontSize: 12, color: "C9D3E3", objectName: "封面学校" });
T(s, "基于电商数据的\n用户行为分析与客群分群", { x: 5.0, y: 1.6, w: 7.8, h: 1.9, fontSize: 36, bold: true, color: C.text2, valign: "middle", objectName: "封面标题" });
T(s, "RFM 客群分群 · 流失预测 · 时间序列备货预警 · 网页版运营助手", { x: 5.0, y: 3.65, w: 7.8, h: 0.45, fontSize: 16, color: GRAY, objectName: "封面副标题" });
s.addShape(pres.shapes.LINE, { x: 5.0, y: 4.5, w: 7.7, h: 0, line: { color: RULE, width: 1 }, objectName: "封面分隔" });
T(s, [{ text: "汇报人　", options: { color: GRAY } }, { text: "罗祺骞（分群主线）　游泓柯（预测主线）", options: { color: H.dk1 } }],
  { x: 5.0, y: 4.75, w: 7.8, h: 0.4, fontSize: 14, objectName: "封面成员" });
T(s, [{ text: "代码仓库　", options: { color: GRAY } }, { text: "github.com/kaikkkkkktfufif/ecommerce-rfm-churn", options: { color: H.accent2 } }],
  { x: 5.0, y: 5.25, w: 7.8, h: 0.4, fontSize: 14, objectName: "封面仓库" });
s.addNotes(NOTES.封面);

// ================= 2 GitHub 项目 =================
s = slide("项目概览", "项目已全部开源：代码、数据说明、报告与工具，结果均可复现",
  "GitHub 仓库 kaikkkkkktfufif/ecommerce-rfm-churn");
img(s, "08_GitHub_仓库首页.png", 0.6, 1.8, 7.3, 4.9, "仓库截图", { center: false });
head(s, "仓库包含什么", 8.3, 1.8, 4.4, "仓库内容标题");
table(s, [
  ["目录", "内容"],
  ["src/", "研究脚本 01–05：清洗、分群、跨平台、流失预测、时间序列"],
  ["tool/", "网页版运营助手、测试（13 + 6 项）"],
  ["report/", "期末报告与答辩 PPT 的生成脚本"],
  ["video/", "本机真实运行的演示录屏"],
], { x: 8.3, y: 2.3, w: 4.4, colW: [0.9, 3.5], rowH: 0.42, fontSize: 11 });
s.addImage({ path: path.join(FIG, "12_GitHub二维码.png"), x: 8.3, y: 4.75, w: 1.35, h: 1.35, altText: "仓库二维码", objectName: "二维码" });
T(s, [{ text: "可复现", options: { bold: true, color: C.text2, breakLine: true } },
  { text: `${NCOMMIT} 次提交记录完整过程；依次运行 src/01–05 可复现报告中的全部数字，71 个关键数字由脚本自动核对。`, options: { color: H.dk1 } }],
  { x: 9.85, y: 4.75, w: 2.85, h: 1.45, fontSize: 11.5, objectName: "可复现说明" });

// ================= 2b 起点：GitHub 开源半成品 =================
s = slide("项目概览", "我们的起点是 GitHub 上一个只做了 RFM 分群的开源半成品",
  "docs/参考项目.md；基线项目 alifialistu/RFMAnalysis-KMeans（Apache-2.0，2020-10-30 版本）");
img(s, "08_GitHub_基线半成品项目.png", 0.6, 1.8, 4.5, 4.7, "基线项目截图", { center: false, caption: "开源半成品：一个 notebook，只做 RFM + K-Means" });
table(s, [
  ["维度", "开源半成品", "我们的项目"],
  ["数据", "1 份旧数据（Online Retail，约 1 年、54 万行）", "5 个真实数据集：英国、巴西、美国、台湾、H&M"],
  ["分群", "R、F、M 分开聚类、不取对数；99.7% 客户落入同一档", HL("对数变换 + 三维 K-Means；CH 1,006 → 4,998")],
  ["流失预测", "无", HL("随机森林 / XGBoost + 7 个新特征，AUC 0.862")],
  ["时间维度", "无", "季节分解、节日效应、销量预测与备货预警回测"],
  ["验证", "无", "3 家外部店铺、A/A 检验、3,179 万行压力测试"],
  ["落地", "一个 notebook", "网页版运营助手 + Excel 报表，19 项自动测试"],
  ["可复现", "—", "全部开源；71 个关键数字由脚本自动核对"],
], { x: 5.45, y: 1.8, w: 7.25, colW: [1.15, 2.85, 3.25], rowH: [0.42, 0.62, 0.62, 0.5, 0.5, 0.5, 0.5, 0.5], fontSize: 11.5 });

// ================= 3 执行摘要 =================
s = slide("执行摘要", "五点结论：客户可分群、流失可预警、销售有规律，方法已落地为可迁移的工具",
  "outputs/tables/02–05；外部验证与压力测试见第 36–37 页");
const sumRows = [
  ["客户结构", [B("英国客户可分为 4 个客群；"), HL("25.2%"), { text: " 为“流失风险客户”：买过多次，但已半年未再购买。" }]],
  ["平台差异", [B("同一方法，结论因平台而异："), { text: "英国复购率 " }, HL("72.4%"), { text: "，巴西仅 " }, HL("3.0%"), { text: "；前者应重留存，后者应重促成第二单。" }]],
  ["流失预警", [B("随机森林 ROC-AUC 0.862；"), { text: "模型评分最高的 20% 客户中 " }, HL("94.9%"), { text: " 在 90 天内流失（测试集整体为 68.0%）。" }]],
  ["时间规律", [B("英国旺季在 9–11 月"), { text: "（日均高出 47%–57%），巴西黑五当天为前 30 天日均的 6.4 倍；季度备货按同比规则，回测 5 次需备货中命中 3 次。" }]],
  ["落地验证", [B("方法已做成网页版运营助手："), { text: "在 3 家未参与建模的店铺上无需改代码即可运行（AUC 0.735–0.836），并通过 " }, HL("3,179 万行"), { text: " 真实交易的压力测试。" }]],
];
sumRows.forEach(([k, txt], i) => {
  const y = 1.85 + i * 0.98;
  icon(s, ["FaUsers", "FaGlobe", "FaUserClock", "FaCalendarDays", "FaRocket"][i], 0.62, y + 0.12, 0.56, i === 4 ? H.accent3 : H.dk2, `摘要${i + 1}`);
  T(s, k, { x: 1.25, y, w: 1.6, h: 0.8, fontSize: 15, bold: true, color: C.text2, valign: "middle", objectName: `摘要${i + 1}_名` });
  T(s, txt, { x: 3.0, y, w: 9.7, h: 0.8, fontSize: 14, valign: "middle", objectName: `摘要${i + 1}_内容` });
  if (i < sumRows.length - 1) s.addShape(pres.shapes.LINE, { x: 0.6, y: y + 0.89, w: 12.1, h: 0, line: { color: RULE, width: 0.75 }, objectName: `摘要${i + 1}_线` });
});

// ================= 4 汇报结构 =================
s = slide("汇报结构", "汇报按“发现问题 → 研究方法 → 研究发现 → 产品化 → 验证”的顺序展开");
[[P1, "三个运营痛点、中期意见带来的调整、五个数据集、方法设计", "第 6–11 页"],
  [P2, "客户分群与基线对比、跨平台差异、流失预测与模型评估、时间规律与备货", "第 12–26 页"],
  [P3, "运营助手如何服务四类岗位；现场演示视频；九轮迭代与三个关键突破", "第 27–35 页"],
  [P4, "外部店铺验证、大规模压力测试、Claude 协助解决的问题、结论与反思", "第 36–40 页"]].forEach(([t, d, p], i) => {
  const x = 0.6 + i * 3.08;
  icon(s, ["FaMagnifyingGlass", "FaChartColumn", "FaScrewdriverWrench", "FaCircleCheck"][i], x, 2.0, 0.62, i === 1 ? H.accent3 : H.dk2, `结构${i + 1}`);
  T(s, String(i + 1).padStart(2, "0"), { x: x + 0.8, y: 2.0, w: 1.5, h: 0.62, fontSize: 26, bold: true, color: i === 1 ? H.accent3 : H.accent2, valign: "middle", objectName: `结构${i + 1}_号` });
  s.addShape(pres.shapes.LINE, { x, y: 2.8, w: 2.85, h: 0, line: { color: H.dk2, width: 2 }, objectName: `结构${i + 1}_线` });
  T(s, t, { x, y: 2.95, w: 2.85, h: 0.45, fontSize: 18, bold: true, color: C.text2, objectName: `结构${i + 1}_名` });
  T(s, d, { x, y: 3.5, w: 2.75, h: 1.4, fontSize: 13, color: H.dk1, objectName: `结构${i + 1}_说明` });
  T(s, p, { x, y: 5.0, w: 2.75, h: 0.3, fontSize: 11, color: GRAY, objectName: `结构${i + 1}_页` });
});

// ================= 5 研究问题 =================
s = slide(`${P1}｜研究问题`, "三个运营痛点对应三个可以用交易数据回答的研究问题", "中期答辩方案；期末报告第 1 章");
table(s, [
  ["运营痛点", "研究问题", "研究方法", "期望产出"],
  ["营销资源平均分配，高价值客户未被重点维护", B("客户由哪些群体构成？"), "RFM 指标 + K-Means 聚类", "客群画像与分群策略"],
  ["客户流失往往在离开之后才被发现", B("哪些客户可能流失？"), "RFM + 7 个行为特征；随机森林 / XGBoost", "流失概率与挽回名单"],
  ["备货依赖经验，旺季缺货或淡季积压", B("销售何时出现高峰？"), "季节分解、节日效应；Holt-Winters / SARIMA", "备货预警规则"],
], { x: 0.6, y: 1.85, w: 12.1, colW: [3.4, 2.7, 3.4, 2.6], rowH: [0.45, 0.85, 0.85, 0.85], fontSize: 13 });
takeaway(s, 0.6, 5.35, 12.1, 0.95, "三个问题共用同一份订单数据，结果可以串成一条运营链：先分群定策略，再用流失概率排序挽回对象，最后按季节规律安排备货。", "思路");

// ================= 6 中期 → 期末 =================
s = slide(`${P1}｜中期意见`, "中期意见使研究从单一数据集扩展为多平台、带时间维度的研究",
  "老师反馈（录音 2026-10-16）；中期答辩方案");
table(s, [
  ["中期老师意见", "我们的调整", "对应页"],
  ["数据集较单一，应覆盖不同国家和平台", "新增巴西 Olist 零售平台；英、德、法、澳四国对比；另用 3 家外部店铺验证", "第 8、15–18、36 页"],
  ["不要只用常用模型和特征", "RFM 之外新增 7 个行为特征；以 GitHub 开源项目为基线对比；增加 A/B 检验工具", "第 13–14、19–22 页"],
  ["加入时间维度和时序模型", "季节分解、节日效应、Holt-Winters 与 SARIMA 预测、同比备货预警回测", "第 23–26 页"],
], { x: 0.6, y: 1.85, w: 7.9, colW: [2.6, 4.1, 1.2], rowH: [0.45, 0.95, 0.95, 0.95], fontSize: 12.5 });
head(s, "中期计划的三项产出", 8.95, 1.85, 3.75, "产出标题");
[["客群画像", "完成：英国 4 群 + 四国、跨平台对比"], ["流失预测模型", "完成：AUC 0.862，新增 7 个特征"], ["运营策略", "完成，并进一步做成网页版运营助手"]].forEach(([t, d], i) => {
  const y = 2.4 + i * 0.95;
  T(s, "✓", { x: 8.95, y, w: 0.35, h: 0.4, fontSize: 16, bold: true, color: H.accent3, objectName: `产出${i + 1}_勾` });
  T(s, [{ text: t, options: { bold: true, color: C.text2, breakLine: true } }, { text: d, options: { color: GRAY, fontSize: 11.5 } }],
    { x: 9.35, y, w: 3.35, h: 0.85, fontSize: 13, objectName: `产出${i + 1}` });
});

// ================= 7 数据 =================
s = slide(`${P1}｜数据`, "五个真实数据集分别承担主分析、外部验证和规模测试三种角色", "docs/数据说明.md；tool/使用说明.md；outputs/tables/hm_scale_test.json");
table(s, [
  ["角色", "数据集", "类型 / 地区", "时间范围", "规模"],
  [B("主分析"), "UCI Online Retail II", "礼品批发 · 英国为主（41 个国家和地区）", "2009-12 至 2011-12", "106.7 万行 → 清洗后 77.3 万行；5,860 个客户"],
  [B("主分析"), "Olist", "电商平台零售 · 巴西", "2016 至 2018", "96,478 个已交付订单；93,358 个用户"],
  [B("外部验证"), "CDNOW", "网上唱片店 · 美国", "1997-01 至 1998-06", "23,502 个客户"],
  [B("外部验证"), "大丰（Ta Feng）", "超市 · 台湾（含年龄段）", "2000-11 至 2001-02", "32,266 个客户"],
  [B("规模测试"), "H&M", "服装零售 · 线上与门店", "2018-09 至 2020-09", `${fmtN(HM.rows)} 行；${fmtN(HM.customers)} 个客户`],
], { x: 0.6, y: 1.85, w: 12.1, colW: [1.3, 2.3, 3.3, 2.0, 3.2], rowH: 0.5, fontSize: 12.5 });
head(s, "评估后未采用", 0.6, 5.15, 12.1, "未采用标题");
T(s, [{ text: "阿里天池“淘宝用户行为”：", options: { bold: true } }, { text: "需登录并完成学生认证；且只有点击、购买等行为，没有金额字段，无法计算 RFM 的 M。", options: { breakLine: true } },
  { text: "来源不明的“中国电商订单数据”：", options: { bold: true } }, { text: "10 种商品、5 种渠道与支付方式的订单数近乎相等，双十一无峰值，判定为程序生成的数据。" }],
  { x: 0.6, y: 5.62, w: 12.1, h: 0.95, fontSize: 12.5, paraSpaceAfter: 6, objectName: "未采用说明" });

apx("数据");

// ================= 8 方法 =================
s = slide(`${P1}｜方法`, "四步流程中的四个关键设计，保证结论可信、可复现", "src/01_clean.py – src/05_timeseries.py");
["数据清洗", "客户分群", "流失预测", "时间规律"].forEach((t, i) => {
  const x = 0.6 + i * 3.08;
  s.addShape(pres.shapes.CHEVRON, { x, y: 1.85, w: 2.95, h: 0.62, fill: { color: ["14284B", "22406E", "4A6FA5", "7894BE"][i] }, line: { type: "none" }, objectName: `流程${i + 1}` });
  T(s, t, { x: x + 0.3, y: 1.85, w: 2.35, h: 0.62, fontSize: 15, bold: true, color: "FFFFFF", align: "center", valign: "middle", objectName: `流程${i + 1}_名` });
});
[["抵消被整单取消的原订单", "只删除取消记录会留下原订单，造成虚假销量峰值；按客户、商品、单价一一抵消，共 6,091 行（£612,901）。"],
  ["对数变换 + 三维 K-Means", "RFM 高度右偏，先取对数再标准化；K 在 3–6 中按轮廓系数选择（K=2 更高，但只分两群不足以支撑运营分层）。"],
  ["特征与标签时间分离", "以 2011-06-09 之前的行为构造特征，之后 90 天内未购买记为流失，避免“用未来预测未来”。"],
  ["两种预警方法回测比较", "Holt-Winters 与“去年同期涨幅”在 2011 年 45 个起点上回测，比较命中、漏报与误报。"]].forEach(([t, d], i) => {
  const x = 0.6 + i * 3.08;
  T(s, t, { x, y: 2.75, w: 2.85, h: 0.65, fontSize: 14, bold: true, color: C.text2, objectName: `设计${i + 1}_名` });
  T(s, d, { x, y: 3.45, w: 2.85, h: 2.0, fontSize: 12.5, color: H.dk1, objectName: `设计${i + 1}_说明` });
});
takeaway(s, 0.6, 5.7, 12.1, 0.8, "四个设计分别保证数据正确、聚类有效、预测无泄露、预警可检验，后面每个研究发现都建立在它们之上。", "说明");

apx("选K");

// ================= 9 客群 =================
s = slide(`${P2}｜客户分群`, "四分之一的英国客户处于流失风险：曾经买得多，但已半年未再购买", "outputs/tables/02_UCI客群画像.csv（中位数）；outputs/figures/02_客群雷达图.png");
img(s, "02_客群雷达图.png", 0.6, 1.8, 5.3, 4.35, "客群雷达图", { caption: "各客群 RFM 雷达图（越靠外越好）" });
table(s, [
  ["客群", "占比", "最近购买", "购买次数", "消费 £", "运营策略"],
  ["高价值活跃客户", "20.1%", "16 天", "13", "5,005", "VIP 维护"],
  [HL("流失风险客户"), HL("25.2%"), HL("184 天"), HL("4"), HL("1,449"), HL("召回 + 回访")],
  ["新客户 / 潜力客户", "21.1%", "23 天", "3", "725", "促成第二单"],
  ["沉睡低价值客户", "33.7%", "402 天", "1", "269", "低成本群发"],
], { x: 6.3, y: 1.9, w: 6.4, colW: [1.7, 0.75, 0.95, 0.9, 0.75, 1.35], rowH: 0.5, fontSize: 12 });
takeaway(s, 6.3, 4.75, 6.4, 1.2, "流失风险客户的消费中位数是新客户的 2 倍，而沉睡客户价值最低——挽回资源应优先投向这 1,474 人，而非平均发放。");

// ================= 10 基线对比 =================
s = slide(`${P2}｜方法改进`, "改进方法把基线“一档独大”的分层，变成四个规模均衡的客群",
  "outputs/tables/02b_基线vs改进.csv；基线项目 alifialistu/RFMAnalysis-KMeans（Apache-2.0）");
s.addChart(pres.charts.BAR, [{ name: "基线", labels: ["Bronze", "Silver", "Gold"], values: [99.7, 0.3, 0.0] }], {
  x: 0.6, y: 1.8, w: 3.6, h: 3.3, barDir: "col", chartColors: [H.accent4], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0.0"%"',
  valAxisMaxVal: 110, valAxisHidden: true, showTitle: true, title: "基线：会员等级（只看 M）", ...axis({ valGridLine: { style: "none" } }), objectName: "基线分布图" });
s.addChart(pres.charts.BAR, [{ name: "改进", labels: ["沉睡", "流失风险", "新客户", "高价值"], values: [33.7, 25.2, 21.1, 20.1] }], {
  x: 4.4, y: 1.8, w: 3.6, h: 3.3, barDir: "col", chartColors: [H.dk2], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: '0.0"%"',
  valAxisMaxVal: 110, valAxisHidden: true, showTitle: true, title: "改进：对数变换 + 三维 K-Means", ...axis({ valGridLine: { style: "none" } }), objectName: "改进分布图" });
table(s, [
  ["方案", "群数", "轮廓", "CH", "最大群"],
  ["基线：RFM 总分", "6", "0.039", "1,006", "56.7%"],
  ["基线：会员等级", "3", "0.580", "94", "99.7%"],
  [HL("改进方法"), HL("4"), HL("0.364"), HL("4,998"), HL("33.7%")],
], { x: 8.35, y: 1.9, w: 4.35, colW: [1.45, 0.55, 0.8, 0.75, 0.8], rowH: 0.48, fontSize: 11.5 });
T(s, "注：会员等级的轮廓系数更高，但 99.7% 的客户落在同一档——单看轮廓系数会误判分群质量。CH 指数在同一评价空间下计算。",
  { x: 8.35, y: 4.0, w: 4.35, h: 1.1, fontSize: 10.5, color: GRAY, objectName: "基线注" });
head(s, "基线的三个问题与改进", 0.6, 5.35, 12.1, "基线问题标题");
T(s, [{ text: "① 不取对数：", options: { bold: true } }, { text: "极端大客户把分档拉偏；　" }, { text: "② F 以行数计：", options: { bold: true } }, { text: "一单多件被算成多次购买；　" },
  { text: "③ 肘部法纳入客户编号：", options: { bold: true } }, { text: "编号被当作特征参与聚类。改进方法三项均已修正。" }],
  { x: 0.6, y: 5.85, w: 12.1, h: 0.7, fontSize: 12.5, objectName: "基线问题" });

apx("基线");

// ================= 11 跨平台 =================
s = slide(`${P2}｜平台与国家`, "平台差异远大于国家差异：英国以反复购买为主，巴西 97% 的用户只买一次",
  "outputs/tables/03_跨平台购买次数分布.csv、03_跨平台对比.csv、02_四国客群占比.csv、03_巴西四州客群占比.csv");
s.addChart(pres.charts.BAR, [
  { name: "英国 UCI（批发）", labels: ["1 次", "2 次", "3–4 次", "5–9 次", "10 次以上"], values: [27.6, 16.2, 19.6, 20.1, 16.5] },
  { name: "巴西 Olist（零售）", labels: ["1 次", "2 次", "3–4 次", "5–9 次", "10 次以上"], values: [97.0, 2.8, 0.2, 0.0, 0.0] },
], { x: 0.6, y: 1.8, w: 6.6, h: 4.2, barDir: "col", barGrouping: "clustered", chartColors: [H.dk2, H.accent4], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: '0.0"%"', valAxisMaxVal: 110, valAxisHidden: true, showTitle: true, title: "用户按购买次数的分布（%）",
  ...axis({ dataLabelFontSize: 9.5, showLegend: true, legendPos: "b", legendFontFace: "+mn-lt", legendFontSize: 11, legendColor: H.dk1, valGridLine: { style: "none" } }), objectName: "购买次数图" });
table(s, [
  ["指标", "英国 UCI", "巴西 Olist"],
  ["复购率（买过 ≥2 次）", HL("72.4%"), HL("3.0%")],
  ["前 10% 用户贡献销售额", "63.2%", "38.3%"],
  ["复购用户首两单间隔（中位数）", "56 天", "28 天"],
], { x: 7.6, y: 1.9, w: 5.1, colW: [2.5, 1.3, 1.3], rowH: 0.45, fontSize: 12 });
head(s, "国家与地区之间差异较小", 7.6, 3.95, 5.1, "国家标题");
T(s, [{ text: "英德法澳：", options: { bold: true } }, { text: "法国高价值客户占比最高（31.6%），德国沉睡客户最少（17.0%）；但德、法各约 100 人，澳大利亚仅 14 人，仅供参考。", options: { breakLine: true } },
  { text: "巴西四州：", options: { bold: true } }, { text: "复购率均在 2.9%–3.3% 之间。" }],
  { x: 7.6, y: 4.45, w: 5.1, h: 1.55, fontSize: 12, paraSpaceAfter: 6, objectName: "国家说明" });
takeaway(s, 0.6, 6.15, 12.1, 0.65, "复购高的店铺应把精力放在留住老客户；复购低的店铺，流失预测意义有限，重点是促成第二次购买。");

apx("跨平台");
apx("四国");
apx("Olist");

// ================= 12 流失预测 =================
s = slide(`${P2}｜流失预测`, "流失模型能把挽回资源集中到真正会流失的客户：前 20% 中 94.9% 确实流失",
  "outputs/tables/04_模型结果.csv；期末报告第 5 章（测试集 992 人，阈值 0.5）");
s.addChart(pres.charts.BAR, [{ name: "实际流失比例", labels: ["测试集整体", "模型评分最高的 20%"], values: [68.0, 94.9] }], {
  x: 0.6, y: 1.8, w: 4.6, h: 3.9, barDir: "col", chartColors: [H.accent4, H.accent3], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: '0.0"%"', valAxisMaxVal: 110, valAxisHidden: true, showTitle: true, title: "实际在 90 天内流失的比例",
  ...axis({ valGridLine: { style: "none" } }), objectName: "命中率图" });
table(s, [
  ["特征", "模型", "ROC-AUC", "F1"],
  ["只用 RFM（3 个）", "随机森林", "0.848", "0.835"],
  ["只用 RFM（3 个）", "XGBoost", "0.848", "0.817"],
  [HL("RFM + 7 个新特征"), HL("随机森林"), HL("0.862"), HL("0.841")],
  ["RFM + 7 个新特征", "XGBoost", "0.847", "0.835"],
], { x: 5.6, y: 1.9, w: 7.1, colW: [2.4, 1.6, 1.6, 1.5], rowH: 0.45, fontSize: 12.5 });
T(s, [{ text: "如何理解：", options: { bold: true, color: C.text2 } },
  { text: "AUC 0.862 表示随机取一个流失客户和一个留存客户，模型有 86% 的概率给前者更高的风险分。测试集 675 个流失客户中识别出 550 个，另有 83 个留存客户被误判。" }],
  { x: 5.6, y: 4.3, w: 7.1, h: 1.2, fontSize: 12.5, objectName: "AUC解释" });
takeaway(s, 0.6, 5.95, 12.1, 0.85, "这是离线测试集上的预测能力，不等于实际挽回效果；新特征使随机森林 AUC 提高 0.014，但 XGBoost 未提升，增益应审慎看待。", "注意");

// ================= 12b 模型评估 =================
s = slide(`${P2}｜模型评估`, "ROC 曲线明显高于随机猜测；测试集 675 个流失客户中识别出 550 个",
  "outputs/figures/04_ROC曲线.png、04_混淆矩阵.png（测试集 992 人，阈值 0.5）");
img(s, "04_ROC曲线.png", 0.6, 1.8, 4.6, 4.35, "ROC图", { caption: "ROC 曲线：只用 RFM（虚线）vs 加入 7 个新特征（实线）" });
img(s, "04_混淆矩阵.png", 5.6, 1.8, 7.1, 3.05, "混淆矩阵图", { caption: "混淆矩阵：左为随机森林，右为 XGBoost" });
table(s, [
  ["随机森林（测试集）", "人数", "含义"],
  ["流失且被识别", HL("550"), "挽回名单中真正需要挽回的人"],
  ["流失但未被识别", "125", "漏掉的流失客户"],
  ["留存但被误判为流失", "83", "多发的挽回成本"],
], { x: 5.6, y: 5.25, w: 7.1, colW: [2.4, 1.0, 3.7], rowH: 0.38, fontSize: 11.5 });

// ================= 13 特征 =================
s = slide(`${P2}｜流失信号`, "“复购率”是最强的流失信号：流失客户的活跃月份占比只有留存客户的四成",
  "outputs/tables/04_特征重要性.csv、04_流失vs留存特征中位数.csv");
s.addChart(pres.charts.BAR, [{ name: "重要性", labels: ["复购率（新）", "R 最近购买", "M 消费金额", "F 购买次数", "平均购买间隔（新）", "购买间隔标准差（新）", "商品种类数（新）"],
  values: [0.296, 0.135, 0.112, 0.090, 0.084, 0.073, 0.068] }], {
  x: 0.6, y: 1.8, w: 6.2, h: 4.5, barDir: "bar", chartColors: [H.dk2], showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.000",
  catAxisOrientation: "maxMin", valAxisHidden: true, showTitle: true, title: "特征重要性（随机森林与 XGBoost 平均）", ...axis({ valGridLine: { style: "none" } }), objectName: "重要性图" });
table(s, [
  ["指标（中位数）", "留存客户", "流失客户"],
  ["复购率（活跃月份占比）", "0.40", HL("0.17")],
  ["距上次购买（天）", "39", HL("204")],
  ["购买次数", "6", "2"],
  ["平均购买间隔（天）", "58", "132"],
  ["买过的商品种类", "79", "30"],
], { x: 7.2, y: 1.9, w: 5.5, colW: [2.5, 1.5, 1.5], rowH: 0.45, fontSize: 12.5 });
takeaway(s, 7.2, 4.9, 5.5, 1.4, "“多久没来”之外，“是否持续地来”更能预示流失。运营上可把“活跃月份明显减少”作为提前干预的信号。");

apx("特征");

// ================= 14 时间规律 =================
s = slide(`${P2}｜时间规律`, "英国销售由批发旺季驱动（9–11 月），巴西由节日驱动（黑色星期五）",
  "outputs/tables/05_节日效应.csv（营业日日均）");
s.addChart(pres.charts.BAR, [{ name: "比前 365 天日均高出", labels: ["9–11 月旺季 2010", "9–11 月旺季 2011", "黑五当天 2010", "黑五当天 2011", "圣诞前两周 2010"],
  values: [57.2, 46.7, 3.1, -4.1, -27.4] }], {
  x: 0.6, y: 1.8, w: 7.0, h: 4.3, barDir: "bar", chartColors: [H.dk2, H.dk2, H.accent4, H.accent4, H.accent6], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: '+0.0"%";-0.0"%"', valAxisHidden: true, valAxisMinVal: -40, valAxisMaxVal: 75, catAxisOrientation: "maxMin", catAxisLabelPos: "low",
  showTitle: true, title: "英国 UCI：事件期日均销售额比前 365 天高出（%）", ...axis({ valGridLine: { style: "none" } }), objectName: "英国节日图" });
head(s, "巴西 Olist：黑色星期五（2017-11-24）", 8.0, 1.85, 4.7, "巴西标题");
T(s, [{ text: "6.4 倍", options: { bold: true, color: H.accent3, fontSize: 28, breakLine: true } }, { text: "当天销售额 / 前 30 天日均", options: { color: GRAY, fontSize: 12, breakLine: true } },
  { text: " ", options: { fontSize: 8, breakLine: true } },
  { text: "10.2 倍", options: { bold: true, color: C.text2, fontSize: 22, breakLine: true } }, { text: "当天销售额 / 前 365 天日均", options: { color: GRAY, fontSize: 12 } }],
  { x: 8.0, y: 2.35, w: 4.7, h: 2.2, objectName: "巴西黑五" });
takeaway(s, 8.0, 4.75, 4.7, 1.35, "英国客户多为批发商，提前在 9–11 月进货，黑五与圣诞当周反而不涨；巴西是普通消费者，黑五是真正的购物节。");

apx("节日");

// ================= 14b 季节分解与预测 =================
s = slide(`${P2}｜季节分解`, "季节分解证实 9–11 月的季节性抬升；预测模型抓住了周内规律，但低估了高峰日",
  "outputs/figures/05_季节分解.png、05_预测图.png");
img(s, "05_季节分解.png", 0.6, 1.8, 6.2, 4.3, "季节分解图", { caption: "英国 UCI 日销售额：原始序列、趋势、周季节、残差" });
img(s, "05_预测图.png", 7.2, 1.8, 5.5, 2.1, "预测图", { caption: "测试期预测对比与未来 30 天预测" });
T(s, [{ text: "趋势：", options: { bold: true } }, { text: "每年 9–11 月明显抬升，圣诞到年初跌到最低。", options: { breakLine: true } },
  { text: "周季节：", options: { bold: true } }, { text: "周四最高（比平均高约 £1.2 万），周六几乎不营业。", options: { breakLine: true } },
  { text: "预测：", options: { bold: true } }, { text: "两个模型都抓住了一周内的起伏，但都低估了个别高峰日；未来 30 天日均约 £3.5 万，未超过预警线（未考虑圣诞停业）。" }],
  { x: 7.2, y: 4.35, w: 5.5, h: 2.3, fontSize: 12.5, paraSpaceAfter: 6, objectName: "季节说明" });

// ================= 15 预测与备货 =================
s = slide(`${P2}｜预测与备货`, "短期补货用 Holt-Winters，季度备货用“去年同期涨幅”：回测中后者命中更多",
  "outputs/tables/05_预测模型对比.csv、05_预警回测汇总.csv（2011 年 45 个起点）");
s.addChart(pres.charts.BAR, [{ name: "MAPE", labels: ["Holt-Winters", "SARIMA", "上周同一天"], values: [26.7, 33.9, 33.9] }], {
  x: 0.6, y: 1.8, w: 5.2, h: 3.9, barDir: "col", chartColors: [H.dk2, H.accent4, H.accent4], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: '0.0"%"', valAxisMaxVal: 40, valAxisHidden: true, showTitle: true, title: "日销售额预测误差 MAPE（越低越好）",
  ...axis({ valGridLine: { style: "none" } }), objectName: "MAPE图" });
table(s, [
  ["预警方法", "发出预警", "预警正确", "漏报", "误报"],
  ["Holt-Winters 预测", "2", "1", "4", "1"],
  [HL("去年同期涨幅（同比）"), HL("4"), HL("3"), HL("2"), HL("1")],
], { x: 6.2, y: 1.9, w: 6.5, colW: [2.5, 1.0, 1.0, 1.0, 1.0], rowH: 0.48, fontSize: 12.5 });
T(s, [{ text: "规则：", options: { bold: true } }, { text: "预计未来 30 天日均超过过去 30 天日均的 1.5 倍，即提示提前备货。回测期内实际需要备货 5 次。", options: { breakLine: true } },
  { text: "原因：", options: { bold: true } }, { text: "Holt-Winters 只学到一周内的起伏，抓不住 9 月的季节性跃升；同比规则直接利用了上一年的旺季信息。" }],
  { x: 6.2, y: 3.55, w: 6.5, h: 2.0, fontSize: 12.5, paraSpaceAfter: 6, objectName: "预警说明" });
takeaway(s, 0.6, 5.95, 12.1, 0.85, "以上均为历史回测，不是真实的备货决策；数据只有两年，未建立年度季节模型。", "注意");

// ================= 16 产品化 =================
s = slide(`${P3}｜运营助手`, "运营助手把三项研究转化为四类岗位的日常决策：上传订单表，即得到答案",
  "tool/web_app.py、tool/使用说明.md");
["上传订单表（CSV / Excel）", "自动识别字段", "用本店数据重新训练", "运营看板 + Excel 报表"].forEach((t, i) => {
  const x = 0.6 + i * 3.08;
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.85, w: 2.75, h: 0.55, fill: { color: i === 3 ? H.dk2 : H.accent5 }, line: { type: "none" }, objectName: `产品流程${i + 1}` });
  T(s, t, { x, y: 1.85, w: 2.75, h: 0.55, fontSize: 12.5, bold: true, color: i === 3 ? "FFFFFF" : H.dk2, align: "center", valign: "middle", objectName: `产品流程${i + 1}_字` });
  if (i < 3) s.addShape(pres.shapes.RIGHT_ARROW, { x: x + 2.8, y: 2.0, w: 0.22, h: 0.25, fill: { color: H.accent4 }, line: { type: "none" }, objectName: `产品箭头${i + 1}` });
});
table(s, [
  ["使用者", "他们关心的问题", "看板给出的答案", "依据的研究方法"],
  ["店铺管理者", "店铺整体怎样？结论能不能信？", "关键指标、客群构成、模型可信度提示", "分群 + 模型评估"],
  ["营销人员", "不同客户该怎么做？", "各客群画像与对应策略", "RFM + K-Means"],
  ["客服人员", "先联系谁？", "挽回名单（按消费排序、高风险标红）、单个客户的流失概率", "随机森林流失预测"],
  ["采购与仓储", "下月多备货还是少备货？", "同比备货预警、未来 7 天逐日预测、可回看历史日期", "同比规则 + Holt-Winters"],
], { x: 0.6, y: 2.7, w: 12.1, colW: [1.6, 3.0, 4.7, 2.8], rowH: 0.52, fontSize: 12.5 });
takeaway(s, 0.6, 5.85, 12.1, 0.9, "工具不绑定任何一份数据：每次都用店铺自己的订单重新训练；当模型不可信（如 99% 客户只买一次）时，会提示“重点应是提高复购”，避免误用名单。", "设计原则");

// ================= 16b 演示视频 =================
s = slide(`${P3}｜现场演示`, "演示：在本机真实运行电商运营助手（约 1.5 分钟）", "video/电商运营助手_演示_2分钟.mp4（本机录屏，完整版见 video/电商运营助手_完整演示.mp4）");
s.addMedia({ type: "video", path: path.join(ROOT, "video", "电商运营助手_演示_2分钟.mp4"), x: 1.9, y: 1.75, w: 8.0, h: 5.0,
  cover: "image/png;base64," + fs.readFileSync(path.join(FIG, "12_演示视频封面.png")).toString("base64"), objectName: "演示视频" });
s.addShape(pres.shapes.RECTANGLE, { x: 1.9, y: 1.75, w: 8.0, h: 5.0, fill: { type: "none" }, line: { color: LGRAY, width: 0.75 }, objectName: "视频边框" });
[["1", "上传订单表，自动识别字段"], ["2", "看板：客群、挽回名单、客户查询"], ["3", "备货预警回看历史日期"], ["4", "模型分析与 Excel 报表"], ["5", "H&M 3,179 万行实测（已快进）"]].forEach(([k, t], i) => {
  T(s, k, { x: 10.3, y: 1.95 + i * 0.9, w: 0.4, h: 0.4, fontSize: 16, bold: true, color: H.accent3, objectName: `演示${k}_号` });
  T(s, t, { x: 10.75, y: 1.95 + i * 0.9, w: 2.0, h: 0.8, fontSize: 12.5, objectName: `演示${k}` });
});

// ================= 17 界面 =================
s = slide(`${P3}｜运营助手`, "看板既给出结论，也给出结论的依据：从客群、名单、备货到模型诊断",
  "本机运行网页版截图（英国 UCI 示例）");
img(s, "07_网页版_运营看板.png", 0.6, 1.8, 6.7, 5.0, "看板截图", { center: false });
img(s, "11_看板_模型分析_上.png", 7.7, 1.8, 5.0, 2.9, "模型分析截图", { center: false });
[["结论", "关键指标、客群策略、挽回名单与客户查询"], ["行动", "备货预警可回看任一历史日期，检验当时的预警是否准确"],
  ["依据", "选 K 曲线、RFM 雷达图、ROC 曲线、混淆矩阵、季节规律、预测检验、地区对比"]].forEach(([k, d], i) => {
  const y = 4.95 + i * 0.62;
  T(s, k, { x: 7.7, y, w: 0.8, h: 0.55, fontSize: 13, bold: true, color: H.accent3, valign: "middle", objectName: `看板要点${i + 1}_名` });
  T(s, d, { x: 8.5, y, w: 4.2, h: 0.55, fontSize: 12, valign: "middle", objectName: `看板要点${i + 1}` });
});

apx("看板1");
apx("看板2");
apx("看板3");

// ================= 18 迭代 =================
s = slide(`${P3}｜迭代过程`, "九轮迭代沿着“结果正确 → 方法通用 → 结论可信 → 工具可用”逐步成熟",
  "期末报告 8.4 节（主要迭代与遗留缺陷）；GitHub 提交记录");
s.addShape(pres.shapes.LINE, { x: 0.6, y: 2.25, w: 12.1, h: 0, line: { color: H.dk2, width: 2 }, objectName: "时间轴" });
[["结果正确", "① 基线复现与改进\n② 数据清洗修正", "CH 指数 1,006 → 4,998；71 个关键数字重新核对一致", true],
  ["方法通用", "③ 字段自动识别与格式兼容\n④ 外部店铺验证", "13 项格式测试通过；CDNOW、Ta Feng 无需改代码", true],
  ["结论可信", "⑤ A/B 检验工具与 A/A 验证", "两组均未干预时 p = 0.236，未出现误报", false],
  ["工具可用、可扩展", "⑥ 桌面版　⑦ 网页版\n⑧ 大规模数据优化\n⑨ 看板加入模型分析", "3,179 万行约 6 分钟完成；看板给出结论依据", true]].forEach(([t, items, eff, key], i) => {
  const x = 0.6 + i * 3.08;
  s.addShape(pres.shapes.OVAL, { x: x + 0.02, y: 2.1, w: 0.3, h: 0.3, fill: { color: key ? H.accent3 : H.accent4 }, line: { color: "FFFFFF", width: 2 }, objectName: `阶段${i + 1}_点` });
  T(s, `阶段 ${i + 1}`, { x, y: 1.75, w: 2.8, h: 0.3, fontSize: 10.5, color: GRAY, objectName: `阶段${i + 1}_序` });
  T(s, t, { x, y: 2.55, w: 2.85, h: 0.45, fontSize: 16, bold: true, color: C.text2, objectName: `阶段${i + 1}_名` });
  T(s, items, { x, y: 3.05, w: 2.85, h: 1.3, fontSize: 12.5, color: H.dk1, paraSpaceAfter: 2, objectName: `阶段${i + 1}_迭代` });
  T(s, [{ text: "效果　", options: { bold: true, color: H.accent3 } }, { text: eff }], { x, y: 4.4, w: 2.85, h: 0.9, fontSize: 12, objectName: `阶段${i + 1}_效果` });
});
takeaway(s, 0.6, 5.6, 12.1, 1.1, "每一轮都由真实使用中暴露的问题触发，而不是事先规划好的功能清单。绿色节点所在阶段包含三个关键突破（第 35 页展开）；第 ⑤ 轮让工具具备检验效果的能力，但真实投放尚未进行。", "读法");

apx("界面");

// ================= 19 关键突破 =================
s = slide(`${P3}｜关键突破`, "三个关键突破都源于真实使用中暴露的问题，并各自留下了需要说明的局限",
  "期末报告 8.4–8.5 节；tool/tests/run_tests.py、tool/tests/scale_test.py");
table(s, [
  ["突破", "问题是如何发现的", "解决方案", "效果", "仍存在的局限"],
  [B("数据清洗修正"), "时间序列里出现异常峰值：只删取消记录，被取消的原订单还在", "取消记录与原订单按客户、商品、单价一一抵消，重算全部结果", "6,091 行被抵消；71 个关键数字重新核对一致", "部分退货不删除，只用退货率特征反映"],
  [B("从课题数据到任意店铺"), "字段与格式写死；换到 CDNOW 后，沉睡客户多导致“活跃”被误判", "配置化字段映射与自动识别；“活跃”改为流失窗口内的绝对标准", "3 家未参与建模的店铺无需改代码，AUC 0.735–0.836", "尚未在中国大陆电商平台的真实订单上验证"],
  [B("支撑千万级数据"), "规划 H&M 测试时排查出三处瓶颈：日期逐行解析、超出 Excel 行数、全量训练", "重复值只转换一次；按流失比例抽样 20 万人训练；完整名单另存 CSV", `${fmtN(HM.rows)} 行约 6 分钟完成，原有店铺结果逐行一致`, "大店模型基于抽样训练；本机压力测试，非生产部署"],
], { x: 0.6, y: 1.85, w: 12.1, colW: [1.7, 2.9, 2.9, 2.4, 2.2], rowH: [0.45, 1.25, 1.25, 1.25], fontSize: 12 });

// ================= 20 外部验证 =================
s = slide(`${P4}｜外部验证`, "外部验证：三家未参与建模的店铺无需改代码，AUC 0.735–0.836",
  "tool/tests/run_tests.py、web_test.py；outputs/tables/hm_scale_test.json；期末报告 7.5 节");
table(s, [
  ["店铺", "是否参与建模", "客户数", "流失模型 AUC", "工具给出的结论"],
  ["英国 UCI 礼品批发", "是", "5,860", "0.771*", "模型可用；挽回名单 960 人"],
  ["巴西 Olist 平台", "是", "93,358", "0.56", "提示：几乎所有客户只买一次，重点是提高复购"],
  [B("美国 CDNOW 唱片网店"), "否", "23,502", HL("0.823"), "模型可用"],
  [B("台湾 Ta Feng 超市"), "否", "32,266", HL("0.735"), "模型可用（30 天窗口）；输出年龄画像"],
  [B("H&M 服装零售"), "否", fmtN(HM.customers), HL(String(HM.auc)), "模型可用（抽样 20 万人训练）"],
], { x: 0.6, y: 1.85, w: 8.1, colW: [2.1, 1.1, 1.15, 1.15, 2.6], rowH: 0.52, fontSize: 12 });
T(s, "* 工具以“数据最后一天往前 90 天”为训练窗口，与第 19 页的固定窗口（2011-06-09）不同，因此 0.771 与 0.862 不可直接比较。",
  { x: 0.6, y: 5.0, w: 8.0, h: 0.6, fontSize: 10.5, color: GRAY, objectName: "口径注" });
head(s, "结果能否被检验：A/A 测试", 9.0, 1.85, 3.7, "AA标题");
T(s, [{ text: "把挽回名单随机分成两组、都不干预，用历史数据比较回购率：", options: { breakLine: true } },
  { text: "p = 0.236", options: { bold: true, color: H.accent3, fontSize: 20, breakLine: true } },
  { text: "工具正确判断“看不出差别”，没有把随机波动误报为效果。", options: { breakLine: true } },
  { text: " ", options: { fontSize: 6, breakLine: true } },
  { text: "局限：", options: { bold: true } }, { text: "每组只有 567 人，少于检测 5 个百分点提升所需的 1,383 人；真实挽回效果仍需在店铺中投放验证。" }],
  { x: 9.0, y: 2.35, w: 3.7, h: 3.9, fontSize: 12, objectName: "AA说明" });

// ================= 21 大规模 =================
s = slide(`${P4}｜规模测试`, `${fmtN(HM.rows)} 行、${fmtN(HM.customers)} 个客户的真实交易，本机约 6 分钟完成全部分析`,
  "outputs/tables/hm_scale_test.json；tool/tests/scale_test.py（命令行）与网页版实测");
table(s, [
  ["指标", "结果"],
  ["交易行数 / 文件大小", `${fmtN(HM.rows)} 行 / ${HM.file_gb} GB`],
  ["客户数 / 时间范围", `${fmtN(HM.customers)} / 2018-09 至 2020-09`],
  ["耗时（命令行 / 网页版）", "约 6.0 分钟 / 约 5.6 分钟"],
  ["最高内存（32 GB 电脑）", `${HM.peak_gb} GB`],
  ["客群 / 流失模型 AUC", `${HM.k} 群 / ${HM.auc}`],
], { x: 0.6, y: 1.85, w: 5.6, colW: [2.4, 3.2], rowH: 0.48, fontSize: 12.5 });
T(s, "说明：H&M 公布的价格经过缩放，本测试只检验工具的可用性与模型效果，不解读金额；这是本机压力测试，不是生产环境部署。",
  { x: 0.6, y: 4.95, w: 5.6, h: 0.8, fontSize: 11, color: GRAY, objectName: "HM说明" });
img(s, "09_HM大数据看板.png", 6.6, 1.85, 6.1, 3.85, "HM看板", { center: false, caption: "网页版运营看板：H&M 1,362,281 个客户（本机运行截图）" });
takeaway(s, 0.6, 6.05, 12.1, 0.75, "改动前后，原有四家店铺的分析结果逐行一致——性能优化没有改变任何结论。", "验证");

// ================= 22 Claude 协助 =================
s = slide(`${P4}｜人机协作`, "Claude 作为编程助手帮我们解决了七个具体问题；方向、判断与验收由团队负责",
  "GitHub 提交记录；期末报告 8.4–8.6 节");
table(s, [
  ["遇到的问题", "Claude 怎么帮", "结果"],
  ["销量曲线出现异常峰值，原因不明", "定位到“被取消的原订单没有删除”，写出一一抵消的清洗规则", "6,091 行修正，全部结果重算"],
  ["报告数字多，容易抄错", "编写核对脚本，自动比对报告与代码输出", "发现并修正 2 处舍入错误，71 个数字一致"],
  ["代码只能读课题数据", "实现字段自动识别与多种格式兼容，并编写自动测试", "3 家外部店铺无需改代码"],
  ["找不到免登录的外部数据", "检索公开数据，检查来源与分布", "找到 CDNOW、Ta Feng、H&M；识别出一份生成数据"],
  ["3,000 多万行数据跑不动", "排查日期解析、Excel 行数、全量训练三处瓶颈", "约 6 分钟完成，结果逐行一致"],
  ["界面不直观、不好用", "重构为网页版看板，并加入模型分析", "四类岗位可直接使用"],
  ["演示要在本机真实运行", "在本机录屏，自动配音、加字幕并剪辑", "完整版与 1.5 分钟版演示视频"],
], { x: 0.6, y: 1.8, w: 12.1, colW: [3.2, 5.0, 3.9], rowH: [0.42, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], fontSize: 12 });
takeaway(s, 0.6, 5.95, 12.1, 0.8, "团队提出问题、确定方向、判断并验收；Claude 写代码、跑实验、排查问题。体会：AI 让我们做得更多，但结论要由人核对。", "分工");

// ================= 23 结论与局限 =================
s = slide(`${P4}｜结论`, "研究回答了三个问题，也留下三个需要真实业务验证的方向", "期末报告第 9 章");
table(s, [
  ["研究问题", "结论", "局限 / 下一步"],
  [B("客户由哪些群体构成？"), "英国 4 个客群，25.2% 为流失风险客户；平台差异远大于国家差异（复购率 72.4% vs 3.0%）", "只用 RFM 三个维度；UCI 数据较早，客户以批发商为主"],
  [B("哪些客户可能流失？"), "随机森林 AUC 0.862，前 20% 中 94.9% 流失；外部店铺 AUC 0.735–0.836", "离线评估；真实挽回效果需 A/B 投放（每组至少约 1,383 人）"],
  [B("销售何时出现高峰？"), "英国 9–11 月、巴西黑五；季度备货同比规则在回测中命中 3/5", "仅两年数据，无年度季节模型；回测不等于真实备货"],
], { x: 0.6, y: 1.85, w: 12.1, colW: [2.6, 5.2, 4.3], rowH: [0.45, 0.95, 0.95, 0.95], fontSize: 12.5 });
takeaway(s, 0.6, 5.5, 12.1, 1.0, "接入中国大陆电商平台的真实订单；与店铺合作开展真实挽回投放；把运营助手打包为免安装版本。", "下一步");

// ================= 23b 反思 =================
s = slide(`${P4}｜反思`, "反思：两项不足主要受客观条件限制，我们如实说明，并为后续验证做好了准备", "期末报告 9.3 节");
[["FaDatabase", "数据较旧，且缺少中国大陆数据",
  "UCI 为 2009–2011 年、Olist 为 2016–2018 年的交易。天池等平台数据需登录认证且无金额；一份来源不明的“中国电商数据”经检验为程序生成，均无法使用。",
  "用 2018–2020 年的 H&M 数据和三家外部店铺检验方法可迁移。",
  "数据可得性决定研究边界，结论要注明适用时间与市场。"],
 ["FaStore", "没有经过真实投放验证",
  "检验挽回名单是否有效，需要真实店铺配合：一半客户发券、一半不发，再比较回购率。课题周期内无法安排。",
  "准备好 A/B 测试工具；A/A 检验 p = 0.236，没有误报。",
  "离线指标高不等于业务有效，模型最终要经过真实业务检验。"]].forEach(([ic, t, why, did, learn], i) => {
  const x = 0.6 + i * 6.2, w = 5.9;
  icon(s, ic, x, 1.85, 0.62, i === 0 ? H.dk2 : H.accent3, `反思${i + 1}`);
  T(s, t, { x: x + 0.8, y: 1.85, w: w - 0.8, h: 0.62, fontSize: 17, bold: true, color: C.text2, valign: "middle", objectName: `反思${i + 1}_题` });
  s.addShape(pres.shapes.LINE, { x, y: 2.62, w, h: 0, line: { color: H.dk2, width: 2 }, objectName: `反思${i + 1}_线` });
  T(s, [{ text: "原因　", options: { bold: true, color: C.text2 } }, { text: why, options: { breakLine: true } },
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: "我们的做法　", options: { bold: true, color: C.text2 } }, { text: did, options: { breakLine: true } },
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: "体会　", options: { bold: true, color: H.accent3 } }, { text: learn }],
    { x, y: 2.85, w, h: 2.8, fontSize: 15, objectName: `反思${i + 1}_文` });
});
takeaway(s, 0.6, 5.85, 12.1, 0.8, "两项不足都已在报告 9.3 节说明；下一步是接入中国大陆电商平台的真实订单，并与店铺合作开展真实挽回投放。", "展望");

// ================= 24 致谢 =================
s = pres.addSlide({ masterName: "PLAIN", sectionTitle: sec("验证与总结") });
s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: 4.4, h: 7.5, fill: { color: H.dk2 }, line: { type: "none" }, objectName: "致谢左栏" });
T(s, "感谢聆听", { x: 5.0, y: 2.1, w: 6.0, h: 1.0, fontSize: 40, bold: true, color: C.text2, objectName: "致谢" });
T(s, "请各位老师与同学批评指正", { x: 5.0, y: 3.15, w: 6.0, h: 0.5, fontSize: 18, color: GRAY, objectName: "致谢副" });
s.addShape(pres.shapes.LINE, { x: 5.0, y: 4.0, w: 7.7, h: 0, line: { color: RULE, width: 1 }, objectName: "致谢分隔" });
s.addImage({ path: path.join(FIG, "12_GitHub二维码.png"), x: 5.0, y: 4.35, w: 1.6, h: 1.6, altText: "仓库二维码", objectName: "致谢二维码" });
T(s, [{ text: "扫码查看项目", options: { bold: true, color: C.text2, breakLine: true } }, { text: "代码 · 报告 · 运营助手 · 演示视频", options: { color: GRAY, breakLine: true } },
  { text: "github.com/kaikkkkkktfufif/ecommerce-rfm-churn", options: { color: H.accent2 } }],
  { x: 6.85, y: 4.45, w: 5.8, h: 1.3, fontSize: 13, objectName: "致谢仓库" });
T(s, "罗祺骞　游泓柯", { x: 0.6, y: 6.2, w: 3.4, h: 0.4, fontSize: 13, color: "C9D3E3", objectName: "致谢成员" });
s.addNotes(NOTES.致谢);

(async () => {
  await pres.writeFile({ fileName: OUT });
  if (APPLY_THEME) {
    const { applyTheme } = require(APPLY_THEME);
    await applyTheme(OUT, THEME);
  }
  console.log("已生成：" + OUT + `（${pres.slides.length} 页）`);
})();
