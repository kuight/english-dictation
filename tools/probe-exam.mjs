// 探针 2：看清英语真题页的正文结构，确定切片锚点
import { readFileSync } from "node:fs";

const html = readFileSync("data-src/exam/yy-sohu.html", "utf8");
const text = html
  .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
  .replace(/<br\s*\/?>/gi, "\n")
  .replace(/<\/(p|div|h[1-6]|li)>/gi, "\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;|&#160;/g, " ")
  .replace(/&amp;/g, "&")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&quot;/g, '"')
  .replace(/[ \t\u3000]+/g, " ")
  .replace(/\n\s*\n+/g, "\n")
  .trim();

console.log("正文长度:", text.length);

const anchors = ["第一部分", "第二部分", "第一节", "第二节", "第三部分", "第四部分", "A\n", "B\n", "短文后的选项", "阅读下面短文"];
for (const a of anchors) {
  const idx = [];
  let i = text.indexOf(a);
  while (i >= 0 && idx.length < 8) { idx.push(i); i = text.indexOf(a, i + 1); }
  console.log(JSON.stringify(a), "→", idx.join(","));
}

console.log("\n=== 阅读第一节附近 (8800-9600) ===");
console.log(text.slice(8800, 9600));
console.log("\n=== 七选五/二节附近 ===");
const s2 = text.indexOf("第二节", 9000);
console.log("第二节 位置:", s2);
console.log(text.slice(s2, s2 + 700));