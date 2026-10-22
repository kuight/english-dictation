# M0.5 报告：真题语料抽取

## 语料
| 科目 | 年份 | 句数 |
| --- | --- | --- |
| 英语 | 2023 | 138 |
| 英语 | 2024 | 155 |
| 英语 | 2025 | 91 |
| 语文·文言文 | 2023/2024 | 55 |

英语句库合计 **384** 句；文言文句库 **55** 句。

## 覆盖率（关键指标）
词池（core+derived+irregular）**3669** 词，其中 **1086** 词（29.6%）在真题里找到了原句。
一词多义词 322 个，命中 182 个。

> 覆盖率就是「M1 里模式 B（句中释义）能用真题出题」的比例；剩下的词只能退回教材句或自造句，标签会写明。

## 样例（词 → 真题原句）
```
observe
  You put organisms in new relationships and observe what's happening.
  —— 2023 新高考Ⅰ卷
appreciate
  I really appreciate your idea of asking us to practice spoken English after class, but putting the students randomly into pairs may have some problems.
  —— 2023 新高考Ⅰ卷
matter
  Whatever it is, no matter how small it might seem, write it down.
  —— 2023 新高考Ⅰ卷
present
  What is presented in the final chapter of part one?
  —— 2023 新高考Ⅰ卷
figure
  With the right combination of animals and plants, he figured, maybe he could clean up waste the way nature did.
  —— 2023 新高考Ⅰ卷
```

## 文言文样例
```
李广有孙陵，为侍中，善骑射。
  —— 2024·资治通鉴·汉纪
帝以为有广之风，使教射酒泉、张掖以备胡。
  —— 2024·资治通鉴·汉纪
及贰师击匈奴，陵叩头自请曰：“臣所将屯边者，皆荆楚勇士奇材剑客也。
  —— 2024·资治通鉴·汉纪
愿得自当一队，到兰干山南以分单于兵，毋令专乡贰师军。
  —— 2024·资治通鉴·汉纪
臣愿以少击众，步兵五千人涉单于庭。
  —— 2024·资治通鉴·汉纪
陵至浚稽山，与单于相值，骑可三万围陵军。
  —— 2024·资治通鉴·汉纪
```

## 未覆盖说明
- 2025 年两科尚未抓到可直接解析全文的页面（PDF/图片版居多），管线已支持，补 URL 即可增量。
- 听力原文未纳入（听力不考拼写，且原文多为短对话，对词义例句价值低）。
- 题干里的中文说明、选项行、挖空句已全部过滤。