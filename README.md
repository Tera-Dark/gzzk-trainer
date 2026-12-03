# 穗考 · 广州中考真题训练台 (`gzzk-trainer`)

面向广州中考生的现代闯关式全科真题训练平台（Web / Android APK）。完整收录 **2017–2026 年广州中考 7 门学科、66 套真题、1,675 道试题与 4,171 张高清原卷/配图**，采用苹果 Cupertino Craft 视觉规范与多邻国式闯关交互重构，专为手机端刷题与考前冲刺打磨。

---

## 核心特性

### 1. 全科闯关路径与间隔复习（无血条限制）
- **7 门中考全科覆盖**：数学、语文、英语、物理、化学、历史、道德与法治（2017–2026 共 66 套卷，1,675 题）。
- **考点单元路径**：自动按高频考点分层组织闯关节点，配今日目标进度环、每日 3 项任务、连对 XP 奖励与等级体系。
- **不设体力/血条上限**：冲刺期可无限量刷题与整卷演练，不以任何形式打断复习节奏。
- **SM-2 间隔重复与错题本**：错题按遗忘曲线自动排期复习，支持按学科/题型筛选回刷。

### 2. 全题型深度适配与 1,675 题自动清洗
- **单选题与真正多选题**：支持单选与多选（复选框）独立交互与自动判分，内置清洗管线自动修复原题库中误标的 37 道单选题、多选题答案键提取、201 道英语完形/语法选择空题干引导与手机端上下同屏对照阅读材料。
- **手写默写与智能判卷**：支持键盘输入、触控手写板（压感笔迹、撤销/清空）与纸笔计时自评；古诗文默写、英语填词与化学方程式提供逐字差异高亮（Diff）比对。
- **数学公式与原卷图**：内置 KaTeX 数学公式渲染、无表头 Markdown 表格修复与原卷扫描页/答案解析图对照。

### 3. 开放性大题高分范例与得分要点总结
- **语文十年真题作文全覆盖（2017–2026）**：全部 10 套广州中考作文题，每题配备 **2–3 篇不同切入视角的高分范例**、可勾选自查的 **4 维中考阅卷得分要点总结**、避坑提醒与实时字数统计。
- **历史 / 道法 / 英语开放大题**：覆盖广州中考历史观点论述四大核心主题、道法开放探究与英语书面表达，每类提供 **3 篇对标范例** 与结构化采分点。
- **多入口随时查阅**：在逐题练习、限时整卷模考自评界面，以及独立的「**写作工坊**」中均可一键展开查阅。

### 4. 移动端体验、护眼番茄钟与国内加速热更新
- **手机端深度适配**：安全区（`viewport-fit=cover`）适配、底部悬浮毛玻璃导航、`≥44px` 触控目标、Light / Dark 双主题自适应。
- **番茄护眼防沉迷（默认开启）**：连续专注学习 **40 分钟** 弹出温柔的喝水休息提醒（默认休息 **15 分钟**），支持在「学情设置」中自由开关、调整时长或跳过。
- **Android APK 与国内加速热更新**：基于 Capacitor + `@capawesome/capacitor-live-update`，内置国内多路加速线路（`jsdmirror` / Fastly / Gcore CDN 读取清单 + `ghfast.top` / `gh-proxy.com` / `ghproxy.net` 多路竞速下载 Release 增量包），并支持在设置中填入自定义腾讯云 COS / 阿里云 OSS / 私有反代地址。

---

## 题库统计（2017–2026）

| 学科 | 收录套数 | 试题总数 | 特色专项支持 |
| :--- | :---: | :---: | :--- |
| 数学 | 10 套 | 250 题 | KaTeX 公式渲染、手写草稿板、原卷扫描对照 |
| 语文 | 10 套 | 191 题 | 古诗文逐字默写 Diff、多选题判分、10 年真题作文 2–3 篇高分范例与采分要点 |
| 英语 | 10 套 | 370 题 | 完形/语法选择手机端同屏对照阅读材料、书面表达 3 篇高分范例 |
| 物理 | 10 套 | 203 题 | 物理公式/实验图示高清展示、多小问综合题分步自评 |
| 化学 | 10 套 | 230 题 | 化学方程式手写/输入核对、表格与流程题完整渲染 |
| 历史 | 8 套 | 201 题 | 四大核心主题开放论述大题（每主题 3 篇「观点+双史实+结论」范例与采分点） |
| 道德与法治 | 8 套 | 230 题 | 材料分析与开放探究四步法得分要点与 3 篇高分范例 |
| **合计** | **66 套** | **1,675 题** | **4,171 张 `.webp` 原卷及配图资源** |

---

## 快速开始

### 环境要求
- Node.js `>= 20`（推荐 Node 22）
- npm / bun

### 本地开发与测试
```bash
# 1. 安装依赖
npm install

# 2. 校验题库与配图是否完整（若缺失会自动从上游补齐）
npm run sync:bank

# 3. 启动本地开发服务器（默认端口 3000）
npm run dev

# 4. 运行类型检查与全部 29 项单元测试（涵盖全部 66 套 1,675 道真题）
npm run lint
npm test

# 5. 构建生产静态包（输出至 dist/）
npm run build
```

---

## 打包 Android APK 与国内热更新发布

完整操作步骤（含首次初始化 Android 工程、国内 Gradle 阿里云镜像加速配置、签名打包 APK、生成热更新增量 zip 并发布至 GitHub Release）详见：

- 📘 **[Android APK 打包与国内 GitHub 热更新发布指南](docs/ANDROID_AND_OTA.md)**

常用命令速查：
```bash
# 打包生产版本并生成热更新 zip + 带国内加速线路的 bundle.json
npm run build
npm run bundle -- 2.0.1 "更新说明"
```

---

## GitHub Pages 自动部署

仓库已内置 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)。推送代码到 `main` 分支后，GitHub Actions 会自动执行：
1. `npm run lint`（TypeScript 严格类型校验）
2. `npm test`（全 7 科 29 项核心逻辑与题库清洗单元测试）
3. `VITE_BASE=/<repo-name>/ npm run build`（自动适配子路径资源加载）
4. 部署到 GitHub Pages（在仓库 `Settings → Pages → Source` 选择 **GitHub Actions** 即可启用）。

---

## 目录结构

```text
.
├── .github/workflows/
│   └── deploy.yml                   # GitHub Pages 自动化测试与部署流
├── docs/
│   └── ANDROID_AND_OTA.md           # Android APK 打包与国内加速热更新指南
├── public/
│   ├── app-update.json              # Android APK 安装包整包更新清单
│   ├── bundle.json                  # Capacitor LiveUpdate 热更新清单
│   ├── data/                        # 66 套真题 JSON + index/questions/tags 索引
│   └── assets/papers/               # 4,171 张高清原卷扫描与题目配图 (.webp)
├── scripts/
│   ├── android-init-mirrors.gradle  # 国内 Gradle 阿里云镜像初始化脚本
│   ├── make-bundle.mjs              # 一键打包热更新 zip 并刷新国内加速清单
│   └── sync-question-bank.mjs       # 题库数据完整性校验与一键补齐脚本
├── src/
│   ├── components/                  # 通用组件（AnswerInput / ExemplarPanel / HandwritingPad / PomodoroOverlay 等）
│   ├── hooks/                       # 状态与番茄钟 Hook（usePomodoro）
│   ├── lib/                         # 纯逻辑与单元测试（题库清洗、判卷、SM-2、范例库、国内热更新引擎等）
│   └── views/                       # 7 大核心视图（闯关路径、真题库、答题场、限时模考、错题本、写作工坊、学情设置）
├── capacitor.config.ts              # Capacitor Android 与 LiveUpdate 配置
├── package.json
└── vite.config.ts
```

---

## 技术栈

- **前端框架**：React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Motion
- **排版与渲染**：Marked (GFM) + KaTeX（数学/理化公式）+ Lucide Icons
- **本地持久化**：IndexedDB（学习记录、错题本、SM-2 复习计划与设置全本地离线保存）
- **移动端封装与热更新**：Capacitor + `@capawesome/capacitor-live-update`
- **自动化测试**：Node 原生 `node:test` + `tsx`（29 项单元测试覆盖全部核心引擎与 1,675 道真题）

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。真题文本与试卷扫描件仅供广州中考生公益学习复习使用。
