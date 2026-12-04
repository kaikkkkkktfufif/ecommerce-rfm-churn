// 在本机真实运行网页版“电商运营助手”并录屏（Playwright 只录浏览器页面，不会录到桌面上的其他窗口）。
// 由 video/make_web_demo.py 调用：先启动 tool/web_app.py，再运行本脚本。
// 环境变量：PW_CORE = playwright-core 所在目录；APP = 网页版地址；OUTDIR = 录像输出目录；PYTHON = Python 解释器
// 输出：OUTDIR 下每段一个 .webm，以及 marks.json（每段里各个时间点，单位秒，用于剪辑和配音对齐）
const path = require("path");
const fs = require("fs");
const { chromium } = require(process.env.PW_CORE);

const APP = process.env.APP || "http://127.0.0.1:8791";
const OUTDIR = process.env.OUTDIR;
const ROOT = path.resolve(__dirname, "..");
const WEB = path.join(ROOT, "video", "_web");
const SIZE = { width: 1440, height: 900 };
const marks = {};

// 画面上显示一个紫色圆点代表鼠标（录像本身不带鼠标）
const CURSOR = () => {
  window.addEventListener("DOMContentLoaded", () => {
    const c = document.createElement("div");
    Object.assign(c.style, { position: "fixed", width: "24px", height: "24px", borderRadius: "50%", background: "rgba(185,162,255,.40)",
      border: "2px solid #E9DFFF", boxShadow: "0 0 14px rgba(139,92,246,.9)", zIndex: 2147483647, pointerEvents: "none", left: "-60px", top: "-60px",
      transform: "translate(-50%,-50%)", transition: "transform .12s" });
    document.body.appendChild(c);
    addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    addEventListener("mousedown", () => (c.style.transform = "translate(-50%,-50%) scale(.6)"), true);
    addEventListener("mouseup", () => (c.style.transform = "translate(-50%,-50%)"), true);
  });
};

const ONLY = (process.env.SEGMENTS || "raw,uci,hm").split(",");  // 只重录其中几段时用，其余段的录像和时间点保留
async function segment(browser, name, fn) {
  if (!ONLY.includes(name)) return;
  const ctx = await browser.newContext({ viewport: SIZE, recordVideo: { dir: OUTDIR, size: SIZE }, acceptDownloads: true });
  await ctx.addInitScript(CURSOR);
  const page = await ctx.newPage();
  const t0 = Date.now();
  const m = (k) => { marks[name][k] = (Date.now() - t0) / 1000; };
  marks[name] = {};
  const wait = (s) => page.waitForTimeout(s * 1000);
  const point = async (loc) => {
    await loc.scrollIntoViewIfNeeded();
    const b = await loc.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 25 });
    await wait(0.35);
  };
  const hl = async (loc, s = 2) => {  // 指向并加紫色框，停留 s 秒
    await point(loc);
    await loc.evaluate((e) => { e.dataset.ol = e.style.outline; e.style.outline = "3px solid #A78BFA"; e.style.outlineOffset = "4px"; e.style.borderRadius ||= "10px"; });
    await wait(s);
    await loc.evaluate((e) => { e.style.outline = e.dataset.ol || ""; });
  };
  const click = async (loc) => { await point(loc); await loc.click(); };
  const scrollTo = async (sel, s = 1.2) => {
    await page.evaluate((q) => document.querySelector(q).scrollIntoView({ behavior: "smooth", block: "start" }), sel);
    await wait(s);
  };
  try {
    await fn({ page, m, wait, point, click, scrollTo, hl });
  } finally {
    m("end");
    const v = page.video();
    await ctx.close();
    fs.renameSync(await v.path(), path.join(OUTDIR, name + ".webm"));
  }
}

(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });
  const browser = await chromium.launch();

  // 1 原始数据
  await segment(browser, "raw", async ({ page, m, wait, point }) => {
    await page.goto("file:///" + path.join(WEB, "raw.html").replace(/\\/g, "/"));
    await wait(1.5);
    await point(page.locator("tr.bad").first());
    await wait(2);
    await point(page.locator("tr.miss").first());
    await wait(2);
  });

  // 2 导入、分析、看板、导出（英国 UCI 示例）
  await segment(browser, "uci", async ({ page, m, wait, point, click, scrollTo, hl }) => {
    await page.goto(APP);
    await page.waitForSelector(".ex");
    await wait(1.5);
    await point(page.locator("#drop"));
    await wait(1.5);
    await click(page.locator(".ex", { hasText: "英国" }));
    await page.waitForSelector("#v2 #prev tr", { state: "visible" });
    m("mapping");
    await wait(1.5);
    await point(page.locator("#prev"));
    await wait(2);
    await point(page.locator("#map"));
    await wait(2.5);
    await click(page.locator("#run"));
    m("run");
    await page.waitForSelector("#v3 #kpis", { state: "visible", timeout: 300000 });
    m("dash");
    await wait(1.5);
    // 版面导览：从上到下逐块指一遍（每块加紫色框）
    m("top");
    await hl(page.locator(".steps"), 2.5);
    await hl(page.locator("#dTitle"), 2);
    await hl(page.locator("#dl"), 2);
    m("kpis");
    await hl(page.locator("#kpis"), 3.5);
    await scrollTo(".r-seg");
    m("seg");
    await hl(page.locator("#cSeg"), 3);
    await hl(page.locator("#segs"), 4);
    await scrollTo(".r-rescue");
    m("rescue");
    await hl(page.locator("#rTable"), 2.5);
    await click(page.locator("#rRisk"));
    await page.locator("#rRisk").selectOption({ index: 1 }).catch(() => {});
    await wait(1.5);
    await click(page.locator("#rTable tr[data-id]").first());
    await wait(1.5);
    await hl(page.locator("#cbox"), 3.5);
    await scrollTo(".r-stock");
    m("stock");
    await click(page.locator("#sDate"));
    await page.locator("#sDate").fill("2011-09-05");
    await click(page.getByRole("button", { name: "按这一天预测" }));
    await wait(2.5);
    await hl(page.locator("#cStock"), 3.5);
    await scrollTo(".r-model");
    m("model");
    await hl(page.locator("#mInfo"), 3);
    await hl(page.locator("#cImp"), 3);
    m("analysis");  // 模型分析：选 K、雷达图、ROC、混淆矩阵、季节规律、预测检验、地区对比
    await scrollTo(".sec", 1.5);
    await hl(page.locator("#cK"), 2.5);
    await hl(page.locator("#cRadar"), 2.5);
    await scrollTo("#cRoc", 1.2);
    m("a_roc");
    await hl(page.locator("#cRoc"), 2.5);
    await hl(page.locator("#cmBox .cm"), 3);
    await scrollTo("#cMonth", 1.2);
    m("a_month");
    await hl(page.locator("#cMonth"), 2.5);
    await hl(page.locator("#cWeek"), 2.5);
    await scrollTo("#cTrend", 1.2);
    m("a_trend");
    await hl(page.locator("#cTrend"), 2.5);
    await hl(page.locator("#cFc"), 2.5);
    await scrollTo("#regRow", 1.2);
    m("a_reg");
    await hl(page.locator("#regRow"), 3);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    await wait(1.2);
    m("download");
    const [dl] = await Promise.all([page.waitForEvent("download"), click(page.locator("#dl"))]);
    await dl.saveAs(path.join(OUTDIR, "uci_报表.xlsx"));  // 之后由 record_excel.ps1 用真正的 Excel 打开录屏
    await wait(2);
  });

  // 3 大数据：H&M 3,000 多万行
  await segment(browser, "hm", async ({ page, m, wait, point, click, scrollTo }) => {
    await page.goto(APP);
    await page.waitForSelector(".ex");
    await wait(1);
    await click(page.locator(".ex", { hasText: "H&M" }));
    await page.waitForSelector("#v2 #prev tr", { state: "visible", timeout: 120000 });
    m("mapping");
    await wait(1.5);
    await point(page.locator("#map"));
    await wait(2);
    await click(page.locator("#run"));
    m("run");
    await page.waitForSelector("#v3 #kpis", { state: "visible", timeout: 1800000 });
    m("dash");
    await wait(2.5);
    await point(page.locator("#kpis"));
    await wait(2.5);
    await scrollTo("#segs");
    await wait(2.5);
    await scrollTo("#mInfo");
    await point(page.locator("#mInfo"));
    await wait(2);
    m("analysis");
    await scrollTo(".sec", 1.5);
    await wait(2);
    await scrollTo("#cRoc", 1.2);
    await point(page.locator("#cmBox .cm"));
    await wait(2.5);
    await scrollTo("#cMonth", 1.2);
    await wait(2.5);
  });

  await browser.close();
  const mf = path.join(OUTDIR, "marks.json");
  if (fs.existsSync(mf)) for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(mf, "utf-8")))) if (!ONLY.includes(k)) marks[k] = v;
  fs.writeFileSync(path.join(OUTDIR, "marks.json"), JSON.stringify(marks, null, 2));
  console.log(JSON.stringify(marks));
})().catch((e) => { console.error(e); process.exit(1); });
