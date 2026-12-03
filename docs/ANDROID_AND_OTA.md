# Android APK 打包与国内 GitHub 热更新发布指南

本指南说明如何将 **穗考 · 广州中考真题训练台** 打包为可分发的 Android APK，并通过国内加速线路持续推送免重装热更新（OTA）。

---

## 一、环境准备

- Node.js `>= 20`
- JDK 17（或 JDK 21，推荐使用 Android Studio 自带 JBR）
- Android SDK（API Level 34 / 35）

---

## 二、首次初始化 Android 工程并打包 APK

项目根目录已预置 [`capacitor.config.ts`](../capacitor.config.ts)（包名 `com.teradark.gzzk`，应用名 `穗考`）与国内 Gradle 阿里云镜像脚本 [`scripts/android-init-mirrors.gradle`](../scripts/android-init-mirrors.gradle)。

```bash
# 1. 安装 Capacitor CLI 与 Android 平台包（仅本地打包机需要）
npm install -D @capacitor/cli @capacitor/android

# 2. 构建前端生产静态文件（注意 APK 必须使用默认根路径 '/'）
npm run build

# 3. 首次生成 android/ 原生工程（已存在则跳过）
npx cap add android

# 4. 将 dist/ 同步到 android/ 工程
npx cap sync android
```

### 构建 Debug APK（测试安装）
```bash
cd android
./gradlew --init-script ../scripts/android-init-mirrors.gradle assembleDebug
# 输出路径：android/app/build/outputs/apk/debug/app-debug.apk
```

### 构建签名 Release APK（公开发布）
1. 首次生成签名密钥（请妥善保管 `.keystore`，`.gitignore` 已自动排除，切勿提交到 Git）：
   ```bash
   keytool -genkey -v -keystore suikao-release.keystore -alias suikao \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
2. 在 Android Studio 打开 `android/` 目录，选择 **Build → Generate Signed Bundle / APK → APK**；或在 `android/app/build.gradle` 配置 `signingConfigs.release` 后执行：
   ```bash
   cd android
   ./gradlew --init-script ../scripts/android-init-mirrors.gradle assembleRelease
   ```
3. 将生成的 `suikao-v2.0.0.apk` 上传至 GitHub Releases，并更新 `public/app-update.json` 中的版本号与下载链接。

---

## 三、国内加速热更新（OTA）发布流程

当你修改前端代码、题库解析、高分范例或修复 UI 问题时，**无需重新打包和让用户重装 APK**，直接发布热更新包即可。

### 工作原理
1. 客户端（`src/lib/updater.ts`）首先通过国内友好的多路 CDN 并发读取 `bundle.json`：
   - `https://cdn.jsdmirror.com/gh/Tera-Dark/gzzk-trainer@main/public/bundle.json`
   - `https://fastly.jsdelivr.net/gh/Tera-Dark/gzzk-trainer@main/public/bundle.json`
   - `https://gcore.jsdelivr.net/gh/Tera-Dark/gzzk-trainer@main/public/bundle.json`
   - `https://tera-dark.github.io/gzzk-trainer/bundle.json`
   - 以及用户自定义的国内镜像/OSS 地址（最高优先级）
2. 检测到新版本后，按实测速度优先下载国内加速代理池（`ghfast.top` / `gh-proxy.com` / `ghproxy.net`）中的 `gzzk-bundle-<version>.zip`，并记忆最快线路供下次复用。
3. 通过 `@capawesome/capacitor-live-update` 原子校验并切换至新版本，重启后自动生效；若加载异常自动回滚内置版本。

### 3 步发版命令

```bash
# 第 1 步：更新 src/lib/updater.ts 中的 APP_VERSION（以及 package.json 的 version）
# 例如修改为 '2.0.1'

# 第 2 步：构建生产包并打包热更新 zip，同时自动生成带国内加速线路的 public/bundle.json
npm run build
npm run bundle -- 2.0.1 "新增 2026 真题解析与历史范例优化"

# 第 3 步：上传 zip 到 GitHub Release 并推送最新清单
gh release create v2.0.1 release/gzzk-bundle-2.0.1.zip \
  --title "v2.0.1" \
  --notes "新增 2026 真题解析与历史范例优化"

git add public/bundle.json bundle.json src/lib/updater.ts package.json
git commit -m "release: v2.0.1"
git push origin main
```

> **进阶（自建国内极速镜像）**：如需给大规模学生分发，可将 `public/bundle.json` 与 `gzzk-bundle-*.zip` 同步至腾讯云 COS / 阿里云 OSS / Cloudflare R2，让学生在 App 内「**学情设置 → 更新源设置**」中填入自定义源地址前缀即可直连加速。
