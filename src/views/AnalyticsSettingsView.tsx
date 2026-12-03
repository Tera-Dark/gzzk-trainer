import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coffee,
  Download,
  Monitor,
  Moon,
  RefreshCw,
  Signal,
  Smartphone,
  Sun,
  Upload,
} from 'lucide-react';
import { SUBJECTS, subjectInfo } from '../lib/curriculum';
import * as db from '../lib/db';
import type { PaperMeta, Subject, UserState } from '../lib/types';
import {
  APP_VERSION,
  getPlatformLabel,
  probeChinaMirrors,
  type HotUpdateStatus,
  type MirrorProbeResult,
} from '../lib/updater';

interface AnalyticsSettingsViewProps {
  store: UserState;
  papers: PaperMeta[];
  pomodoroText: string;
  onPreviewPomodoro: () => void;
  hotUpdateStatus: HotUpdateStatus;
  onCheckHotUpdate: () => void;
  onApplyHotUpdate: () => void;
  onDrillTag: (subject: Subject, tag: string) => void;
}

export function AnalyticsSettingsView({
  store,
  papers,
  pomodoroText,
  onPreviewPomodoro,
  hotUpdateStatus,
  onCheckHotUpdate,
  onApplyHotUpdate,
  onDrillTag,
}: AnalyticsSettingsViewProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [mirrorInput, setMirrorInput] = useState(store.settings.customUpdateMirror);
  const [probingMirrors, setProbingMirrors] = useState(false);
  const [mirrorResults, setMirrorResults] = useState<MirrorProbeResult[] | null>(null);
  const [showApkGuide, setShowApkGuide] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleProbeMirrors = async () => {
    setProbingMirrors(true);
    try {
      const res = await probeChinaMirrors(mirrorInput);
      setMirrorResults(res);
    } finally {
      setProbingMirrors(false);
    }
  };

  const totalAttempts = store.attempts.filter((a) => a.g !== 'skip').length;
  const totalRight = store.attempts.filter((a) => a.g === 'right').length;
  const overallAcc = totalAttempts > 0 ? Math.round((totalRight / totalAttempts) * 100) : 0;
  const totalStudyMin = Math.round(
    store.attempts.reduce((sum, a) => sum + (a.ms ?? 0), 0) / 60_000
  );
  const streak = db.getStreakDays();
  const weakTags = useMemo(() => db.getWeakTags(6), [store.attempts]);
  const recentExams = useMemo(() => store.exams.slice(-10), [store.exams]);

  const handleExport = () => {
    const json = db.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suikao-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNotice('已导出学习进度备份文件。');
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ok = db.importBackupJson(String(reader.result ?? ''));
      setStatusNotice(ok ? '已恢复备份的学习记录。' : '无法解析所选文件，请确认是穗考导出的 JSON 备份。');
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-8">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)]">
          学情诊断与偏好设置
        </h1>
        <p className="text-sm text-[var(--label-secondary)]">
          掌握七科真题覆盖率、薄弱考点分布与本地数据管理。所有学习记录仅保存在当前浏览器。
        </p>
      </header>

      {/* 核心概览数据条（单层卡、零嵌套） */}
      <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--separator-hairline)]">
        <div className="p-5">
          <div className="text-xs text-[var(--label-secondary)]">累计作答真题</div>
          <div className="text-2xl font-semibold text-[var(--label-primary)] mt-1 apple-numeric">
            {totalAttempts} <span className="text-xs font-normal text-[var(--label-tertiary)]">题</span>
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[var(--label-secondary)]">综合正确率</div>
          <div className="text-2xl font-semibold text-[var(--semantic-green)] mt-1 apple-numeric">
            {totalAttempts > 0 ? `${overallAcc}%` : '—'}
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[var(--label-secondary)]">连续打卡</div>
          <div className="text-2xl font-semibold text-[var(--semantic-amber)] mt-1 apple-numeric">
            {streak} <span className="text-xs font-normal text-[var(--label-tertiary)]">天</span>
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs text-[var(--label-secondary)]">有效投入时长</div>
          <div className="text-2xl font-semibold text-[var(--accent)] mt-1 apple-numeric">
            {totalStudyMin} <span className="text-xs font-normal text-[var(--label-tertiary)]">分钟</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 七科真题覆盖率与正确率 */}
        <section className="lg:col-span-7 rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--separator-hairline)] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--label-primary)]">广州中考七科进度</h2>
            <span className="text-xs text-[var(--label-tertiary)]">满分合计 730 分</span>
          </div>
          <div>
            {SUBJECTS.map((sub, idx) => {
              const st = db.getSubjectStats(sub.key);
              const totalCount = papers
                .filter((p) => p.subject === sub.key)
                .reduce((sum, p) => sum + p.count, 0);
              const coverPct = totalCount > 0 ? Math.min(100, Math.round((st.covered / totalCount) * 100)) : 0;

              return (
                <div key={sub.key}>
                  {idx > 0 && <div className="ml-5 h-px bg-[var(--separator-hairline)]" />}
                  <div className="px-5 py-3.5 flex items-center gap-4">
                    <div className="w-24 shrink-0">
                      <div className="text-sm font-medium text-[var(--label-primary)]">{sub.name}</div>
                      <div className="text-[11px] text-[var(--label-tertiary)] apple-numeric">
                        满分 {sub.fullScore} 分
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="h-2 rounded-full bg-[var(--surface-grouped)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${coverPct}%`, backgroundColor: sub.color }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[var(--label-secondary)] apple-numeric">
                        <span>已覆盖 {st.covered} / {totalCount} 题（{coverPct}%）</span>
                        <span>正确率 {st.total > 0 ? `${Math.round(st.accuracy * 100)}%` : '—'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 最需攻克的薄弱考点 + 模考记录 */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--separator-hairline)]">
              <h2 className="text-sm font-semibold text-[var(--label-primary)]">薄弱考点诊断</h2>
            </div>
            {weakTags.length === 0 ? (
              <div className="px-5 py-8 text-xs text-[var(--label-secondary)] leading-relaxed">
                在任意考点练习 2 道题以上后，这里会自动按错误率排序，帮助你精准定位失分重灾区。
              </div>
            ) : (
              <div>
                {weakTags.map((wt, idx) => {
                  const sub = subjectInfo(wt.subject);
                  return (
                    <div key={`${wt.subject}|${wt.tag}`}>
                      {idx > 0 && <div className="ml-5 h-px bg-[var(--separator-hairline)]" />}
                      <div className="px-5 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--label-primary)] truncate">
                            {wt.tag}
                          </div>
                          <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                            {sub.name} · 错误率 {Math.round(wt.wrongRate * 100)}% · 已练 {wt.attempts} 次
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDrillTag(wt.subject, wt.tag)}
                          className="px-3 py-1.5 rounded-[8px] text-xs font-semibold text-[var(--accent)] bg-[var(--accent-tint)] whitespace-nowrap shrink-0 apple-focus"
                        >
                          专项补强
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--separator-hairline)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--label-primary)]">近期模考估分</h2>
              <span className="text-xs text-[var(--label-tertiary)] apple-numeric">{store.exams.length} 次</span>
            </div>
            {recentExams.length === 0 ? (
              <div className="px-5 py-8 text-xs text-[var(--label-secondary)] leading-relaxed">
                还没有模考记录。前往「历年真题」任选一套完整试卷即可开启限时模考。
              </div>
            ) : (
              <div>
                {[...recentExams].reverse().slice(0, 5).map((ex, i) => {
                  const sub = subjectInfo(ex.s);
                  const year = ex.pid.split('-')[1] ?? '';
                  return (
                    <div key={`${ex.pid}-${ex.ts}`}>
                      {i > 0 && <div className="ml-5 h-px bg-[var(--separator-hairline)]" />}
                      <div className="px-5 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--label-primary)]">
                            {year} 年广州{sub.name}
                          </div>
                          <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                            {new Date(ex.ts).toLocaleDateString('zh-CN')} · 对 {ex.rightCount} · 半 {ex.halfCount} · 错 {ex.wrongCount}
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-[var(--accent)] apple-numeric shrink-0">
                          {ex.score} / {ex.total}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Apple Grouped Inset List 偏好设置 */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-semibold text-[var(--label-secondary)]">
          学习与外观偏好
        </h2>

        <div className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
          {/* 外观主题 */}
          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">界面外观</div>
              <div className="text-xs text-[var(--label-secondary)]">支持浅色、深色与跟随系统自动切换</div>
            </div>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[10px] bg-[var(--surface-grouped)]" role="radiogroup" aria-label="选择界面外观">
              {(
                [
                  { id: 'light', label: '浅色', Icon: Sun },
                  { id: 'dark', label: '深色', Icon: Moon },
                  { id: 'system', label: '系统', Icon: Monitor },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={store.settings.theme === id}
                  onClick={() => db.updateSettings({ theme: id })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 apple-focus ${
                    store.settings.theme === id
                      ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                      : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          {/* 中考日期 */}
          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <label htmlFor="exam-date-input" className="text-sm font-medium text-[var(--label-primary)] block">
                广州中考目标日期
              </label>
              <div className="text-xs text-[var(--label-secondary)]">用于首页倒计时显示</div>
            </div>
            <input
              id="exam-date-input"
              type="date"
              value={store.settings.examDate}
              onChange={(e) => e.target.value && db.updateSettings({ examDate: e.target.value })}
              className="px-3 py-1.5 rounded-[8px] text-xs font-medium bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] text-[var(--label-primary)] apple-numeric apple-focus"
            />
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          {/* 每日目标题数 */}
          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">每日训练目标</div>
              <div className="text-xs text-[var(--label-secondary)]">驱动今日 XP 目标环与每日任务</div>
            </div>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[10px] bg-[var(--surface-grouped)]">
              {[8, 12, 20, 30].map((goal) => (
                <button
                  key={goal}
                  type="button"
                  onClick={() => db.updateSettings({ dailyGoal: goal })}
                  className={`px-3 py-1 rounded-[8px] text-xs font-medium apple-numeric transition-colors apple-focus ${
                    store.settings.dailyGoal === goal
                      ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                      : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                  }`}
                >
                  {goal} 题
                </button>
              ))}
            </div>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          {/* 选择题点选即判开关 */}
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">选择题点选即判</div>
              <div className="text-xs text-[var(--label-secondary)]">关闭时需先选选项再点「检查答案」，减少手机误触</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={store.settings.quickChoiceSubmit}
              aria-label="切换选择题点选即判"
              onClick={() => db.updateSettings({ quickChoiceSubmit: !store.settings.quickChoiceSubmit })}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 apple-focus ${
                store.settings.quickChoiceSubmit ? 'bg-[var(--semantic-green)]' : 'bg-[var(--separator-strong)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  store.settings.quickChoiceSubmit ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* 番茄时钟与护眼提醒（不限制练题量，仅在连续学习达标时温和提醒） */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-semibold text-[var(--label-secondary)]">
          番茄时钟与护眼提醒
        </h2>
        <div className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">
                连续学习休息提醒（不限每日题量）
              </div>
              <div className="text-xs text-[var(--label-secondary)]">
                默认开启 · 连续学习满 {store.settings.pomodoroFocusMin} 分钟提醒放下手机喝水休息 {store.settings.pomodoroBreakMin} 分钟
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={store.settings.pomodoroEnabled}
              aria-label="切换番茄时钟休息提醒"
              onClick={() => db.updateSettings({ pomodoroEnabled: !store.settings.pomodoroEnabled })}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 apple-focus ${
                store.settings.pomodoroEnabled ? 'bg-[var(--semantic-green)]' : 'bg-[var(--separator-strong)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  store.settings.pomodoroEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">连续专注提醒间隔</div>
              <div className="text-xs text-[var(--label-secondary)]">仅计入活跃操作时间，离开页面自动暂停</div>
            </div>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[10px] bg-[var(--surface-grouped)]">
              {[25, 40, 50, 60].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => db.updateSettings({ pomodoroFocusMin: min })}
                  className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-medium apple-numeric transition-colors apple-focus ${
                    store.settings.pomodoroFocusMin === min
                      ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                      : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                  }`}
                >
                  {min} 分钟
                </button>
              ))}
            </div>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">建议休息时长</div>
              <div className="text-xs text-[var(--label-secondary)]">休息期间随时可提前返回继续冲刺</div>
            </div>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[10px] bg-[var(--surface-grouped)]">
              {[5, 10, 15, 20].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => db.updateSettings({ pomodoroBreakMin: min })}
                  className={`min-h-[34px] px-3 py-1 rounded-[8px] text-xs font-medium apple-numeric transition-colors apple-focus ${
                    store.settings.pomodoroBreakMin === min
                      ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                      : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                  }`}
                >
                  {min} 分钟
                </button>
              ))}
            </div>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">当前本轮专注状态</div>
              <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                {store.settings.pomodoroEnabled ? `已连续学习 ${pomodoroText}` : '番茄提醒已暂停，可随时在上方开启'}
              </div>
            </div>
            <button
              type="button"
              onClick={onPreviewPomodoro}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold text-[var(--accent)] bg-[var(--accent-tint)] hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
            >
              <Coffee className="w-3.5 h-3.5" />
              试看休息提醒
            </button>
          </div>
        </div>
      </section>

      {/* 应用热更新与国内 GitHub 镜像 */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-semibold text-[var(--label-secondary)]">
          应用热更新与国内镜像（APK / OTA）
        </h2>
        <div className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)] apple-numeric">
                当前版本 v{APP_VERSION}
              </div>
              <div className="text-xs text-[var(--label-secondary)]">{getPlatformLabel()}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={hotUpdateStatus.kind === 'checking' || hotUpdateStatus.kind === 'downloading'}
                onClick={onCheckHotUpdate}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-50 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${
                    hotUpdateStatus.kind === 'checking' || hotUpdateStatus.kind === 'downloading'
                      ? 'animate-spin'
                      : ''
                  }`}
                />
                {hotUpdateStatus.kind === 'checking' ? '检测节点中…' : '检查热更新'}
              </button>
              {hotUpdateStatus.kind === 'ready' && (
                <button
                  type="button"
                  onClick={onApplyHotUpdate}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[10px] text-xs font-semibold text-white bg-[var(--semantic-green)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
                >
                  立即重启生效
                </button>
              )}
            </div>
          </div>

          {hotUpdateStatus.kind !== 'idle' && (
            <div className="px-5 pb-3.5 text-xs leading-relaxed apple-numeric">
              {hotUpdateStatus.kind === 'checking' && (
                <span className="text-[var(--label-secondary)]">
                  正在并发竞速探测 jsdmirror、Fastly、ghfast、gh-proxy 等国内更新源…
                </span>
              )}
              {hotUpdateStatus.kind === 'downloading' && (
                <span className="text-[var(--accent)] font-medium">
                  正在通过 {hotUpdateStatus.channel} 下载 v{hotUpdateStatus.version} 热更新包（{hotUpdateStatus.progress}%）
                </span>
              )}
              {hotUpdateStatus.kind === 'latest' && (
                <span className="text-[var(--semantic-green)] font-medium">
                  已是最新版本 v{hotUpdateStatus.version}，无需更新。
                </span>
              )}
              {hotUpdateStatus.kind === 'ready' && (
                <span className="text-[var(--semantic-green)] font-medium">
                  发现并就绪新版本 v{hotUpdateStatus.version}
                  {hotUpdateStatus.notes ? `：${hotUpdateStatus.notes}` : ''}
                </span>
              )}
              {hotUpdateStatus.kind === 'error' && (
                <span className="text-[var(--semantic-amber)]">{hotUpdateStatus.message}</span>
              )}
            </div>
          )}

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">启动时自动检查热更新</div>
              <div className="text-xs text-[var(--label-secondary)]">
                APK 启动后静默经国内加速渠道拉取新版本，下次打开自动生效
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={store.settings.autoCheckUpdate}
              aria-label="切换启动时自动检查热更新"
              onClick={() => db.updateSettings({ autoCheckUpdate: !store.settings.autoCheckUpdate })}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 apple-focus ${
                store.settings.autoCheckUpdate ? 'bg-[var(--semantic-green)]' : 'bg-[var(--separator-strong)]'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  store.settings.autoCheckUpdate ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div className="px-5 py-3.5 space-y-2.5">
            <div>
              <label htmlFor="custom-mirror-input" className="text-sm font-medium text-[var(--label-primary)] block">
                自定义国内加速源（可选）
              </label>
              <div className="text-xs text-[var(--label-secondary)]">
                内置 jsdmirror / ghfast / gh-proxy 自动切换；也可填自己的腾讯云 COS、阿里云 OSS 或私有反代前缀
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="custom-mirror-input"
                type="url"
                value={mirrorInput}
                onChange={(e) => setMirrorInput(e.target.value)}
                onBlur={() => db.updateSettings({ customUpdateMirror: mirrorInput.trim() })}
                placeholder="例如 https://your-bucket.cos.ap-guangzhou.myqcloud.com/suikao/"
                className="flex-1 min-h-[42px] px-3.5 py-2 rounded-[10px] text-xs bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] text-[var(--label-primary)] placeholder:text-[var(--label-tertiary)] apple-focus"
              />
              <button
                type="button"
                onClick={() => {
                  db.updateSettings({ customUpdateMirror: mirrorInput.trim() });
                  setStatusNotice('已保存国内更新源配置。');
                }}
                className="min-h-[42px] px-4 rounded-[10px] text-xs font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] whitespace-nowrap shrink-0 apple-focus"
              >
                保存源地址
              </button>
            </div>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div className="px-5 py-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-medium text-[var(--label-primary)]">国内 GitHub 加速通道测速</div>
                <div className="text-xs text-[var(--label-secondary)]">
                  自动优先走连通最快的国内节点，记住上次成功的代理通道
                </div>
              </div>
              <button
                type="button"
                disabled={probingMirrors}
                onClick={handleProbeMirrors}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[10px] text-xs font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] disabled:opacity-50 whitespace-nowrap shrink-0 apple-focus"
              >
                <Signal className="w-3.5 h-3.5 text-[var(--accent)]" />
                {probingMirrors ? '测速中…' : '检测国内加速节点'}
              </button>
            </div>

            {mirrorResults && (
              <div className="rounded-[12px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] divide-y divide-[var(--separator-hairline)]">
                {mirrorResults.map((r) => (
                  <div key={r.name} className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-[var(--label-primary)] truncate">{r.name}</span>
                    <span
                      className={`font-semibold apple-numeric shrink-0 ${
                        r.ok ? 'text-[var(--semantic-green)]' : 'text-[var(--label-tertiary)]'
                      }`}
                    >
                      {r.ok && r.latencyMs !== null ? `${r.latencyMs} ms` : '暂不可达'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div>
            <button
              type="button"
              onClick={() => setShowApkGuide((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-canvas)] transition-colors apple-focus"
            >
              <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--label-primary)]">
                <Smartphone className="w-4 h-4 text-[var(--accent)]" />
                Android APK 打包与热更新发布命令
              </span>
              {showApkGuide ? (
                <ChevronUp className="w-4 h-4 text-[var(--label-tertiary)]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[var(--label-tertiary)]" />
              )}
            </button>
            {showApkGuide && (
              <div className="px-5 pb-4 pt-1 space-y-2 text-xs text-[var(--label-secondary)] bg-[var(--surface-secondary)] border-t border-[var(--separator-hairline)]">
                <p>项目已预置 Capacitor 配置（capacitor.config.ts）、国内 Gradle 镜像脚本与热更新打包脚本：</p>
                <div className="rounded-[10px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-3 font-mono text-[11px] leading-relaxed text-[var(--label-primary)] overflow-x-auto">
                  <div># 1. 首次生成 Android 工程并同步网页与插件</div>
                  <div>npx cap add android &amp;&amp; npm run build &amp;&amp; npx cap sync android</div>
                  <div className="mt-2"># 2. 使用国内镜像编译 APK（需本机 JDK 17 + Android SDK）</div>
                  <div>cd android &amp;&amp; ./gradlew assembleRelease -I ../scripts/android-init-mirrors.gradle</div>
                  <div className="mt-2"># 3. 后续仅发 OTA 热更新包（上传至 GitHub Release 即自动经国内代理分发）</div>
                  <div>node scripts/make-bundle.mjs 2.0.1 &quot;更新说明&quot;</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 数据备份与重置 */}
      <section className="space-y-2.5">
        <h2 className="px-1 text-xs font-semibold text-[var(--label-secondary)]">
          数据备份与恢复
        </h2>
        <div className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--label-primary)]">导出或导入学习记录</div>
              <div className="text-xs text-[var(--label-secondary)]">换设备或清理浏览器前可保存本地 JSON 进度</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] whitespace-nowrap shrink-0 apple-focus"
              >
                <Download className="w-3.5 h-3.5" />
                导出备份
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] whitespace-nowrap shrink-0 apple-focus"
              >
                <Upload className="w-3.5 h-3.5" />
                导入恢复
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => handleImportFile(e.target.files?.[0])}
              />
            </div>
          </div>

          <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

          <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-medium text-[var(--semantic-red)]">清空全部学习记录</div>
              <div className="text-xs text-[var(--label-secondary)]">清空做题历史、XP、星级与错题本，此操作无法撤销</div>
            </div>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="px-3.5 py-1.5 rounded-[8px] text-xs font-semibold text-[var(--semantic-red)] bg-[var(--semantic-red-tint)] whitespace-nowrap shrink-0 apple-focus"
              >
                清空记录
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1.5 rounded-[8px] text-xs font-medium text-[var(--label-secondary)] bg-[var(--surface-canvas)] apple-focus"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    db.resetAllData();
                    setConfirmReset(false);
                    setStatusNotice('已清空全部学习记录。');
                  }}
                  className="px-3.5 py-1.5 rounded-[8px] text-xs font-semibold text-white bg-[var(--semantic-red)] apple-focus"
                >
                  确认清空
                </button>
              </div>
            )}
          </div>
        </div>

        {statusNotice && (
          <p className="px-1 text-xs text-[var(--accent)] font-medium">{statusNotice}</p>
        )}
      </section>
    </div>
  );
}
