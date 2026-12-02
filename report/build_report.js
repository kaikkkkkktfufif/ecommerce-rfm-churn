// 生成期末报告 report/期末报告.docx
// 运行：node report/build_report.js（需要 npm 包 docx@9）
// 报告里所有数字都来自 src/ 下脚本的实际运行结果（outputs/tables/、docs/数据说明.md）。
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType,
  AlignmentType, HeadingLevel, ShadingType, LevelFormat, PageBreak, Footer, PageNumber,
  TableOfContents, BorderStyle,
} = require("docx");

const ROOT = path.resolve(__dirname, "..");
const FIG = path.join(ROOT, "outputs", "figures");
const OUT = path.join(ROOT, "report", "期末报告.docx");

const BODY = { ascii: "Times New Roman", hAnsi: "Times New Roman", eastAsia: "宋体" };
const HEAD = { ascii: "Arial", hAnsi: "Arial", eastAsia: "黑体" };
const TABLE_W = 9000;

// ---------- 小工具 ----------
// 用 **加粗** 标记的简易富文本
function runs(text, opts = {}) {
  return text.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((t) =>
    t.startsWith("**") ? new TextRun({ text: t.slice(2, -2), bold: true, ...opts }) : new TextRun({ text: t, ...opts }));
}
const P = (text, opts = {}) => new Paragraph({ children: runs(text), indent: { firstLine: 480 }, ...opts });
const PN = (text, opts = {}) => new Paragraph({ children: runs(text), ...opts });
const H1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const H2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const B = (text) => new Paragraph({ numbering: { reference: "bullets", level: 0 }, children: runs(text) });

let figNo = 0;
function figure(file, title, note) {
  figNo += 1;
  const buf = fs.readFileSync(path.join(FIG, file));
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  const width = 580, height = Math.round((580 * h) / w);
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120 }, keepNext: true,
      children: [new ImageRun({ type: "png", data: buf, transformation: { width, height },
        altText: { title, description: title, name: file } })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true,
      children: [new TextRun({ text: `图 ${figNo}  ${title}`, bold: true, size: 21, font: HEAD })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: [new TextRun({ text: `解读：${note}`, size: 21, color: "444444" })] }),
  ];
}

let tabNo = 0;
function table(title, header, rows, widths) {
  tabNo += 1;
  const total = widths.reduce((a, b) => a + b, 0);
  const scaled = widths.map((x) => Math.round((x / total) * TABLE_W));
  scaled[scaled.length - 1] += TABLE_W - scaled.reduce((a, b) => a + b, 0);
  const border = { style: BorderStyle.SINGLE, size: 4, color: "999999" };
  const borders = { top: border, bottom: border, left: border, right: border };
  // keepNext：除最后一行外都“与下段同页”，让整张表不被分页拆开
  const cell = (text, i, isHead, keep) => new TableCell({
    width: { size: scaled[i], type: WidthType.DXA }, borders,
    shading: isHead ? { type: ShadingType.CLEAR, color: "auto", fill: "DCE6F1" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ keepNext: keep, alignment: i === 0 ? AlignmentType.LEFT : AlignmentType.CENTER,
      children: runs(String(text), { size: 20, bold: isHead || undefined }) })],
  });
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 160 },
      children: [new TextRun({ text: `表 ${tabNo}  ${title}`, bold: true, size: 21, font: HEAD })] }),
    new Table({ width: { size: TABLE_W, type: WidthType.DXA }, columnWidths: scaled,
      rows: [new TableRow({ tableHeader: true, cantSplit: true, children: header.map((h, i) => cell(h, i, true, true)) }),
        ...rows.map((r, k) => new TableRow({ cantSplit: true,
          children: r.map((c, i) => cell(c, i, false, k < rows.length - 1)) }))] }),
    new Paragraph({ spacing: { after: 120 }, children: [] }),
  ];
}

// ---------- 正文 ----------
const content = [];
const add = (...xs) => xs.forEach((x) => (Array.isArray(x) ? content.push(...x) : content.push(x)));

// 封面
add(
  new Paragraph({ spacing: { before: 2400 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "数据科学导论 · 期末课题报告", size: 32, font: HEAD })] }),
  new Paragraph({ spacing: { before: 600, after: 200 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "基于电商数据的用户行为分析与客群分群", size: 44, bold: true, font: HEAD })] }),
  new Paragraph({ alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "RFM + K-Means 客群分群 · 用户流失预测 · 时间序列预警", size: 28, font: HEAD })] }),
  new Paragraph({ spacing: { before: 1600 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "澳门城市大学", size: 26 })] }),
  new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "小组成员：罗祺骞（分群主线）  游泓柯（预测主线）", size: 26 })] }),
  new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "代码仓库：https://github.com/kaikkkkkktfufif/ecommerce-rfm-churn", size: 22 })] }),
  new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: "2026 年 12 月", size: 26 })] }),
  new Paragraph({ children: [new PageBreak()] }),
);

// 摘要
add(
  H1("摘要"),
  P("本课题用两个公开电商数据集（英国 UCI Online Retail II、巴西 Olist）研究用户行为，完成三项工作：" +
    "（1）用 RFM + K-Means 做客群分群，并做英、德、法、澳四国对比和英国 vs 巴西跨平台对比；" +
    "（2）在 RFM 之外新增 7 个行为特征，用随机森林和 XGBoost 预测 90 天流失；" +
    "（3）加入时间维度，做季节分解、节日效应分析，用 Holt-Winters 和 ARIMA 预测日销售额，并设计备货预警规则。"),
  P("主要发现：英国客户可分为 4 群，其中“流失风险客户”占 25.2%；英国平台复购率 72.4%，巴西只有 3.0%，两个平台的用户画像差异极大；" +
    "随机森林流失预测 ROC-AUC 为 0.862，模型选出的风险最高 20% 客户中有 94.9% 真的流失；" +
    "英国（批发型）的销售高峰在 9–11 月（比全年日均高 47%–57%），黑五当天没有明显增长，而巴西黑五当天销售额是前 30 天日均的 6.4 倍；" +
    "Holt-Winters 预测误差（MAPE 26.7%）低于 ARIMA（33.9%），而备货预警用“去年同期涨幅”比用短期模型更可靠。"),
  P("我们以 GitHub 开源项目 alifialistu/RFMAnalysis-KMeans 为基线进行改进，在同一评价空间下，改进方法的 Calinski-Harabasz 指数约为基线的 5 倍。" +
    "最后，我们把方法整理成通用运营报表工具，任何店铺提供订单表即可生成 Excel 报表；在未参与分析的真实店铺 CDNOW 上，流失模型 AUC 为 0.823。"),
  new Paragraph({ children: [new PageBreak()] }),
  H1("目录"),
  new TableOfContents("目录", { hyperlink: true, headingStyleRange: "1-2" }),
  PN("（在 Word 中右键目录 → 更新域，即可显示页码。）", { children: runs("（在 Word 中右键目录 → 更新域，即可显示页码。）", { size: 20, color: "666666" }) }),
  new Paragraph({ children: [new PageBreak()] }),
);

// 1 背景与目标
add(
  H1("1 背景与目标"),
  H2("1.1 现实问题"),
  B("**获客成本高**：流量红利见顶，盲目拉新不再经济，留住老客户更重要。"),
  B("**营销不精准**：资源平均分配，难以触达高价值用户。"),
  B("**流失难预测**：往往在用户已经流失后才发现。"),
  H2("1.2 研究目标"),
  B("**目标一：客群精准分群。** 用 RFM + K-Means 刻画不同客群，并比较不同国家、不同平台的用户画像。"),
  B("**目标二：流失预测预警。** 用机器学习分类模型提前识别可能流失的客户。"),
  B("**目标三：时间规律与备货预警。** 找出节日和季节规律，用时序模型预测销量，提前提醒备货。"),
  H2("1.3 对中期答辩老师反馈的回应"),
  P("中期答辩后老师提出三点建议，本报告逐条落实，对应关系见表 1。"),
  table("老师反馈与本报告的回应", ["老师的建议", "我们做了什么", "见章节"], [
    ["1. 数据集太单一，要加不同国家、不同平台", "新增巴西 Olist 数据集；UCI 内做英/德/法/澳四国对比；英国 vs 巴西跨平台对比；巴西四州对比", "2、4"],
    ["2. 别只用常用模型和特征", "RFM 之外新增 7 个行为特征；以 GitHub 半成品为基线做对比实验，改进预处理和聚类方法", "3、4.4、5"],
    ["3. 加时间维度，跑时序模型，做预警", "季节分解；黑五、圣诞、旺季效应；Holt-Winters + ARIMA 预测；备货预警规则及回测", "6"],
  ], [3, 5, 1.2]),
);

// 2 数据
add(
  H1("2 数据"),
  H2("2.1 两个数据集"),
  table("数据集概况（清洗后）", ["项目", "英国 UCI Online Retail II", "巴西 Olist"], [
    ["平台类型", "英国线上礼品批发商（客户多为批发商）", "巴西电商平台（客户多为个人消费者）"],
    ["时间范围", "2009-12-01 至 2011-12-09", "2016-09-15 至 2018-08-29"],
    ["原始规模", "1,067,371 行交易明细", "99,441 个订单"],
    ["清洗后", "773,334 行，36,664 个订单", "96,478 个已交付订单"],
    ["客户数", "5,860", "93,358（按 customer_unique_id）"],
    ["国家/地区", "41 个国家，英国客户 5,337 人", "巴西 27 个州，圣保罗州 39,145 人"],
    ["总销售额", "£16,761,903", "R$15,424,464（含运费）"],
  ], [1.4, 3, 3]),
  H2("2.2 清洗规则"),
  PN("**UCI：**"),
  B("合并两个工作表（Year 2009-2010、Year 2010-2011）。"),
  B("去掉没有客户编号的行（剩 824,364 行）。"),
  B("数量 ≤ 0 的退货/取消行 18,390 行（涉及 2,572 个客户）单独保存，用于计算退货率，然后从明细中去掉。"),
  B("去掉单价 ≤ 0 的 71 行和重复行 26,124 行（两个工作表在 2010 年 12 月有重叠）。"),
  B("**去掉被整行取消的原订单 6,091 行（£612,901）**：只删取消行不够，原订单仍在会虚增销量。例如某客户 2011-12-09 下单 80,995 件、当天取消。匹配规则为同客户、同商品、同单价、数量相反，一条取消抵消一条原订单。"),
  PN("**Olist：**"),
  B("只保留已交付订单（96,478 个）。"),
  B("用 customer_unique_id 识别同一个用户（customer_id 是一单一号，不能用来认人）。"),
  B("订单金额 = 商品价格 + 运费。"),
  H2("2.3 数据局限"),
  B("UCI 数据是 2009–2011 年的，时间较早；客户以批发商为主。"),
  B("两个数据集都没有年龄、性别等人口属性，用户画像用地区、购买频率、客单价、复购情况来刻画。"),
  B("非英国客户较少：德国 106 人、法国 95 人、澳大利亚只有 14 人，国家对比结论仅供参考。"),
  B("Olist 数据到 2018 年 8 月结束，2018 年黑五不在数据中。"),
);

// 3 方法
add(
  H1("3 方法"),
  H2("3.1 RFM + K-Means 客群分群"),
  B("**R**（Recency）= 距基准日多少天没买；**F**（Frequency）= 订单数；**M**（Monetary）= 总消费金额。UCI 基准日为 2011-12-09，Olist 为 2018-08-29。"),
  B("RFM 严重右偏（UCI 的 M 中位数 £860，最大值 £579,129），所以**先取对数（log1p）再标准化**，否则 K-Means 会被极少数大客户主导。"),
  B("K 取 2–8，画肘部图并计算轮廓系数。K=2 只是把客户一分为二，对运营意义不大，因此在 K≥3 中选轮廓系数最高的 K。"),
  B("按各群 R/F/M 中位数与全体中位数比较给群命名（用中位数而非均值，避免被大客户拉偏）。"),
  B("国家对比：用全体客户训练的同一个模型给各国客户打标签，再比较各群占比，保证可比。"),
  H2("3.2 基线项目"),
  P("按老师建议，我们在 GitHub 上选了一个和本课题方法相同的半成品作为起点：alifialistu/RFMAnalysis-KMeans（Apache-2.0 许可，2020 年）。" +
    "它对 R、F、M 各自单独做 K=3 聚类再相加得到总分，不取对数，F 用交易行数。我们把它的原版 notebook 原样放在仓库 baseline/ 文件夹，" +
    "并在 src/02b_baseline_compare.py 中按它的方法重新实现，在我们的数据上与改进方法对比（结果见 4.4）。"),
  H2("3.3 流失预测"),
  B("**流失定义**：用 2011-06-09（含）之前的数据计算特征；如果客户在之后 90 天（2011-06-10 至 2011-09-07）一次都没有购买，记为流失。特征和标签时间不重叠，不会“偷看答案”。"),
  B("**特征**：R、F、M，加上 7 个新特征（表 3）。"),
  B("**模型**：随机森林、XGBoost；训练集 : 测试集 = 8 : 2（分层抽样）；处理类别不平衡（class_weight / scale_pos_weight）。"),
  B("**评价**：ROC-AUC、F1、精确率、召回率、混淆矩阵；并做“只用 RFM”与“RFM + 新特征”的对比实验。"),
  ...table("RFM 之外的 7 个新特征", ["特征", "含义"], [
    ["平均购买间隔", "相邻两次购买日期的平均间隔（天）"],
    ["购买间隔标准差", "购买是否规律"],
    ["复购率", "有购买的月份数 / 从首次购买到截止日的月份数"],
    ["商品种类数", "买过的不同商品编码数（UCI 没有品类字段）"],
    ["退货率", "退货订单数 /（购买订单数 + 退货订单数）"],
    ["客单价趋势", "后一半订单平均金额 / 前一半订单平均金额"],
    ["周末购买占比", "周六、周日下单的比例"],
  ], [1.4, 4]),
  H2("3.4 时间序列"),
  B("把 UCI 交易按天汇总为日销售额（没有销售的日子记 0，主要是周六和圣诞假期）。"),
  B("**季节分解**：statsmodels 加法模型，周期 7 天，分出趋势、季节、残差。"),
  B("**节日效应**：事件期营业日日均与两个基准比较：事件前 365 天（≈全年日均）和事件前 30 天。Olist 在 2016–2017 年快速增长，只用 365 天基准会夸大效应。"),
  B("**预测模型**：Holt-Winters（阻尼趋势 + 周季节）；ARIMA 用 SARIMA 形式，按 AIC 在小网格中选阶，结果为 SARIMA(2,1,2)(1,0,1,7)；另加“上周同一天”作为朴素对照。最后 30 天（2011-11-10 至 2011-12-09）作测试集，用 MAPE 和 MAE 评价。"),
  B("**备货预警规则**：未来 30 天预测日均 > 过去 30 天日均 × 1.5 时提醒备货；在 2011 年每周取一个起点（共 45 个）做回测。"),
);

// 4 结果一：分群
add(
  H1("4 结果一：客群分群画像"),
  H2("4.1 英国 UCI：4 个客群"),
  ...figure("02_选K_肘部法_轮廓系数.png", "UCI 选 K：肘部法 + 轮廓系数",
    "K≥3 中 K=4 的轮廓系数最高（0.364），肘部也大约在 4，因此分 4 群。"),
  ...table("UCI 各客群画像（中位数）", ["客群", "人数", "占比", "R（天）", "F（次）", "M（£）"], [
    ["高价值活跃客户", "1,175", "20.1%", "16", "13", "5,005"],
    ["流失风险客户", "1,474", "25.2%", "184", "4", "1,449"],
    ["新客户/潜力客户", "1,237", "21.1%", "23", "3", "725"],
    ["沉睡低价值客户", "1,974", "33.7%", "402", "1", "269"],
    ["全体", "5,860", "100%", "95", "3", "860"],
  ], [2.2, 1, 1, 1, 1, 1]),
  ...figure("02_客群雷达图.png", "UCI 各客群 RFM 雷达图",
    "高价值客户三项都最好；流失风险客户曾经买得多但已半年没来；新客户刚买过但次数少；沉睡客户三项都最差。"),
  H2("4.2 四国对比（英国、德国、法国、澳大利亚）"),
  ...figure("02_四国RFM分布对比.png", "四国客户 RFM 分布",
    "德国、法国客户最近购买更近（R 中位数 48 天、39 天，英国 98 天），消费金额也更高（M 中位数 £1,582、£1,017，英国 £823）。"),
  ...figure("02_四国客群占比对比.png", "四国客户的客群构成",
    "法国高价值客户占比最高（31.6%），德国沉睡客户最少（17.0%），英国与总体接近；澳大利亚只有 14 人，仅供参考。"),
  H2("4.3 巴西 Olist 与跨平台对比"),
  P("巴西 Olist 用同样方法聚类，K=3（轮廓系数 0.418）。由于 97% 的用户只买过一次，F 几乎是常数，群的含义和英国不同（表 5）。"),
  ...table("Olist 各用户群画像（中位数）", ["用户群", "人数", "占比", "R（天）", "F（次）", "M（R$）"], [
    ["高消费复购用户", "2,801", "3.0%", "199", "2", "226"],
    ["近期一次性用户", "19,145", "20.5%", "44", "1", "108"],
    ["沉睡一次性用户", "71,412", "76.5%", "270", "1", "105"],
  ], [2.2, 1, 1, 1, 1, 1]),
  ...figure("03_Olist客群雷达图.png", "Olist 各用户群 RFM 雷达图",
    "复购用户在 F、M 上明显领先，近期一次性用户只在“最近购买”上占优。"),
  ...figure("03_巴西四州客群占比.png", "巴西四个人口最多州的客群构成",
    "四个州差别不大，圣保罗州近期用户略多（22.8%），说明巴西内部的地区差异远小于跨平台差异。"),
  ...table("英国 UCI vs 巴西 Olist 用户画像", ["指标", "英国 UCI", "巴西 Olist"], [
    ["人均订单数", "6.26", "1.03"],
    ["复购率（买过 ≥2 次）", "**72.4%**", "**3.0%**"],
    ["买过 ≥5 次的用户", "36.6%", "0.02%"],
    ["复购用户首两单间隔（中位数）", "56 天", "28 天"],
    ["客单价中位数", "£302", "R$105"],
    ["客单价 P90 / 中位数", "2.73 倍", "2.91 倍"],
    ["前 10% 用户贡献销售额", "63.2%", "38.3%"],
  ], [3, 2, 2]),
  P("注：两个平台币种不同，金额只在平台内部比较；跨平台只比较次数、比例、天数等不带单位的指标。"),
  ...figure("03_跨平台用户画像对比.png", "跨平台用户画像对比",
    "英国客户反复下单、销售额集中在大客户；巴西用户几乎都只买一次、销售额分散，两个平台的核心问题完全不同。"),
  ...figure("03_跨平台客群构成.png", "两个平台的客群构成",
    "英国四个客群比较均衡；巴西 76.5% 是沉睡的一次性用户，复购用户只有 3%。"),
  H2("4.4 与基线项目的对比"),
  ...table("基线 vs 改进（同一评价空间：log1p + 标准化的 R/F/M）", ["方案", "群数", "轮廓系数↑", "CH 指数↑", "DB 指数↓", "最大群占比"], [
    ["基线：RFM 总分", "6", "0.039", "1,006", "1.600", "56.7%"],
    ["基线：会员等级", "3", "0.580", "94", "0.716", "99.7%"],
    ["**改进：log + 三维 K-Means**", "4", "0.364", "**4,998**", "0.935", "33.7%"],
  ], [2.6, 0.8, 1, 1, 1, 1.1]),
  ...figure("02b_基线vs改进_群人数分布.png", "基线与改进方法的各群人数分布",
    "基线“会员等级”把 99.7% 的客户都分进 Bronze，几乎没有区分度；改进方法 4 个群人数均衡。"),
  ...figure("02b_基线vs改进_聚类指标.png", "基线与改进方法的聚类质量指标",
    "改进方法的 CH 指数约为基线总分的 5 倍；基线会员等级的轮廓系数虽高，但只是因为几乎所有人在同一群。"),
  P("我们还发现基线的三个问题：（1）不取对数，M 单独聚类得到 5,843 / 15 / 2 人；（2）F 用交易行数，一张订单买 20 种商品会被算作 20 次；" +
    "（3）原 notebook 画肘部图时把客户编号也当成了特征，因此它选的 K=3 不可靠。"),
);

// 5 结果二：流失预测
add(
  H1("5 结果二：流失预测"),
  P("在 2011-06-09 之前买过东西的客户共 4,957 人，其中 3,374 人（68.1%）在随后 90 天没有再买，记为流失。测试集 992 人。"),
  ...table("流失预测结果（测试集，阈值 0.5）", ["特征组", "模型", "ROC-AUC", "F1", "精确率", "召回率"], [
    ["只用 RFM（3 个）", "随机森林", "0.848", "0.835", "0.872", "0.800"],
    ["只用 RFM（3 个）", "XGBoost", "0.848", "0.817", "0.859", "0.778"],
    ["RFM + 7 个新特征", "**随机森林**", "**0.862**", "**0.841**", "0.869", "0.815"],
    ["RFM + 7 个新特征", "XGBoost", "0.847", "0.835", "0.869", "0.804"],
  ], [2.2, 1.4, 1, 1, 1, 1]),
  P("随机森林加入新特征后 ROC-AUC 从 0.848 提高到 0.862，F1 从 0.835 提高到 0.841；XGBoost 加入新特征后 AUC 基本不变（0.848 → 0.847），F1 从 0.817 提高到 0.835。" +
    "新特征有一定帮助，但提升幅度不大，结论应谨慎看待。"),
  ...figure("04_ROC曲线.png", "ROC 曲线：只用 RFM vs 加入新特征",
    "四条曲线都远高于对角线；实线（加新特征）的随机森林整体略高。"),
  ...figure("04_混淆矩阵.png", "流失预测混淆矩阵（测试集）",
    "随机森林正确识别了 675 个流失客户中的 550 个，同时有 83 个留存客户被误判为流失。"),
  ...figure("04_特征重要性.png", "特征重要性",
    "最重要的是新特征“复购率”（两个模型平均 0.296），其次是 R（0.135）和 M（0.112）。"),
  P("**最重要的 3 个特征**：复购率、R、M。流失客户的复购率中位数只有 0.17，留存客户是 0.40；流失客户已有 204 天没买（中位数），留存客户只有 39 天。" +
    "退货率和周末购买占比的作用最小。"),
  P("**实际效果**：按两个模型的平均流失概率排序，测试集中风险最高的 20%（198 人）里有 **94.9%** 真的流失，而测试集整体流失率是 68.0%。运营可以优先挽回这批客户。"),
);

// 6 结果三：时间规律
add(
  H1("6 结果三：时间规律与预测"),
  H2("6.1 季节分解"),
  ...figure("05_季节分解.png", "UCI 日销售额季节分解",
    "趋势在每年 9–11 月明显抬升、圣诞到年初跌到最低；一周中周四最高（比平均高约 £1.2 万），周六几乎不营业。"),
  H2("6.2 节日与旺季效应"),
  ...table("节日 / 旺季效应（营业日日均）", ["事件", "比前 365 天", "比前 30 天"], [
    ["英国 黑五当天 2010", "+3.1%", "−33.1%"],
    ["英国 黑五–网络星期一 2010", "+43.1%", "−7.3%"],
    ["英国 黑五当天 2011", "−4.1%", "−40.3%"],
    ["英国 黑五–网络星期一 2011", "+14.1%", "−28.9%"],
    ["英国 圣诞前两周 2010", "−27.4%", "−51.4%"],
    ["**英国 9–11 月旺季 2010**", "**+57.2%**", "+72.1%"],
    ["**英国 9–11 月旺季 2011**", "**+46.7%**", "+60.6%"],
    ["**巴西 黑五当天 2017**", "+916.7%", "**+542.7%**"],
    ["巴西 黑五–网络星期一 2017", "+414.0%", "+225.0%"],
  ], [3, 1.5, 1.5]),
  ...figure("05_节日效应.png", "月销售额与节日效应",
    "英国连续两年都在 9–11 月形成高峰；黑五当天和圣诞前没有增长；巴西黑五当天是前 30 天日均的 6.4 倍。"),
  P("**解读**：英国 UCI 是礼品批发商，客户会在 9–11 月提前进货，到黑五和圣诞时已经备好货，所以这家公司的“节日”实际上提前了 1–3 个月。" +
    "巴西 Olist 的用户是个人消费者，黑五是真正的购物节。这说明**同样的节日对不同平台的影响完全不同**，正好对应老师“不同平台消费群体不同”的观点。"),
  H2("6.3 销量预测"),
  ...table("预测模型对比（测试集 2011-11-10 至 2011-12-09）", ["模型", "MAPE", "MAE"], [
    ["**Holt-Winters（阻尼趋势 + 周季节）**", "**26.7%**", "**£9,806**"],
    ["SARIMA(2,1,2)(1,0,1,7)", "33.9%", "£10,985"],
    ["对照：上周同一天", "33.9%", "£10,883"],
  ], [3.5, 1, 1]),
  P("MAPE 只在有销售的日子上计算（销售额为 0 时无法作分母）。Holt-Winters 最准；SARIMA 和朴素方法差不多，说明在这份数据上更复杂的模型不一定更好。"),
  ...figure("05_预测图.png", "日销售额预测：测试期对比与未来 30 天",
    "两个模型都抓住了一周内的起伏，但都低估了个别高峰日；未来 30 天预测日均约 £3.5 万，没有超过预警线。"),
  P("注：未来 30 天（2011-12-10 至 2012-01-08）的预测没有考虑圣诞停业，实际销量会更低。"),
  H2("6.4 备货预警规则与回测"),
  ...table("备货预警回测（2011 年 45 个起点，实际需要备货 5 次）", ["预警方法", "发出预警", "预警正确", "漏报", "误报"], [
    ["Holt-Winters 预测", "2", "1", "4", "1"],
    ["**去年同期涨幅（同比）**", "4", "**3**", "2", "1"],
  ], [3, 1, 1, 1, 1]),
  P("Holt-Winters 只学到了“一周”的规律，学不到“一年”的规律，所以没能提前预测出 9 月的销量猛增（实际比前 30 天高 63%–79%）。" +
    "改用“去年同期涨幅”后，9 月的 3 次猛增全部提前报出。**建议：短期（未来几天）排班和补货用 Holt-Winters，季度备货看去年同期。**"),
);

// 7 商业策略
add(
  H1("7 商业策略"),
  H2("7.1 高价值客户怎么留"),
  B("**高价值活跃客户（20.1%）**：VIP 服务、专属折扣、新品优先；他们贡献了大部分销售额（英国前 10% 用户贡献 63.2% 销售额）。"),
  B("**流失风险客户（25.2%）**：曾经买过约 4 次（中位数），但已约半年没来，优先发召回优惠券。"),
  B("**新客户/潜力客户（21.1%）**：推第二单优惠，把一次购买变成习惯。"),
  B("**沉睡低价值客户（33.7%）**：降低投入，只做低成本的群发触达。"),
  H2("7.2 流失预警怎么做"),
  B("每月用流失模型给客户打分，风险最高的 20% 进入挽回名单（测试中命中率 94.9%）。"),
  B("重点盯“复购率”下降的客户：复购率是最重要的流失信号。"),
  H2("7.3 节日怎么备货"),
  B("**英国批发型平台**：8 月底开始按“去年同期涨幅”备货，迎接 9–11 月旺季；黑五和圣诞不需要额外加量。"),
  B("**巴西零售型平台**：黑五前重点备货，当天销售额可达平时的 6 倍以上。"),
  B("日常补货用 Holt-Winters 预测下周每天的销量（周四多、周六少）。"),
  H2("7.4 不同平台不同重点"),
  B("**英国（复购率 72%）**：核心是留住老客户，流失预警最有价值。"),
  B("**巴西（复购率 3%）**：核心是把首单用户变成回头客，提高复购比预测流失更重要。"),
  H2("7.5 落地：通用运营报表工具"),
  P("为了让上面的方法能被其他店铺直接使用，我们把分群、流失预测和备货预警整理成一个通用工具（tool/shop_ops.py）。" +
    "店铺只需导出订单表（至少包含客户编号、下单时间、金额），再写一个说明“哪一列是什么”的配置文件，运行一条命令，" +
    "就能得到一份 Excel 运营报表：总览、客群概览、挽回名单（高风险标红并附建议）、客户明细、备货预警、未来 7 天销量预测和模型评估。" +
    "每次运行都用店铺自己的数据重新训练；如果模型不可信，工具会自动提醒，而不是照常输出名单。"),
  ...table("通用工具在四家真实店铺上的运行结果", ["店铺", "客户数", "客群", "流失模型", "工具结论"], [
    ["英国 UCI 礼品批发店", "5,860", "4 群（人数与第 4 章一致）", "AUC 0.771", "模型可用；挽回名单 960 人"],
    ["巴西 Olist 平台", "93,358", "3 群", "AUC 0.56", "99.4% 客户只买一次，自动提醒重点应是提高复购"],
    ["**美国 CDNOW 网上唱片店**", "23,502", "3 群", "AUC 0.823", "模型可用（换店不改代码）"],
    ["**台湾大丰（Ta Feng）超市**", "32,266", "4 群", "AUC 0.735（30 天窗口）", "模型可用；输出年龄画像"],
  ], [2.2, 1, 1.8, 1.3, 2.8]),
  P("Ta Feng 是台湾一家超市 2000-11 至 2001-02 的真实交易数据，带有顾客年龄段。工具据此输出各客群的年龄画像：高价值客户以 35–44 岁为主，" +
    "25 岁以下顾客在新客户和沉睡客户中占比更高，但各群差异不大。这在一定程度上弥补了 UCI 和 Olist 没有年龄信息的不足。"),
  P("CDNOW 是一家未参与前面分析的真实网店（1997–1998 年，Fader & Hardie 2001 年公开），用来检验“换一家店能否直接使用”：只写了配置文件，没有改代码。" +
    "注意：工具的流失模型以数据最后一天往前 90 天为训练窗口，与第 5 章的固定窗口实验不同，所以 UCI 的 AUC（0.771）与第 5 章（0.862）不能直接比较。" +
    "我们还用 13 项测试检查工具的可靠性（包括 2 家另外的真实店铺、中文表头 Excel、GBK 编码、金额带“¥”和千分位、没有订单号、含退货、新店、小店、配置写错等），全部通过。"),
  P("为了让不会编程的运营人员也能用，我们又做了双击版：双击仓库里的“运营报表工具.bat”打开图形界面，选择订单表后，程序按列名自动识别客户编号、下单时间、金额等" +
    "（四家真实店铺和中文表头 Excel 全部识别正确），确认后一键生成 Excel 并自动打开；设置可以保存，下次直接读取。前提是电脑已安装 Python 环境。"),
  ...figure("06_运营报表工具_双击版.png", "运营报表工具（双击版）",
    "选择订单表后自动识别各列（这里是英国 UCI 数据），不对可用下拉框修改，点“生成运营报表”即可。"),
  H2("7.6 演示：电商运营助手"),
  P("我们另外做了一个图形界面的“电商运营助手”（demo/assistant_gui.py），把结果做成运营人员能直接操作的四个页面：客群总览、查客户、挽回名单、备货预警，并在本机真实运行录屏（video/电商运营助手_演示录屏.mp4）。"),
  ...figure("06_运营助手_查客户.png", "电商运营助手：查客户",
    "输入客户编号，立即显示客群、最近购买、流失概率（红黄绿）和跟进建议。"),
  ...figure("06_运营助手_备货预警.png", "电商运营助手：备货预警",
    "回到 2011-09-05，按去年同期预计未来 30 天销量上涨 57%，超过预警线，红色提醒提前备货；事后实际上涨 68%。"),
);

// 8 结论与不足
add(
  H1("8 结论与不足"),
  H2("8.1 结论"),
  B("RFM 先取对数再三维 K-Means，可以把英国客户稳定分成 4 个有业务意义的群，效果明显优于基线项目。"),
  B("英国（批发）和巴西（零售）用户画像差异极大：复购率 72.4% vs 3.0%，节日高峰时间也不同。"),
  B("随机森林流失预测 ROC-AUC 0.862；“复购率”是最重要的新特征。"),
  B("时间维度上，英国旺季是 9–11 月，巴西是黑五；Holt-Winters 短期预测最准，季度备货用同比规则更可靠。"),
  B("方法已整理成通用运营报表工具，在四家真实店铺上不改代码即可运行，其中未参与分析的 CDNOW 和台湾 Ta Feng 流失模型 AUC 分别为 0.823 和 0.735。"),
  H2("8.2 不足与改进方向"),
  B("通用工具已在台湾超市（Ta Feng）上测试，但还没有在大陆电商平台（淘宝、京东等）的数据上试过，这类数据需要登录申请；使用前需要安装 Python 环境。"),
  B("挽回名单的实际效果需要在真实店铺做 A/B 测试（一半客户发券、一半不发）。我们已做好 A/B 测试工具（tool/ab_test.py），并用 UCI 历史数据做了 A/A 测试：" +
    "两组都不发券时，工具正确判断“看不出差别”（p = 0.236），没有误报；同时提示这份名单每组 567 人，少于看出 5 个百分点提升所需的 1,383 人。"),
  B("流失预测只对有回购习惯的店铺有效；像 Olist 这样绝大多数客户只买一次的店铺，重点应放在提高复购。"),
  B("UCI 数据是 2009–2011 年的，较旧；且客户主要是批发商，结论不一定适用于零售电商。"),
  B("两个数据集都没有年龄等人口属性，无法做年龄画像；Olist 本次没有使用商品品类表。"),
  B("流失定义固定为 90 天，可以再试 60 天、180 天等窗口；流失率 68.1% 偏高，因为包括了很早以前就不来的客户。"),
  B("测试集只划分了一次，结果有随机波动；可以改用交叉验证。新特征对 XGBoost 几乎没有提升。"),
  B("时序模型只建模了周季节，没有年季节；数据只有两年，年季节模型难以可靠估计。"),
  B("非英国国家样本少（澳大利亚只有 14 人），国家对比只能作参考。"),
);

// 附录
add(
  H1("附录：代码、分工与说明"),
  B("**代码仓库**：https://github.com/kaikkkkkktfufif/ecommerce-rfm-churn 。按 src/01–05 的顺序运行可以复现报告中的全部数字和图表。"),
  B("**分工**：罗祺骞负责分群主线（数据预处理、RFM、K-Means、基线对比、跨平台对比）；游泓柯负责预测主线（特征工程、流失预测、时间序列、商业策略）；数据清洗和报告由两人共同完成。"),
  B("**基线项目**：alifialistu/RFMAnalysis-KMeans（Apache-2.0），原版保存在仓库 baseline/ 文件夹，详见 docs/参考项目.md。"),
  B("**通用运营工具**：tool/shop_ops.py，使用方法见 tool/使用说明.md，测试见 tool/tests/run_tests.py；演示程序 demo/assistant_gui.py，演示视频 video/电商运营助手_演示录屏.mp4。"),
  B("**CDNOW 数据**：Fader, P. S. & Hardie, B. G. S. (2001). Forecasting Repeat Sales at CDNOW: A Case Study. Interfaces, 31 (May–June), Part 2 of 2, S94–S107；数据下载 http://www.brucehardie.com/datasets/ 。"),
  B("**数据来源**：UCI Machine Learning Repository — Online Retail II（CC BY 4.0）；Olist Brazilian E-Commerce Public Dataset（GitHub olist/work-at-olist-data）。"),
  B("**工具说明**：本项目使用 Python（pandas、scikit-learn、XGBoost、statsmodels、matplotlib），代码编写过程中使用了 AI 编程助手（Claude Code）辅助；所有结果均由代码实际运行得出。"),
);

// ---------- 文档 ----------
const doc = new Document({
  creator: "罗祺骞、游泓柯",
  title: "基于电商数据的用户行为分析与客群分群",
  styles: {
    default: { document: { run: { font: BODY, size: 24 }, paragraph: { spacing: { line: 360, after: 80 } } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: HEAD, size: 32, bold: true }, paragraph: { spacing: { before: 360, after: 200 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: HEAD, size: 28, bold: true }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•",
    alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 480, hanging: 280 } } } }] }] },
  features: { updateFields: true },
  sections: [{
    properties: { page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER,
      children: [new TextRun({ children: [PageNumber.CURRENT], size: 20 })] })] }) },
    children: content,
  }],
});

Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  console.log(`已生成：${OUT}（图 ${figNo} 张，表 ${tabNo} 张）`);
});
