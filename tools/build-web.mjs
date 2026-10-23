// 把 data/bank.json 压成浏览器可直接 <script src> 的 data/bank.js
// 目的：file:// 双击也能跑（fetch 会被 CORS 拦），不依赖本地服务器
import { readFileSync, writeFileSync } from "node:fs";

const bank = JSON.parse(readFileSync("data/bank.json", "utf8"));

// 书面表达高频词（默写池）：人工整理，只收"作文里真会用到"的词
const WRITE = new Set(`improve develop development communicate communication environment protect protection pollution culture tradition traditional experience opportunity challenge encourage encouragement confidence confident responsible responsibility volunteer participate contribute contribution benefit convenient convenience efficiency efficient quality attitude approach purpose achieve achievement success successful prepare preparation suggest suggestion advise advice opinion discuss discussion decision choose choice effort progress realize consider considerate respect honest honesty patient patience polite generous curious creative ability talent skill reduce recycle reuse energy resource plastic rubbish transport traffic healthy health exercise habit balance pressure stress relax mood spirit independent independence teamwork cooperate cooperation competition award honor celebrate festival custom ancient modern technology digital online information message receive reply appreciate grateful apologize forgive trust support share provide offer avoid prevent solve solution method example reason result effect influence happen appear remain increase decrease`.split(/\s+/).filter(Boolean));

const slim = bank.map((w) => ({
  i: w.id,
  w: w.w,
  p: w.uk || w.us || "",
  s: w.senses.map((x) => [x.pos, x.gloss]),
  c: w.class,
  b: w.band,
  f: w.freq,
  n: w.function ? 1 : 0,
  wr: WRITE.has(w.w.toLowerCase()) ? 1 : 0,
  e: w.exam ? w.exam.slice(0, 2).map((x) => [x.text, x.src]) : null,
}));

const study = slim.filter((w) => !w.n && w.c !== "proper");
const meta = {
  total: slim.length,
  study: study.length,
  bands: Math.max(...slim.map((w) => w.b)),
  withExam: study.filter((w) => w.e).length,
  built: new Date().toISOString().slice(0, 10),
};

writeFileSync("data/bank.js", `window.__BANK__=${JSON.stringify(slim)};\nwindow.__META__=${JSON.stringify(meta)};\n`, "utf8");

const kb = (readFileSync("data/bank.js").length / 1024).toFixed(0);
console.log(`bank.js: ${slim.length} 词 · 学习池 ${meta.study} · ${kb} KB · 真题句 ${meta.withExam}`);