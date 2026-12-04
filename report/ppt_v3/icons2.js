// 后三页用的大图标：node icons2.js 输出目录 名称:颜色 …（Lu* 线条图标；Si* 品牌图标），之后用 pymupdf 转 PNG
const React = require("react"), RDS = require("react-dom/server"), lu = require("react-icons/lu"), si = require("react-icons/si");
const fs = require("fs");
const out = process.argv[2];
for (const arg of process.argv.slice(3)) {
  const [n, col] = arg.split(":"), lib = n.startsWith("Si") ? si : lu;
  if (!lib[n]) { console.log("缺少", n); continue; }
  const svg = RDS.renderToStaticMarkup(React.createElement(lib[n], { size: 512, strokeWidth: 1.5 }))
    .replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"').replace(/currentColor/g, "#" + col);
  fs.writeFileSync(`${out}/big_${n}_${col}.svg`, svg);
}
