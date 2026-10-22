# 词库主表报告（M0 + M0.5 合表）

总条 **3866** · core **3344** · 分带 **20**（每带 200 词）

## 分带已按真题词频重排（功能词沉底）
功能词共 **144** 个（其中 core 里 135 个，the / of / to / i …）已标 `function: true` 并排到最后，默认不进学习池 —— 它们频次最高但早就认识，占着第一带纯属浪费时间。
**学习池 = core 3344 − 功能词 135 = 3209 词**，和「核心 3000」量级对得上。

core 里 **981** 个词（29.3%）有真题原句，其余 2360 个真题里没出现过。

### 真题最高频 40 词（建议重点核对释义是否覆盖考法）

```
more(27)  time(22)  out(21)  hi(20)  up(19)  some(19)  student(19)  way(16)  school(16)  ha(15)  study(15)  bus(14)  new(14)  year(14)  try(13)  read(13)  group(13)  people(13)  all(12)  car(12)  back(12)  like(12)  water(12)  day(11)  call(11)  word(11)  other(11)  each(10)  digital(10)  paragraph(10)  put(9)  most(9)  part(9)  text(9)  learn(9)  start(9)  write(9)  author(9)  ask(8)  use(8)
```

### 前两带长这样（band-01 / band-02 前 20）

```
band-01: more time out hi up some student way school ha study bus new year try read group people all car
band-02: next path pick role safe self soup tend tour trap tree true type wait want warm wife adult clean cover
```

## 字段说明（M1 直接用）
```jsonc
{
  "id": "en:abandon",          // 内容派生，重建词表不丢进度
  "w": "abandon",
  "uk": "ə'bændən", "us": "əˈbændən",
  "senses": [{ "pos": "v.", "gloss": "抛弃，舍弃，放弃" }],   // 一词多义就在这
  "class": "core", "band": 3, "freq": 7,                    // freq = 真题语料出现次数
  "exam": [{ "text": "...", "src": "2023 新高考Ⅰ卷" }],      // 真题原句，可能为 null
  "variants": [], "irregular": null, "proper": false
}
```

## 已知缺口
- 2025 语文、2021/2022 两科未抓到可解析全文（PDF/图片），补 URL 即可增量；管线已参数化。
- 无真题句的 2600+ 词，M1 会用「教材句 / 自造句」，并在界面上标 `例句来源`，不冒充真题。
- `freq` 是词形归并后的粗计数，用于排序足矣，不作为考频结论。