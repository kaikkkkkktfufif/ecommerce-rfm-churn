// 生成答辩讲稿 Word：node report/ppt_v3/script_doc.js（讲稿来自 notes.json，与 PPT 备注一致）
const fs = require("fs"), path = require("path");
const { execSync } = require("child_process");
const { Document, Packer, Paragraph, TextRun, HeadingLevel } = require("docx");
const ROOT = path.resolve(__dirname, "..", "..");
const NC = execSync("git rev-list --count HEAD", { cwd: ROOT, encoding: "utf-8" }).trim();
const notes = JSON.parse(fs.readFileSync(path.join(__dirname, "notes.json"), "utf-8")).map((t) => t.replace("{NCOMMIT}", NC));
const titles = ["封面", "我们的项目（GitHub）", "起点：开源半成品", "出发点：痛点与老师意见", "探索①　数据", "探索②　方法改进", "探索③　十轮迭代", "分工与统筹", "探索④　界面三个版本",
  "成果①　客群", "成果②　平台差异", "成果③　流失预测", "成果④　时间规律", "成果⑤　预测与备货", "成果⑥　运营助手", "看板①　客服视角", "看板②　采购视角", "看板③　分群依据", "看板④　流失模型依据",
  "成果⑦　演示视频", "成果⑧　外部验证与规模", "AI 辅助", "反思", "致谢"];
const F = "Microsoft YaHei";
const secs = notes.map((t, i) => i === 19 ? 100 : Math.round((t.match(/[\u4e00-\u9fff]/g) || []).length / 250 * 60));
let acc = 0;
const kids = [new Paragraph({ children: [new TextRun({ text: "答辩讲稿（约 12 分钟 · 学术汇报）", bold: true, size: 40, font: F })], spacing: { after: 200 } }),
  new Paragraph({ children: [new TextRun({ text: "与《汇报PPT_第三版》每页备注一致。第 1–9 页（项目起点、探索过程、分工与统筹）由游泓柯讲，第 10–24 页（研究成果、不足与总结）由罗祺骞讲。每页标出建议用时和累计时间（按每分钟约 250 字）；第 20 页播放视频约 1.5 分钟。", size: 24, color: "666666", font: F })], spacing: { after: 300 } })];
notes.forEach((t, i) => {
  acc += secs[i];
  const mm = `${Math.floor(acc / 60)}:${String(acc % 60).padStart(2, "0")}`;
  if (i === 0 || i === 9) kids.push(new Paragraph({ heading: HeadingLevel.HEADING_1, spacing: { before: 400, after: 100 },
    children: [new TextRun({ text: i === 0 ? "主讲：游泓柯（第 1–9 页）" : "主讲：罗祺骞（第 10–24 页）", bold: true, size: 34, font: F, color: i === 0 ? "0E7490" : "B45309" })] }));
  kids.push(new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 300, after: 100 },
    children: [new TextRun({ text: `第 ${i + 1} 页　${titles[i]}`, bold: true, size: 30, font: F, color: "047857" }),
      new TextRun({ text: `　约 ${secs[i]} 秒 · 累计 ${mm}`, size: 22, font: F, color: "888888" })] }));
  kids.push(new Paragraph({ spacing: { line: 420, after: 120 }, children: [new TextRun({ text: t, size: 28, font: F })] }));
});
const doc = new Document({ sections: [{ properties: {}, children: kids }] });
const out = path.join(ROOT, "report", "答辩讲稿_12分钟_分工版.docx");
Packer.toBuffer(doc).then((b) => { fs.writeFileSync(out, b); console.log("已生成：" + out + "，总计约 " + Math.round(acc / 6) / 10 + " 分钟"); });
