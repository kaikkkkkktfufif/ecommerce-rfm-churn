const React = require("react"), RDS = require("react-dom/server"), lu = require("react-icons/lu");
const fs = require("fs");
// 用法：node icons.js 输出目录 LuXxx LuYyy …（lucide 线条图标 → SVG；再由 build.js 转 PNG）
const out = process.argv[2], names = process.argv.slice(3);
for (const n of names) {
  if (!lu[n]) { console.log("缺少", n); continue; }
  const svg = RDS.renderToStaticMarkup(React.createElement(lu[n], { size: 256, strokeWidth: 1.6 }))
    .replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"').replace(/currentColor/g, "#6EE7B7");
  fs.writeFileSync(`${out}/ic_${n}.svg`, svg);
}
