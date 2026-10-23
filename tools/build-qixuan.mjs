// 从真题页抽「七选五」：短文(含 36-40 空) + A-G 七个选项 + 答案
// node tools/build-qixuan.mjs → data/qixuan.json + data/qixuan.js + data/report-qixuan.md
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

const SOURCES = [
  { year: 2024, label: "2024 新高考Ⅰ卷", files: ["yy-sohu.html"] },
  { year: 2023, label: "2023 新高考Ⅰ卷", files: Array.from({ length: 9 }, (_, i) => `yy-2023-${i}.html`) },
  { year: 2025, label: "2025 全国一卷", files: Array.from({ length: 11 }, (_, i) => `yy-2025-${i || 1}.html`) },
];

const out = [];
const log = [];

for (const src of SOURCES) {
  let text = "";
  for (const f of src.files) { try { text += " " + h2t(readFileSync(`data-src/exam/${f}`, "utf8")); } catch {} }
  if (!text) { log.push(`- ${src.label}：没读到页面`); continue; }

  // 1) 空位 36-40
  const blanks = [36, 37, 38, 39, 40];
  const pos = {};
  for (const n of blanks) {
    const m = text.match(new RegExp(`_{2,}\\s*${n}\\s*_{2,}`));
    if (m) pos[n] = m.index;
  }
  if (Object.keys(pos).length < 5) { log.push(`- ${src.label}：缺空位（找到 ${Object.keys(pos).length}/5）`); continue; }

  const start = pos[36], end = pos[40] + 20;
  // 2) 短文：从第一个空往前找到段落起点（上一段结束），到第 40 空后一句
  let pStart = text.lastIndexOf("。", start);
  pStart = Math.max(pStart, start - 900);
  const passageEnd = Math.min(text.length, end + 320);
  const passage = text.slice(pStart, passageEnd);

  // 3) 选项 A-G：短文之后按 "A. xxx B. xxx" 切
  const afterPassage = text.slice(end, end + 1800);
  const optRe = /([A-G])[.．]\s*([^\n]{6,220}?)(?=\s*[A-G][.．]\s|【答案】|【解析】|$)/g;
  const options = [];
  let m;
  while ((m = optRe.exec(afterPassage))) {
    const body = m[2].trim().replace(/\s+/g, " ");
    if (body && !options.some((o) => o.label === m[1])) options.push({ label: m[1], text: body });
  }

  // 4) 答案：36. F 这类
  const ansZone = afterPassage.split(/【解析】/)[0];
  const answers = {};
  for (const mm of ansZone.matchAll(/(3[6-9]|40)\s*[.．、]?\s*([A-G])/g)) answers[Number(mm[1])] = mm[2];

  const okOpts = options.length >= 6;
  const okAns = Object.keys(answers).length >= 4;
  if (!okOpts || !okAns) {
    log.push(`- ${src.label}：选项 ${options.length} 个 / 答案 ${Object.keys(answers).length} 个 —— 不足，跳过`);
    continue;
  }

  // 5) 把短文按空位切成 5 段上下文
  const segs = [];
  let cursor = 0;
  for (const n of blanks) {
    const at = passage.indexOf("____" + n) >= 0 ? passage.indexOf("____" + n) : passage.search(new RegExp(`_{2,}\\s*${n}\\s*_{2,}`));
    segs.push({ no: n, at: at >= 0 ? at : -1 });
  }
  if (segs.some((s) => s.at < 0)) { log.push(`- ${src.label}：短文切片失败`); continue; }

  for (let i = 0; i < blanks.length; i++) {
    const n = blanks[i];
    const at = segs[i].at;
    const prevEnd = i === 0 ? 0 : segs[i - 1].at;
    const nextStart = i === blanks.length - 1 ? passage.length : segs[i + 1].at;
    // 上下文：前 260 字符 / 后 260 字符，按句界截
    let before = passage.slice(Math.max(0, at - 300), at).trim();
    let after = passage.slice(at, Math.min(passage.length, at + 300)).replace(new RegExp(`_{2,}\\s*${n}\\s*_{2,}`), "").trim();
    const bCut = before.lastIndexOf(". ");
    if (bCut > 60) before = before.slice(bCut + 2);
    const aCut = after.indexOf(". ");
    if (aCut > 40 && aCut < after.length - 20) after = after.slice(0, aCut + 1);

    out.push({
      id: `qx:${src.year}-${n}`,
      year: src.year,
      paper: src.label,
      no: n,
      before: before.replace(/\s+/g, " "),
      after: after.replace(/\s+/g, " "),
      options,
      answer: answers[n],
    });
  }
  log.push(`- ${src.label}：选项 ${options.length} 个 / 答案 ${Object.keys(answers).length} 个 → 成题 **${blanks.length}**`);
}

writeFileSync("data/qixuan.json", JSON.stringify(out, null, 0));
writeFileSync("data/qixuan.js", "window.__QIXUAN__=" + JSON.stringify(out) + ";\n", "utf8");

const byYear = {};
for (const x of out) byYear[x.year] = (byYear[x.year] ?? 0) + 1;
const R = [];
R.push("# 七选五（真题）抽取报告");
R.push("");
R.push("共 **" + out.length + "** 题（每题给出前文/后文与 A–G 七个选项）");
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
  R.push("[" + x.paper + " 第" + x.no + "空] 答案：" + x.answer);
  R.push("  前文…" + x.before.slice(-110));
  R.push("  后文…" + x.after.slice(0, 110));
}
R.push("```");
writeFileSync("data/report-qixuan.md", R.join("\n"), "utf8");

console.log("七选五 " + out.length + " 题");
for (const l of log) console.log(l);