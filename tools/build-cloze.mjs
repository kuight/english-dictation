// 从真题页里抽出「语法填空」：短文 + 10 个空 + 官方答案 + 逐题考点解析
// node tools/build-cloze.mjs  →  data/cloze.json  data/report-cloze.md
import { readFileSync, writeFileSync } from "node:fs";

const html2text = (h) =>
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

// 每年卷子可能有多个分页文件，按序号拼起来
const SOURCES = [
  { year: 2024, label: "2024 新高考Ⅰ卷", files: ["yy-sohu.html"] },
  { year: 2023, label: "2023 新高考Ⅰ卷", files: Array.from({ length: 9 }, (_, i) => `yy-2023-${i}.html`) },
  { year: 2025, label: "2025 全国一卷", files: Array.from({ length: 11 }, (_, i) => `yy-2025-${i || 1}.html`) },
];

const out = [];
const report = [];

for (const src of SOURCES) {
  let text = "";
  for (const f of src.files) {
    try { text += " " + html2text(readFileSync(`data-src/exam/${f}`, "utf8")); } catch {}
  }
  if (!text) { report.push(`- ${src.label}：没读到文件`); continue; }

  // 语法填空在"语言运用"第二节，空位编号是最后一段连续号码
  const marks = [...text.matchAll(/_{2,}\s*(\d{2})\s*_{2,}/g)].map((m) => ({ no: Number(m[1]), at: m.index }));
  if (!marks.length) { report.push(`- ${src.label}：全卷没找到 56 形式的空位，跳过`); continue; }
  // 按出现位置聚成连续号码段
  const groups = [];
  let g = [];
  for (const mk of marks) {
    if (g.length && mk.no === g[g.length - 1].no + 1) g.push(mk);
    else { if (g.length) groups.push(g); g = [mk]; }
  }
  if (g.length) groups.push(g);
  // 新高考语法填空固定 10 空，且在七选五/完形之后 → 取"最后一段里的最后 10 空"
  const best = groups.filter((x) => x.length >= 10).slice(-1)[0];
  if (!best) { report.push(`- ${src.label}：没有 ≥10 空的连续段，跳过`); continue; }
  const ten = best.slice(-10);

  const from = ten[0].at;
  const tail = text.slice(from);
  const stopIdx = Math.min(
    ...[tail.search(/【答案】/), tail.search(/【解析】/)].filter((x) => x > 0).concat([tail.length])
  );
  const passage = tail.slice(0, stopIdx).trim();

  // 答案：56. xxx 57. yyy …
  const after = text.slice(from);
  const ai = after.search(/【答案】/);
  const ansBlock = ai >= 0 ? after.slice(ai + 4, ai + 4 + 600).split(/【解析】/)[0] : "";
  const answers = {};
  for (const ch of ansBlock.split(/(?=\d{2}\s*[.．、]?\s*[A-Za-z])/)) {
    const m = ch.match(/^(\d{2})\s*[.．、]?\s*([\s\S]{1,40})/);
    if (!m) continue;
    const no = Number(m[1]);
    const raw = m[2].trim().replace(/[。；，、.]+$/, "").trim();
    if (no >= 55 && no <= 66 && raw) answers[no] = raw;
  }

  // 逐题解析：56题详解】考查名词。句意：…
  const explain = {};
  const parts = after.split(/【\s*(\d{2})\s*题详解\s*】/);
  for (let i = 1; i < parts.length; i += 2) {
    const no = Number(parts[i]);
    const body = (parts[i + 1] || "").slice(0, 400);
    const point = (body.match(/考查([^。]{1,20})/) || [])[1] || "";
    explain[no] = { point: point.trim(), text: body.trim() };
  }

  let got = 0;
  for (const [noStr, raw] of Object.entries(answers)) {
    const no = Number(noStr);
    // 在这段短文里找该空的上下文：定位 ____56____ 前后一句
    const blankRe = new RegExp(`_{2,}\\s*${no}\\s*_{2,}`);
    const bm = passage.match(blankRe);
    if (!bm) continue;
    const at = bm.index;
    // 取包含该空的一句（向前向后找句号）
    let s = at, e = at + bm[0].length;
    while (s > 0 && !/[.!?]/.test(passage[s - 1])) s--;
    while (e < passage.length && !/[.!?]/.test(passage[e])) e++;
    const sentence = passage.slice(s, Math.min(passage.length, e + 1)).trim();
    if (!sentence || sentence.length < 12) continue;

    // 括号里的提示词：(function)
    const hint = (sentence.match(new RegExp(`_{2,}\\s*${no}\\s*_{2,}\\s*\\(([^)]{1,20})\\)`)) || [])[1] || "";

    // 答案可能给选择：which##that / which/that / which, that
    const accept = raw.split(/##|\/|或|、|,|，/).map((x) => x.trim().toLowerCase()).filter(Boolean);

    out.push({
      id: `cl:${src.year}-${no}`,
      year: src.year,
      paper: src.label,
      no,
      sentence,
      hint,
      answer: accept[0] || raw,
      accept,
      point: explain[no] ? explain[no].point : "",
      explain: explain[no] ? explain[no].text : "",
    });
    got++;
  }
  report.push(`- ${src.label}：答案 ${Object.keys(answers).length} 个 · 解析 ${Object.keys(explain).length} 条 · 成题 **${got}**`);
}

writeFileSync("data/cloze.json", JSON.stringify(out, null, 0));
writeFileSync("data/cloze.js", `window.__CLOZE__=${JSON.stringify(out)};
`, "utf8");

const byYear = {};
for (const x of out) byYear[x.year] = (byYear[x.year] ?? 0) + 1;
const withHint = out.filter((x) => x.hint).length;
const withPoint = out.filter((x) => x.point).length;
const withExplain = out.filter((x) => x.explain).length;

const R = [];
R.push("# 语法填空（真题）抽取报告\n");
R.push(`共 **${out.length}** 空 · 带提示词 ${withHint} · 带考点 ${withPoint} · 带解析 ${withExplain}\n`);
R.push("| 年份 | 空数 |");
R.push("| --- | --- |");
for (const [y, n] of Object.entries(byYear)) R.push(`| ${y} | ${n} |`);
R.push("\n## 抽取情况\n");
R.push(report.join("\n"));
R.push("\n## 样例\n");
R.push("```");
for (const x of out.slice(0, 6)) {
  R.push(`[${x.paper} 第${x.no}空] ${x.sentence}`);
  R.push(`  答案：${x.answer}${x.accept.length > 1 ? "（也可：" + x.accept.slice(1).join(" / ") + "）" : ""}　考点：${x.point || "—"}`);
}
R.push("```");
R.push("\n> 句子只截取含空的那一句，前后文不完整属正常；答案与考点均取自真题页的官方【答案】【解析】。");
writeFileSync("data/report-cloze.md", R.join("\n"), "utf8");

console.log(`语法填空 ${out.length} 空（带提示词 ${withHint} / 带考点 ${withPoint} / 带解析 ${withExplain}）`);
for (const line of report) console.log(line);