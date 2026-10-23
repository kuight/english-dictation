# M0 报告：3500 词清洗结果

源：`GaoKao_3500.json`（qwerty-learner，MIT）· 原始 3893 条 → 清洗后 **3866** 条

## 分级
| 类 | 数量 | 说明 |
| --- | --- | --- |
| core | 3344 | 基础词，先背 |
| derived | 251 | 疑似派生词（词干在表内），可整类关掉 |
| phrase | 70 | 短语，拼写不计入核心计数 |
| irregular | 74 | 不规则动词/比较级，已拆出原形 |
| proper | 127 | 专有名词，默认不进练习池 |

合计 3866 条 · 分 20 带（每带 200）

## 音标
缺英音 306 · 缺美音 15 · 两者全缺 15

全缺清单（前 40）：

```
a.m.
acute
doesn't
taxpayer
tiresome
spaghetti
commercial
telephone-booth
trooping
family name
from mouth to mouth
roller skating
the butterfly
AD
VCD
```

## 一词多义（已拆成 senses）
≥2 词性的条目 **345** 条 —— 这是「句中释义」模式的弹药库。

样例：

```
as             conj. 像……一样；如同；因为 ｜ prep. 作为，当做
in             prep. 在…里(内)；在…；以… ｜ ad. 在家，在内，向内
no             ad. 不,不是 ｜ a. 没有,无,不
on             prep. 在…上（时），关于 ｜ ad. （穿，放…）上；接通；进行下 去；（电灯）开
so             ad. 如此，这么；非常；同样 ｜ conj. 因此，所以
up             ad. 向上；在上方；起来；在…以上 ｜ a. 上面的，向上的，上行的 ｜ n. 上升；上坡；上行；繁荣 ｜ v. 举起；拿起；提高 ｜ prep. 向(高处)；向(在)……上(面)游
act            n. 法令，条例 ｜ v. （戏）表演，扮演（角色），演出（戏）；行动，做事
aim            n. 目的；目标 ｜ v. 计划，打算；瞄准；针对
all            ad. 全部地 ｜ a. 全（部）;所有的;总;整 ｜ pron. 全部;全体人员
arm            n. 臂,支架 ｜ v. 以…装备,武装起来 ｜ n. （美）武器,武力
ban            n. 禁令 ｜ v. 禁止；取缔
bar            n. 条（长方）块，棒，横木 ｜ n. （酒店的）买酒柜台；酒吧；（卖东西的）柜台
```

## 不规则动词（已拆）
共 83 条，样例：

```
arise        arose / arisen   (verb)
awake        awoke / awoken   (verb)
bad          worse / worst   (cmp)
beat         beat / beaten   (verb)
begin        began / begun   (verb)
bend         bent / bent   (verb)
bite         bit / bitten   (verb)
blow         blew / blown   (verb)
break        broke / broken   (verb)
bring        brought / brought   (verb)
build        built / built   (verb)
buy          bought / bought   (verb)
catch        caught / caught   (verb)
choose       chose / chosen   (verb)
come         came / come   (verb)
```

## 合并与冲突
- `=` 合并 18 条：ballpoint = ballpoint pen、bike = bicycle、dad = daddy、disk =disc、does doesn't = does not、drier =dryer、exam = examination、fridge =refrigerator …
- 大小写/重复去重 -48 条（近似）
- 释义冲突（同名不同义）26 条：ad、blow、break、broadcast、drink

## 分带预览
```
band-01 (200) a I am an as at be by …
band-02 (200) the tie tin tip ton too top toy …
band-03 (200) full gain gale game gate gift girl glad …
band-04 (200) risk road rock role roll roof room root …
band-05 (200) amaze among ample amuse anger angle angry ankle …
band-06 (200) grain grand grape graph grasp grass great green …
```

> 带内顺序在 `tools/build-bank.mjs` 里按**真题语料词频降序**重排（功能词沉底），见 `data/report-bank.md`。