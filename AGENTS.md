# 广州真题训练台 · Agent 说明

广州中考七科历年真题的离线刷题应用（Web + PWA + Android APK）。
题库由 pipeline 从 `广州/` 的 docx 生成，前端是纯静态站，所有人数据存本地。

## 运行

```bash
cd app && npm install && npm run dev        # 开发服务器 5180
cd app && npm run build && cd .. && node serve.mjs 8080   # 本地成品
python pipeline/audit.py                    # 全量自检（只读，报告写 pipeline/audit-report.txt）
```

Android 构建（**必须走 ASCII 路径**，仓库路径含中文会被 AGP 拒绝）：

```bash
cd app && npx cap sync android
cd C:/gzzk-build/app/android   # 目录联接，指向本仓库
./gradlew.bat --init-script init-mirrors.gradle assembleDebug
```

产物：`C:/gzzk-build/app/android/app/build/outputs/apk/debug/app-debug.apk`

## 技术栈

React 18 + TypeScript + Vite + KaTeX + marked；Capacitor 6 + Live Update 做原生壳与热更新。

## 目录

```
广州/                原始真题 docx（不改，git 忽略）
pipeline/            extract.py / finalize.py / publish.py / make-bundle.mjs / 图标脚本
app/src/             前端源码（唯一的代码入口）
app/src/lib/writing.ts   写作素材内容（语文/英语作文、道法/历史小论文）
app/src/screens/Writing.tsx  写作素材总览与详情页（路由 /writing）
app/public/          生成物：data/ 题库 JSON、assets/ 图片、sw.js、两个清单
app/android/         Capacitor 原生工程
content/             publish.py 打出的内容包（git 忽略）
release/             本地 APK / 热更新包（git 忽略）
```

## 约定与红线

- **别手改 `app/public/data`**：题库只能由 pipeline 生成，否则下次重建就丢。
- `finalize.py` 会在写盘前做十件事，改抽取逻辑时要一起维持：①题干/材料里被填好的答案（`<u>百草丰茂</u>`、`流lián`）擦成下划线空位；②“正确的两项”这类多选题清掉 `answerKey` 并打 `multi`，前端改为看答案自评；③考点只保留 `RULES` 里定过的口径（`CANON`），解析里的口语化垃圾标签不进 `tags.json`；④题量明显少于同科最近三年中位数的卷子标 `incomplete`，前端只给练习、不给模考；⑤丢掉抽取残渣（行首是考场须知/答题卡说明、题干是解析原文、没有题干也没材料、选项不足两个），并在选项尾部清掉表格竖线和 `A. A B. B …` 答案对照行；⑥把粘进选项的整块「答案：/解析：」切出来还给解析，把被吞掉的其它选项（`\nE. …`、`\n4.  …`）拆成独立选项，同题后续小问还原到题干，选项里的表格/段落标签和空表格行清掉；⑦按整卷答案表（`26-30 BBCCA` 这类区间表、连续三题以上的 `41. C` 逐题块）校正选择题答案键，并从解析的【解答】里拆出参考答案（解析只留【分析】+【点评】）。⑧原卷把选项排成表格（`选项 | 性质 | 用途`）时从表格行还原选项并把表格从题干移走，包括 `| A溶解 |` 这种一行挤四个的写法；⑨选项尾部吞进去的下一节/考场须知/「据此完成下面小题」切掉，答案字段里混进的 markdown 标题与 `<table>` 残片也切掉，带真选项、答案就是一个字母（或整段答案块）的填空/解答题改回选择题；⑩图片 alt 里的学科网水印文字清掉。被跳过的残卷连 JSON 文件一起删掉，避免留下索引查不到的孤儿题。多选题判定只用「正确的两项/三项、不定项」这类真题干措辞，不能再匹配「多选或涂改不清」这种考场说明。
- 三个版本号各管一件事：`APP_VERSION`（`content.ts`）是当前代码版本，每次发版都改；`bundle.json` 是热更新包版本，平时与 `APP_VERSION` 一致；`app/public/app-update.json` 是**最新 APK** 的版本，只在真的重新出了安装包时才改——热更新时把它改高会让用户去下不存在的 APK。顺序永远是：改代码 → 打 APK / 热更新包 → 传 release → 再 bump 这两个清单；先 bump 清单会让已装用户去下不存在的文件。
- 前端改动只进 `app/src/`；`dist/`、`app/android/app/src/main/assets/public/` 都是生成物。
- 不要删 `app/android/init-mirrors.gradle`：国内访问 Maven Central 会 403，靠它走阿里云镜像。
- 不要在仓库路径里直接跑 gradle，用 `C:/gzzk-build` 联接。
- 更新是给国内网络用的，别只留 GitHub。清单（`liveUpdate.ts` 的 `STATIC_FEEDS`、`content.ts` 的 `RELEASE_BASES`）并发读多条线路：GitHub Pages → jsDelivr 两个节点 → raw.githubusercontent → raw 套 GitHub 加速前缀；每条约 6 秒超时，取版本号最新的那份。热更新包本体在 `github.com/releases` → `objects.githubusercontent.com`，国内基本拿不到，所以 `downloadCandidates()` 会把清单里的 `urls`（`make-bundle.mjs` 写入直链 + `ghfast.top` + `gh-proxy.com`）逐条重试，成功的那条记进 `localStorage['gzzk.bundle.mirror']`，下次优先用。设置页的「更新源地址」(`settings.updateBase`) 填了就走国内对象存储，优先级最高——真要稳定，就把 `bundle.json` 和 zip 传一份到腾讯云 COS / 阿里云 OSS，再把这个地址填上，不用改代码。`make-bundle.mjs` 会把清单同时写到根目录和 `app/public/bundle.json`，Pages 那份才让 App 读得到。别只依赖 jsDelivr：它把 `@main` 解析到的 commit 缓存十几个小时，发完版仍会读到旧清单。
- 作答页的键盘/吸顶行为靠 `body` 上的 `typing`、`stemDock`、`stemClip` 三个类，由 `AnswerInput` 挂载和清理；改样式前先读懂 `styles.css` 的「竖屏作答」一节。
- 写作素材是手写内容，只改 `app/src/lib/writing.ts`（不要放进 `app/public/data`，会被 pipeline 覆盖）；每份材料是一个 `WritingDoc`，章节即页面上的卡片，`id` 要唯一且稳定。

## 更新机制（三层）

| 层 | 清单 | 用户看到什么 |
|---|---|---|
| 题库 | `data/version.json` | 顶部「有新内容 → 立即更新」，不重装 |
| App 版本 | `app-update.json` | 顶部「App 有新版本 → 去更新」，跳发布页 |
| 热更新 | 根 `bundle.json` | 后台下包，顶部「立即重启」生效，不重装 |

## 当前状态（2026-11-23 实测）

- 题库 66 卷 1675 题在线可练：`index.json` 与 `questions.json` 口径一致，`data/version.json` 为 `20261123-1`。`english-2017` 源文件只有 4 题 2 条答案，已整卷连同 JSON 删除。
- 前端功能均已上线：逐题练习、整卷模考、错题本、收藏、间隔复习、学习路径、考点诊断、写作素材、原卷图；更新分题库 / APK / 热更新三层。
- 版本：代码 `APP_VERSION` 1.0.2，v1.0.2 只本地编译未传 release；`bundle.json` 与 `app-update.json` 仍是 1.0.1，即用户实际能装到的那版。**已装的 v1.0.1 没有多线路更新逻辑，这部分改动只能靠重装 APK 送达。**
- 数据自检：`pipeline/audit.py` → 0 error / 22 warning / 1973 info（只剩 18 道无答案键 + 4 道疑题型）。题型分布 choice 1159 / blank 189 / long 327，多选自评 4。APK 仍是 debug 签名；安装、更新、重启全链路未在真机验证。

### 已知数据问题（按修复路径分组）

- **只剩下这几类**（前三类都需要回 `extract.py` 改抽取，`finalize.py` 已到极限）：
  - 18 道选择题没有 `answerKey`（前端降级为自评）：`chemistry-2017-q22/q25`、`english-2019-q36/q37`、`physics-2018-q01…q11` 等。
  - 4 道「选项题但答案是多小问长文本」（`audit.py` Q24）：`chemistry-2022-q19`、`chemistry-2025-q18`、`chinese-2017-q11`、`physics-2019-q17`。这些题有真选项但题干本身是多小问，抽取时两个小题粘成了一题。
  - 2 道题的选项尾部还有一条同题下一段的文字：`english-2024-q40` 的 E、`politics-2024-q17` 的 D（不影响判分，答案键分别 A / D）。
- **源头就没有**：81 道题源文件确实无答案、99 道无解析；前端分别按自评、「暂无解析」处理，不要伪造。
- 下一步：`extract.py` 的多小问拆分（现只有 4 题）→ 发 v1.0.2 release + 热更新 → 正式签名 → 真机回归。
