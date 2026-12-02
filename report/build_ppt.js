// 生成汇报 PPT：report/汇报PPT.pptx
// 运行：node report/build_ppt.js（需要 npm 包 pptxgenjs@3；主题颜色用 pptx 技能的 apply_theme.js 写入）
// PPT 里的数字全部来自报告（已由 src/check_report.py 核对）和 outputs/tables/。
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const FIG = path.join(ROOT, "outputs", "figures");
const OUT = path.join(ROOT, "report", "汇报PPT.pptx");
const APPLY_THEME = process.env.APPLY_THEME; // pptx 技能里 scripts/apply_theme.js 的路径

const THEME = {
  name: "Ecommerce Teal",
  headFontFace: "Microsoft YaHei",
  bodyFontFace: "Microsoft YaHei",
  colors: {
    dk1: "1F2A2A", lt1: "FFFFFF", dk2: "0F3D3E", lt2: "EEF4F4",
    accent1: "3E7C7B", accent2: "F28C28", accent3: "C0392B", accent4: "2E7D32",
    accent5: "8AA6A3", accent6: "E9C46A", hlink: "3E7C7B", folHlink: "6B7B7B",
  },
};
const H = THEME.colors; // 只给要求十六进制的选项用

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 × 7.5 英寸
pres.title = "基于电商数据的用户行为分析与客群分群";
pres.author = "罗祺骞、游泓柯";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

// ---------- 版式 ----------
pres.defineSlideMaster({
  title: "DARK",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 2.0, w: 11.7, h: 1.6, fontSize: 40, bold: true,
      color: C.background1, valign: "bottom", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.8, y: 3.8, w: 11.7, h: 2.4, fontSize: 20,
      color: C.background2, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "DARK_CONTENT",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontSize: 30, bold: true,
      color: C.background1, valign: "middle", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: C.background1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 0.35, w: 12.1, h: 0.85, fontSize: 30, bold: true,
      color: C.text2, valign: "middle", margin: 0 }, text: "" } },
  ],
  slideNumber: { x: 12.4, y: 7.0, w: 0.6, h: 0.3, fontSize: 10, color: "6B7B7B", align: "right" },
});

// ---------- 小工具 ----------
function pngSize(file) {
  const b = fs.readFileSync(path.join(FIG, file));
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
function fitImage(slide, file, x, y, maxW, maxH, name) {
  const [w, h] = pngSize(file);
  const s = Math.min(maxW / w, maxH / h);
  const W = w * s, Hh = h * s;
  slide.addImage({ path: path.join(FIG, file), x: x + (maxW - W) / 2, y: y + (maxH - Hh) / 2, w: W, h: Hh,
    altText: name, objectName: name });
}
function stat(slide, x, y, w, big, label, color, name) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 1.45, fill: { color: C.background2 }, line: { type: "none" },
    rectRadius: 0.12, objectName: name + "_底" });
  slide.addText(big, { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.75, fontSize: 32, bold: true, color, margin: 0,
    isTextBox: true, objectName: name + "_数" });
  slide.addText(label, { x: x + 0.2, y: y + 0.85, w: w - 0.4, h: 0.5, fontSize: 13, color: C.text1, margin: 0,
    isTextBox: true, objectName: name + "_说明" });
}
function bullets(slide, items, x, y, w, h, size = 16, name = "要点") {
  slide.addText(items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })),
    { x, y, w, h, fontSize: size, color: C.text1, valign: "top", paraSpaceAfter: 8, margin: 0.05, isTextBox: true, objectName: name });
}
const axis = () => ({
  catAxisLabelColor: "4A5A5A", valAxisLabelColor: "4A5A5A", catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
  catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 12,
  dataLabelColor: "1F2A2A", valGridLine: { color: "E3EAEA", size: 0.75 }, catGridLine: { style: "none" },
  titleFontFace: "+mn-lt", titleColor: "0F3D3E", titleFontSize: 14,
});

// ---------- 1 封面 ----------
pres.addSection({ title: "开场" });
let s = pres.addSlide({ masterName: "DARK", sectionTitle: "开场" });
s.addText("基于电商数据的用户行为分析与客群分群", { placeholder: "title" });
s.addText([
  { text: "RFM + K-Means 客群分群 · 用户流失预测 · 时间序列备货预警", options: { breakLine: true } },
  { text: " ", options: { breakLine: true } },
  { text: "数据科学导论 · 澳门城市大学", options: { breakLine: true } },
  { text: "罗祺骞（分群主线）  游泓柯（预测主线）" },
], { placeholder: "body" });
s.addNotes("大家好，我们的课题是用电商数据帮店铺回答三个问题：客户是谁、谁会流失、什么时候备货。");

// ---------- 2 回应老师三点 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "开场" });
s.addText("中期答辩后，我们按老师的三点建议改进", { placeholder: "title" });
const fb = [
  ["1", "数据集太单一", "加入巴西 Olist；英德法澳四国对比；英国 vs 巴西跨平台对比"],
  ["2", "别只用常用模型和特征", "RFM 之外新增 7 个行为特征；以 GitHub 半成品为基线做对比实验"],
  ["3", "加时间维度、做预警", "季节分解、节日效应；Holt-Winters + ARIMA 预测；备货预警及回测"],
];
fb.forEach(([n, t, d], i) => {
  const x = 0.6 + i * 4.1;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.6, w: 3.8, h: 4.6, fill: { color: C.background2 }, line: { type: "none" },
    rectRadius: 0.15, objectName: `建议${n}_卡片` });
  s.addShape(pres.shapes.OVAL, { x: x + 0.35, y: 1.95, w: 0.9, h: 0.9, fill: { color: C.accent2 }, line: { type: "none" },
    objectName: `建议${n}_圆` });
  s.addText(n, { x: x + 0.35, y: 1.95, w: 0.9, h: 0.9, fontSize: 28, bold: true, color: C.background1, align: "center",
    valign: "middle", margin: 0, isTextBox: true, objectName: `建议${n}_号` });
  s.addText(t, { x: x + 0.35, y: 3.05, w: 3.2, h: 0.7, fontSize: 22, bold: true, color: C.text2, margin: 0, isTextBox: true,
    objectName: `建议${n}_标题` });
  s.addText("我们做了：" + d, { x: x + 0.35, y: 3.85, w: 3.15, h: 2.2, fontSize: 18, color: C.text1, valign: "top", margin: 0,
    isTextBox: true, objectName: `建议${n}_内容` });
});
s.addNotes("中期答辩时老师提了三点：数据单一、模型和特征太常规、缺少时间维度。我们逐条补上了。");

// ---------- 3 数据 ----------
pres.addSection({ title: "数据与方法" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "数据与方法" });
s.addText("两个真实电商数据集：一个批发、一个零售", { placeholder: "title" });
stat(s, 0.6, 1.55, 2.9, "5,860", "英国 UCI 客户（2009–2011，礼品批发）", C.accent1, "英国客户");
stat(s, 3.7, 1.55, 2.9, "93,358", "巴西 Olist 用户（2016–2018，零售平台）", C.accent2, "巴西客户");
stat(s, 6.8, 1.55, 2.9, "41", "UCI 覆盖的国家数", C.accent1, "国家数");
stat(s, 9.9, 1.55, 2.85, "6,091", "清洗时去掉的“被取消原订单”行", C.accent3, "取消订单");
bullets(s, [
  "UCI：106.7 万行交易 → 清洗后 77.3 万行；去掉无客户编号、退货、单价 ≤ 0、重复，以及被整行取消的原订单（£612,901）",
  "Olist：只保留已交付订单 96,478 个；用 customer_unique_id 识别同一用户",
  "两份数据都没有年龄信息；非英国国家样本少（澳大利亚只有 14 人），国家对比仅供参考",
], 0.6, 3.4, 12.1, 2.8, 16, "数据说明");
s.addNotes("英国是批发商，客户会反复下单；巴西是零售平台，大多数人只买一次。清洗时我们发现只删取消行不够，还要删被取消的原订单。");

// ---------- 4 方法流程 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "数据与方法" });
s.addText("方法：四步从数据到运营动作", { placeholder: "title" });
const steps = [
  ["数据清洗", "两数据集\n去重、去退货\n去被取消订单"],
  ["客户分群", "RFM 取对数\nK-Means\n轮廓系数选 K"],
  ["流失预测", "RFM + 7 个新特征\n随机森林 / XGBoost\n90 天流失"],
  ["时间规律", "季节分解、节日效应\nHolt-Winters / ARIMA\n备货预警回测"],
];
steps.forEach(([t, d], i) => {
  const x = 0.6 + i * 3.15;
  s.addShape(pres.shapes.CHEVRON, { x, y: 1.9, w: 3.0, h: 1.1, fill: { color: i % 2 ? C.accent1 : C.text2 }, line: { type: "none" },
    objectName: `步骤${i + 1}_箭头` });
  s.addText(t, { x: x + 0.35, y: 1.9, w: 2.3, h: 1.1, fontSize: 18, bold: true, color: C.background1, align: "center",
    valign: "middle", margin: 0, isTextBox: true, objectName: `步骤${i + 1}_名` });
  s.addText(d, { x: x + 0.1, y: 3.3, w: 2.8, h: 1.5, fontSize: 15, color: C.text1, align: "center", valign: "top", margin: 0,
    isTextBox: true, objectName: `步骤${i + 1}_说明` });
});
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y: 5.25, w: 12.1, h: 1.2, fill: { color: C.background2 }, line: { type: "none" },
  rectRadius: 0.12, objectName: "流失定义_底" });
s.addText("流失定义：用 2011-06-09 之前的行为算特征，之后 90 天一次都没买 = 流失。特征和标签时间不重叠，不会“偷看答案”。",
  { x: 0.85, y: 5.25, w: 11.6, h: 1.2, fontSize: 15, color: C.text1, valign: "middle", margin: 0, isTextBox: true, objectName: "流失定义" });
s.addNotes("四步：清洗、分群、流失预测、时间规律。流失预测特别注意了特征和标签的时间不重叠。");

// ---------- 5 分群结果 ----------
pres.addSection({ title: "结果" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "结果" });
s.addText("结果一：英国客户分成 4 个客群", { placeholder: "title" });
fitImage(s, "02_客群雷达图.png", 0.5, 1.4, 5.6, 5.6, "客群雷达图");
const segs = [
  ["20.1%", "高价值活跃客户", "16 天前刚买，买了 13 次 → VIP 维护", C.accent4],
  ["25.2%", "流失风险客户", "买过约 4 次，但已半年没来 → 召回", C.accent2],
  ["21.1%", "新客户 / 潜力客户", "刚买过，只买了 3 次 → 促第二单", C.accent1],
  ["33.7%", "沉睡低价值客户", "400 天没来，只买 1 次 → 低成本群发", C.accent5],
];
segs.forEach(([p, n, d, col], i) => {
  const y = 1.5 + i * 1.35;
  s.addShape(pres.shapes.OVAL, { x: 6.5, y, w: 1.1, h: 1.1, fill: { color: col }, line: { type: "none" }, objectName: `客群${i + 1}_圆` });
  s.addText(p, { x: 6.5, y, w: 1.1, h: 1.1, fontSize: 15, bold: true, color: C.background1, align: "center", valign: "middle",
    margin: 0, isTextBox: true, objectName: `客群${i + 1}_占比` });
  s.addText([{ text: n, options: { bold: true, fontSize: 18, color: C.text2, breakLine: true } },
    { text: d, options: { fontSize: 14, color: C.text1 } }],
    { x: 7.85, y, w: 4.9, h: 1.1, valign: "middle", margin: 0, isTextBox: true, objectName: `客群${i + 1}_说明` });
});
s.addNotes("RFM 先取对数再做 K-Means，K 等于 4。流失风险客户占四分之一，以前常买，但已经半年没来，是最值得挽回的人。");

// ---------- 6 基线对比 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "结果" });
s.addText("和 GitHub 基线项目对比：分群效果明显更好", { placeholder: "title" });
fitImage(s, "02b_基线vs改进_群人数分布.png", 0.6, 1.35, 12.1, 3.7, "基线对比图");
stat(s, 0.6, 5.3, 3.9, "99.7%", "基线“会员等级”：客户几乎都在 Bronze 一档", C.accent3, "基线问题");
stat(s, 4.7, 5.3, 3.9, "4,998 vs 1,006", "聚类质量 CH 指数：改进方法约为基线 5 倍", C.accent4, "CH指数");
stat(s, 8.8, 5.3, 3.9, "3 个问题", "基线不取对数、F 用行数、肘部法把客户编号当特征", C.accent2, "基线bug");
s.addNotes("基线是 alifialistu 的 RFMAnalysis-KMeans，Apache-2.0 许可，原版放在仓库 baseline 文件夹。我们在同样的数据上复现它的方法并对比。");

// ---------- 7 跨平台 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "结果" });
s.addText("英国 vs 巴西：两个平台的用户完全不同", { placeholder: "title" });
s.addChart(pres.charts.BAR, [
  { name: "英国 UCI（批发）", labels: ["复购率", "买过 ≥5 次", "前 10% 用户贡献销售额"], values: [72.4, 36.6, 63.2] },
  { name: "巴西 Olist（零售）", labels: ["复购率", "买过 ≥5 次", "前 10% 用户贡献销售额"], values: [3.0, 0.02, 38.3] },
], { x: 0.6, y: 1.4, w: 7.4, h: 5.4, barDir: "col", barGrouping: "clustered", chartColors: [H.accent1, H.accent2],
  showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.0\"%\"", valAxisMaxVal: 90, valAxisLabelFormatCode: "0\"%\"",
  showLegend: true, legendPos: "b", legendFontFace: "+mn-lt", legendFontSize: 12, legendColor: "1F2A2A",
  showTitle: true, title: "占用户 / 销售额的百分比", ...axis(), objectName: "跨平台对比图" });
bullets(s, [
  "英国：72% 客户会回购，销售额集中在大客户 → 重点是留住老客户",
  "巴西：97% 只买一次，销售额分散 → 重点是让首单变回头客",
  "巴西四个州之间差别很小，平台差异远大于地区差异",
], 8.4, 1.7, 4.35, 4.6, 16, "跨平台要点");
s.addNotes("同样的方法放到两个平台，结论完全不同。这正好回应了老师说的“不同平台消费群体不一样”。");

// ---------- 8 流失预测 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "结果" });
s.addText("结果二：模型能提前找出要流失的客户", { placeholder: "title" });
stat(s, 0.6, 1.5, 2.85, "0.862", "随机森林 ROC-AUC（XGBoost 0.847）", C.accent1, "AUC");
stat(s, 3.65, 1.5, 2.85, "94.9%", "风险最高 20% 客户中真的流失（整体 68.0%）", C.accent3, "命中率");
bullets(s, [
  "最重要的特征是新加的“复购率”（活跃月份占比）",
  "加入 7 个新特征：随机森林 AUC 0.848 → 0.862；XGBoost 基本不变，提升要谨慎看待",
], 0.6, 3.3, 5.9, 3.0, 15, "流失要点");
s.addChart(pres.charts.BAR, [{ name: "重要性", labels: ["复购率", "R", "M", "F", "平均购买间隔", "购买间隔标准差", "商品种类数"],
  values: [0.296, 0.135, 0.112, 0.090, 0.084, 0.073, 0.068] }],
{ x: 6.9, y: 1.4, w: 5.9, h: 5.4, barDir: "bar", chartColors: [H.accent1], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: "0.000", catAxisOrientation: "maxMin", valAxisHidden: true, showLegend: false,
  showTitle: true, title: "特征重要性（两个模型平均）", ...axis(), objectName: "特征重要性图" });
s.addNotes("随机森林 AUC 0.862。模型选出的风险最高的两成客户里，95% 真的流失了，可以优先挽回。");

// ---------- 9 节日效应 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "结果" });
s.addText("结果三：英国旺季在 9–11 月，巴西在黑五", { placeholder: "title" });
fitImage(s, "05_节日效应.png", 0.6, 1.35, 12.1, 3.85, "节日效应图");
stat(s, 0.6, 5.35, 3.9, "+47% ~ +57%", "英国 9–11 月旺季，比全年日均高（两年一致）", C.accent2, "英国旺季");
stat(s, 4.7, 5.35, 3.9, "≈ 0%", "英国黑五当天几乎没增长；圣诞前两周 −27%", C.accent1, "英国黑五");
stat(s, 8.8, 5.35, 3.9, "6.4 倍", "巴西黑五当天销售额 / 前 30 天日均", C.accent3, "巴西黑五");
s.addNotes("英国是批发商，客户 9 到 11 月提前进货，所以黑五和圣诞反而不涨；巴西是普通消费者，黑五是真的购物节。");

// ---------- 10 预测与预警 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "结果" });
s.addText("销量预测与备货预警：短期看模型，备货看同比", { placeholder: "title" });
s.addChart(pres.charts.BAR, [{ name: "MAPE", labels: ["Holt-Winters", "SARIMA", "上周同一天"], values: [26.7, 33.9, 33.9] }],
  { x: 0.6, y: 1.4, w: 5.6, h: 4.6, barDir: "col", chartColors: [H.accent1], showValue: true, dataLabelPosition: "outEnd",
    dataLabelFormatCode: "0.0\"%\"", valAxisLabelFormatCode: "0\"%\"", valAxisMaxVal: 40, showLegend: false,
    showTitle: true, title: "预测误差 MAPE（越低越准）", ...axis(), objectName: "MAPE图" });
s.addTable([
  [{ text: "预警方法（2011 年 45 个起点）", options: { bold: true, color: C.background1, fill: { color: C.text2 } } },
   { text: "实际需要备货", options: { bold: true, color: C.background1, fill: { color: C.text2 } } },
   { text: "预警正确", options: { bold: true, color: C.background1, fill: { color: C.text2 } } },
   { text: "误报", options: { bold: true, color: C.background1, fill: { color: C.text2 } } }],
  ["Holt-Winters 预测", "5", "1", "1"],
  [{ text: "去年同期涨幅（同比）", options: { bold: true } }, "5", { text: "3", options: { bold: true, color: C.accent4 } }, "1"],
], { x: 6.6, y: 1.6, w: 6.1, colW: [2.8, 1.3, 1.0, 1.0], fontSize: 14, color: C.text1, border: { type: "solid", pt: 0.75, color: "C9D6D6" },
  align: "center", valign: "middle", rowH: 0.55, objectName: "预警回测表" });
bullets(s, [
  "规则：预计未来 30 天日均 > 过去 30 天 × 1.5 → 提前备货",
  "Holt-Winters 只学到“一周”规律，没能提前报出 9 月销量猛增",
  "建议：日常补货用 Holt-Winters，季度备货看去年同期",
], 6.6, 3.6, 6.1, 2.8, 15, "预警要点");
s.addNotes("Holt-Winters 预测最准。但备货预警回测发现，按去年同期涨幅来预警效果更好。");

// ---------- 11 应用落地 ----------
pres.addSection({ title: "落地" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "落地" });
s.addText("落地：任何店铺都能用的运营报表工具", { placeholder: "title" });
fitImage(s, "07_网页版_运营看板.png", 0.6, 1.35, 5.6, 5.6, "网页版运营看板");
s.addTable([
  [{ text: "店铺（真实数据）", options: { bold: true, color: C.background1, fill: { color: C.text2 } } },
   { text: "客户数", options: { bold: true, color: C.background1, fill: { color: C.text2 } } },
   { text: "流失模型", options: { bold: true, color: C.background1, fill: { color: C.text2 } } }],
  ["英国 UCI 礼品批发", "5,860", "AUC 0.771，可用"],
  ["巴西 Olist 平台", "93,358", "自动提醒：重点提高复购"],
  ["美国 CDNOW 唱片网店", "23,502", "AUC 0.823，可用"],
  ["台湾 Ta Feng 超市", "32,266", "AUC 0.735，带年龄画像"],
], { x: 6.6, y: 1.5, w: 6.1, colW: [2.4, 1.2, 2.5], fontSize: 13, color: C.text1, border: { type: "solid", pt: 0.75, color: "C9D6D6" },
  valign: "middle", rowH: 0.5, objectName: "四家店铺表" });
bullets(s, [
  "双击打开网页版 → 拖入订单表 → 自动识别列 → 运营看板 + Excel",
  "报表含客群、挽回名单、备货预警；模型不可信时自动提醒",
  "另有 A/B 测试工具；A/A 验证（UCI 真实数据）没有误报",
], 6.6, 4.65, 6.1, 2.2, 14, "工具要点");
s.addNotes("我们把方法做成了通用工具。CDNOW 和台湾超市都没参与前面的分析，换店不改代码就能跑。");

// ---------- 11b 七次迭代 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "落地" });
s.addText("从 GitHub 半成品到可用工具：七次迭代", { placeholder: "title" });
const iters = [
  ["GitHub 半成品", "99.7% 客户挤在一档，肘部法有 bug", "取对数 + 三维聚类，CH 1,006 → 4,998"],
  ["数据清洗", "被取消的原订单还在，销量出现假尖峰", "一对一抵消 6,091 行，全部重跑并核对"],
  ["只能读课题数据", "列名、日期、格式都写死", "通用工具，兼容 GBK、¥、无表头等，13 项测试通过"],
  ["换店检验", "没在别的店试过，客群命名会误导", "美国 CDNOW、台湾 Ta Feng 不改代码可用"],
  ["结果能不能信", "挽回名单有没有用说不清", "A/B 工具 + A/A 测试，没有误报"],
  ["只有懂代码的人能用", "要写配置、敲命令", "双击打开的桌面窗口，自动认列"],
  ["界面丑、难用", "像老软件，结果只有 Excel", "网页版运营看板：拖文件、图表、查客户"],
];
s.addText("问题", { x: 3.65, y: 1.25, w: 4.3, h: 0.35, fontSize: 13, bold: true, color: C.accent3, margin: 0, isTextBox: true, objectName: "迭代表头_问题" });
s.addText("我们怎么改 / 效果", { x: 8.15, y: 1.25, w: 4.6, h: 0.35, fontSize: 13, bold: true, color: C.accent4, margin: 0, isTextBox: true, objectName: "迭代表头_改进" });
iters.forEach(([t, q, a], i) => {
  const y = 1.65 + i * 0.75;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.6, y, w: 12.1, h: 0.64, fill: { color: i % 2 ? C.background1 : C.background2 },
    line: { type: "none" }, rectRadius: 0.08, objectName: `迭代${i + 1}_底` });
  s.addShape(pres.shapes.OVAL, { x: 0.75, y: y + 0.08, w: 0.48, h: 0.48, fill: { color: i < 2 ? C.accent2 : i < 5 ? C.accent1 : C.text2 },
    line: { type: "none" }, objectName: `迭代${i + 1}_圆` });
  s.addText(String(i + 1), { x: 0.75, y: y + 0.08, w: 0.48, h: 0.48, fontSize: 15, bold: true, color: C.background1, align: "center",
    valign: "middle", margin: 0, isTextBox: true, objectName: `迭代${i + 1}_号` });
  s.addText(t, { x: 1.4, y, w: 2.15, h: 0.64, fontSize: 15, bold: true, color: C.text2, valign: "middle", margin: 0, isTextBox: true,
    objectName: `迭代${i + 1}_阶段` });
  s.addText(q, { x: 3.65, y, w: 4.3, h: 0.64, fontSize: 14, color: C.text1, valign: "middle", margin: 0, isTextBox: true,
    objectName: `迭代${i + 1}_问题` });
  s.addText("→ " + a, { x: 8.15, y, w: 4.5, h: 0.64, fontSize: 14, color: C.text1, valign: "middle", margin: 0, isTextBox: true,
    objectName: `迭代${i + 1}_改进` });
});
s.addNotes("这个项目不是一次写完的。从 GitHub 上一个半成品出发，每做一步都用真实数据检验：前两次让结果变对，中间三次让方法通用、可信，最后两次让工具好用。");

// ---------- 11c 界面的变化 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "落地" });
s.addText("界面的变化：从老式窗口到网页看板", { placeholder: "title" });
fitImage(s, "06_运营报表工具_双击版.png", 0.6, 1.75, 4.6, 3.9, "改进前_桌面窗口");
fitImage(s, "07_网页版_运营看板.png", 6.0, 1.7, 6.7, 4.35, "改进后_网页看板");
s.addText("改进前：桌面窗口", { x: 0.6, y: 1.25, w: 4.6, h: 0.4, fontSize: 16, bold: true, color: C.text1, align: "center", margin: 0,
  isTextBox: true, objectName: "改进前标题" });
s.addText("改进后：网页版运营看板", { x: 6.0, y: 1.25, w: 6.7, h: 0.4, fontSize: 16, bold: true, color: C.accent4, align: "center",
  margin: 0, isTextBox: true, objectName: "改进后标题" });
s.addShape(pres.shapes.RIGHT_ARROW, { x: 5.3, y: 3.45, w: 0.6, h: 0.5, fill: { color: C.accent2 }, line: { type: "none" }, objectName: "改进箭头" });
bullets(s, ["改进前：排版挤、像老软件，结果只能去 Excel 里看", "改进后：拖入订单表 → 自动认列 → 图表看板；可搜索名单、点客户看流失概率、备货曲线可回看历史"],
  0.6, 6.15, 12.1, 0.9, 14, "界面对比要点");
s.addNotes("同样的分析，最开始只能敲命令；第一次做成桌面窗口，功能有了但不好看、不直观；第二次重做成网页版，三步就能看到运营看板。");

// ---------- 12 商业策略 ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "落地" });
s.addText("给店铺的建议：按客群、按平台、按季节行动", { placeholder: "title" });
const tips = [
  ["留住高价值", "VIP 服务、专属折扣、新品优先；英国前 10% 客户贡献 63% 销售额", C.accent4],
  ["挽回流失风险", "每月给客户打流失分，前 20% 交客服一对一回访 + 召回券", C.accent3],
  ["按平台定重点", "复购高的店（英国 72%）重留存；复购低的店（巴西 3%）重第二单", C.accent1],
  ["按季节备货", "英国 8 月底按同比备货迎接 9–11 月；巴西黑五前重点备货", C.accent2],
];
tips.forEach(([t, d, col], i) => {
  const x = 0.6 + (i % 2) * 6.15, y = 1.55 + Math.floor(i / 2) * 2.6;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: 5.95, h: 2.35, fill: { color: C.background2 }, line: { type: "none" },
    rectRadius: 0.12, objectName: `建议卡${i + 1}` });
  s.addShape(pres.shapes.OVAL, { x: x + 0.35, y: y + 0.4, w: 0.55, h: 0.55, fill: { color: col }, line: { type: "none" },
    objectName: `建议卡${i + 1}_点` });
  s.addText(t, { x: x + 1.1, y: y + 0.3, w: 4.6, h: 0.75, fontSize: 20, bold: true, color: C.text2, valign: "middle", margin: 0,
    isTextBox: true, objectName: `建议卡${i + 1}_标题` });
  s.addText(d, { x: x + 1.1, y: y + 1.05, w: 4.6, h: 1.1, fontSize: 15, color: C.text1, valign: "top", margin: 0,
    isTextBox: true, objectName: `建议卡${i + 1}_内容` });
});
s.addNotes("四条建议：留住高价值、挽回流失风险、按平台定重点、按季节备货。");

// ---------- 13 结论与不足 ----------
pres.addSection({ title: "结尾" });
s = pres.addSlide({ masterName: "DARK_CONTENT", sectionTitle: "结尾" });
s.addText("结论与不足", { placeholder: "title" });
const endCards = [
  ["结论", ["分 4 个客群，效果明显优于基线", "英国 vs 巴西：复购率 72% vs 3%", "流失预测 AUC 0.862", "英国旺季 9–11 月，巴西在黑五", "已做成工具，四家真实店铺可用"], C.accent2],
  ["不足", ["UCI 数据较旧，客户以批发商为主", "没在大陆电商平台数据上试过", "发券效果要在真实店铺做 A/B 测试", "工具需要先装 Python 环境"], C.accent5],
];
endCards.forEach(([t, items, col], i) => {
  const x = 0.6 + i * 6.15;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.5, w: 5.95, h: 4.4, fill: { color: C.background1 }, line: { type: "none" },
    rectRadius: 0.15, objectName: `结尾卡${i + 1}` });
  s.addShape(pres.shapes.OVAL, { x: x + 0.4, y: 1.8, w: 0.55, h: 0.55, fill: { color: col }, line: { type: "none" }, objectName: `结尾卡${i + 1}_点` });
  s.addText(t, { x: x + 1.15, y: 1.75, w: 4.4, h: 0.65, fontSize: 24, bold: true, color: C.text2, valign: "middle", margin: 0,
    isTextBox: true, objectName: `结尾卡${i + 1}_标题` });
  s.addText(items.map((it, k) => ({ text: it, options: { bullet: true, breakLine: k < items.length - 1 } })),
    { x: x + 0.4, y: 2.6, w: 5.2, h: 3.1, fontSize: 17, color: C.text1, valign: "top", paraSpaceAfter: 8, margin: 0.05,
      isTextBox: true, objectName: `结尾卡${i + 1}_内容` });
});
s.addText("代码与报告：github.com/kaikkkkkktfufif/ecommerce-rfm-churn　　谢谢！", { x: 0.6, y: 6.3, w: 12.1, h: 0.6, fontSize: 18,
  color: C.background1, margin: 0, isTextBox: true, objectName: "结尾谢谢" });
s.addNotes("总结：分群告诉我们客户是谁，流失模型告诉我们谁要走，时序模型告诉我们什么时候备货。谢谢大家。");

(async () => {
  await pres.writeFile({ fileName: OUT });
  if (APPLY_THEME) {
    const { applyTheme } = require(APPLY_THEME);
    await applyTheme(OUT, THEME);
  }
  console.log("已生成：" + OUT);
})();
