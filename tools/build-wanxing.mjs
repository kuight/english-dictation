// 抽「完形填空」：短文(41-55 空) + 每题 A-D 选项 + 官方答案
// node tools/build-wanxing.mjs → data/wanxing.json + .js + 报告
import { readFileSync, writeFileSync } from "node:fs";

const h2t = (h) =>
  h.replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t\u3000]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const SRC = [{ year: 2024, label: "2024 新高考Ⅰ卷", files: ["yy-sohu.html"] }];

const out = [];
const log = [];

for (const s of SRC) {
  let text = "";
  for (const f of s.files) { try { text += " " + h2t(readFileSync(`data-src/exam/${f}`, "utf8")); } catch {} }
  if (!text) { log.push("- " + s.label + "：没读到页面"); continue; }

  // ① 15 个空是否存在
  const nos = [...new Set([...text.matchAll(/_{2,}\s*(4[1-9]|5[0-5])\s*_{2,}/g)].map((m) => Number(m[1])))]
    .sort((a, b) => a - b);
  if (nos.length < 15) { log.push("- " + s.label + "：只找到 " + nos.length + " 个空"); continue; }

  // ② 短文：第一个空所在段落 → 选项区之前
  const firstBlank = text.search(new RegExp("_{2,}\\s*41\\s*_{2,}"));
  const optStart = text.search(/41[.．]\s*A[.．]/);
  if (firstBlank < 0 || optStart < 0 || optStart < firstBlank) { log.push("- " + s.label + "：定位失败"); continue; }
  // 段落起点：往回找上一个"。"或者退 700 字符
  let pStart = text.lastIndexOf("。", firstBlank);
  pStart = Math.max(pStart, firstBlank - 900);
  const passage = text.slice(pStart, optStart).trim();

  // ③ 选项
  const optZone = text.slice(optStart, optStart + 4000);
  const re = /(\d{2})[.．]\s*A[.．]\s*(.+?)\s+B[.．]\s*(.+?)\s+C[.．]\s*(.+?)\s+D[.．]\s*(.+?)(?=\s*\d{2}[.．]\s*A[.．]|【答案】|$)/g;
  const qs = [];
  let m;
  while ((m = re.exec(optZone))) {
    const no = Number(m[1]);
    if (no < 41 || no > 55) continue;
    qs.push({ no, opts: [m[2], m[3], m[4], m[5]].map((x) => x.trim().replace(/\s+/g, " ")) });
  }

  // ④ 答案：找 "完形" 后的一串 A-D
  const ansZone = text.slice(optStart);
  let answers = {};
  const run = ansZone.match(/完形[^A-D]{0,20}([A-D\s]{15,40})/);
  if (run) {
    const letters = run[1].replace(/\s+/g, "");
    if (letters.length >= 15) for (let i = 0; i < 15; i++) answers[41 + i] = letters[i];
  }
  if (Object.keys(answers).length < 15) {
    for (const mm of ansZone.matchAll(/(4[1-9]|5[0-5])\s*[.．]\s*([A-D])/g)) answers[Number(mm[1])] = mm[2];
  }

  const got = qs.filter((q) => q.opts.length === 4 && q.opts.every(Boolean));
  if (got.length < 12 || Object.keys(answers).length < 12) {
    log.push("- " + s.label + "：选项 " + got.length + " 题 / 答案 " + Object.keys(answers).length + " 个 —— 不足");
    continue;
  }

  // ⑤ 切上下文
  for (const q of got) {
    const at = passage.search(new RegExp("_{2,}\\s*" + q.no + "\\s*_{2,}"));
    if (at < 0) continue;
    let before = passage.slice(Math.max(0, at - 260), at).trim();
    let after = passage.slice(at, Math.min(passage.length, at + 260))
      .replace(new RegExp("_{2,}\\s*" + q.no + "\\s*_{2,}"), "").trim();
    const bCut = before.lastIndexOf(". ");
    if (bCut > 50) before = before.slice(bCut + 2);
    const aCut = after.indexOf(". ");
    if (aCut > 30 && aCut < after.length - 10) after = after.slice(0, aCut + 1);

    out.push({
      id: "wx:" + s.year + "-" + q.no,
      year: s.year, paper: s.label, no: q.no,
      before: before.replace(/\s+/g, " "), after: after.replace(/\s+/g, " "),
      opts: q.opts,
      answer: answers[q.no] || "",
    });
  }
  log.push("- " + s.label + "：选项 " + got.length + " 题 / 答案 " + Object.keys(answers).length + " 个 → 成题 **" + out.length + "**");
}

writeFileSync("data/wanxing.json", JSON.stringify(out, null, 0));
writeFileSync("data/wanxing.js", "window.__WANXING__=" + JSON.stringify(out) + ";\n", "utf8");

const byYear = {};
for (const x of out) byYear[x.year] = (byYear[x.year] ?? 0) + 1;
const R = [];
R.push("# 完形填空（真题）抽取报告");
R.push("");
R.push("共 **" + out.length + "** 题，每题 4 个选项 + 官方答案。");
R.push("");
R.push("| 年份 | 题数 |");
R.push("| --- | --- |");
for (const [y, n] of Object.entries(byYear)) R.push("| " + y + " | " + n + " |");
R.push("");
R.push("## 抽取情况");
R.push("");
R.push(log.join("\n"));
R.push("");
R.push("## 样例");
R.push("");
R.push("```");
for (const x of out.slice(0, 3)) {
  R.push("[" + x.paper + " 第" + x.no + "空] 答案 " + x.answer);
  R.push("  …" + x.before.slice(-100) + " ____ " + x.after.slice(0, 80) + "…");
  R.push("  " + x.opts.map((o, i) => "ABCD"[i] + ". " + o).join("  "));
}
R.push("```");
writeFileSync("data/report-wanxing.md", R.join("\n"), "utf8");

console.log("完形填空 " + out.length + " 题");
for (const l of log) console.log(l);