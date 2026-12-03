import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Clock,
  Compass,
  FileText,
  Flame,
  Moon,
  RefreshCw,
  Sun,
  X,
} from 'lucide-react';
import { PomodoroOverlay } from './components/PomodoroOverlay';
import { useStore, useThemeSync } from './hooks/useStore';
import { subjectInfo, WRITE_DRILL_TAGS } from './lib/curriculum';
import {
  loadIndex,
  loadQuestionsByIds,
  loadQuestionsMeta,
  loadTags,
  pickMixedWriteQuestions,
  pickQuestionsForStage,
  pickRandomMixQuestions,
} from './lib/data';
import * as db from './lib/db';
import {
  createPomodoroState,
  endBreakEarly,
  formatMinutesSeconds,
  snoozePrompt,
  startBreak,
  tickPomodoro,
  type PomodoroState,
} from './lib/pomodoro';
import type { Paper, PaperMeta, QuestionMeta, Subject, TagCount } from './lib/types';
import {
  applyHotUpdateNow,
  checkAndPrepareHotUpdate,
  isNativeAndroid,
  type HotUpdateStatus,
} from './lib/updater';
import { AnalyticsSettingsView } from './views/AnalyticsSettingsView';
import { LearningPathView } from './views/LearningPathView';
import { MockExamArena } from './views/MockExamArena';
import { PapersView } from './views/PapersView';
import { QuizArena, type QuizSessionConfig } from './views/QuizArena';
import { ReviewMistakesView } from './views/ReviewMistakesView';
import { WritingWorkshopView } from './views/WritingWorkshopView';

type NavTab = 'path' | 'papers' | 'review' | 'writing' | 'analytics';

const NAV_ITEMS: { id: NavTab; label: string; Icon: typeof Compass }[] = [
  { id: 'path', label: '学习路径', Icon: Compass },
  { id: 'papers', label: '历年真题', Icon: FileText },
  { id: 'review', label: '复习错题', Icon: RefreshCw },
  { id: 'writing', label: '写作工坊', Icon: BookOpen },
  { id: 'analytics', label: '学情设置', Icon: BarChart3 },
];

export default function App() {
  const store = useStore();
  useThemeSync(store.settings.theme);

  const [activeTab, setActiveTab] = useState<NavTab>('path');
  const [selectedSubject, setSelectedSubject] = useState<Subject>('math');

  const [papers, setPapers] = useState<PaperMeta[]>([]);
  const [questionsMeta, setQuestionsMeta] = useState<QuestionMeta[]>([]);
  const [tagsBySubject, setTagsBySubject] = useState<Record<string, TagCount[]>>({});
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [activeQuiz, setActiveQuiz] = useState<{
    session: QuizSessionConfig;
    key: number;
    reloader?: () => Promise<QuizSessionConfig | null>;
  } | null>(null);
  const [activeExam, setActiveExam] = useState<Paper | null>(null);
  const [launchingMsg, setLaunchingMsg] = useState<string | null>(null);

  // 全局番茄学习护眼计时器（默认开启：连续 40 分钟 -> 温和提醒休息 15 分钟）
  const [pomodoro, setPomodoro] = useState<PomodoroState>(() =>
    createPomodoroState(store.settings.pomodoroFocusMin)
  );
  const lastActivityRef = useRef<number>(Date.now());

  // 国内加速热更新状态
  const [hotUpdateStatus, setHotUpdateStatus] = useState<HotUpdateStatus>({ kind: 'idle' });
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);

  const bootstrapData = useCallback(() => {
    setDataLoading(true);
    setDataError(null);
    Promise.all([loadIndex(), loadQuestionsMeta(), loadTags()])
      .then(([idx, qm, tg]) => {
        setPapers(idx);
        setQuestionsMeta(qm);
        setTagsBySubject(tg);
        setDataLoading(false);
      })
      .catch((err) => {
        setDataError(err instanceof Error ? err.message : '题库加载失败，请稍后重试。');
        setDataLoading(false);
      });
  }, []);

  useEffect(() => {
    bootstrapData();
  }, [bootstrapData]);

  // 监听用户真实操作，静置超过 3 分钟时不计入连续学习时长
  useEffect(() => {
    const markActive = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    window.addEventListener('touchstart', markActive, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('keydown', markActive);
      window.removeEventListener('touchstart', markActive);
    };
  }, []);

  // 同步修改后的连续专注时长阈值
  useEffect(() => {
    setPomodoro((prev) => {
      if (prev.phase !== 'focus') return prev;
      const target = Math.max(1, store.settings.pomodoroFocusMin) * 60;
      if (prev.focusedSec >= target) return prev;
      return { ...prev, nextPromptAtSec: target };
    });
  }, [store.settings.pomodoroFocusMin]);

  // 每秒推进番茄护眼计时器
  useEffect(() => {
    if (!store.settings.pomodoroEnabled) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      const isVisible = document.visibilityState === 'visible';
      setPomodoro((prev) =>
        tickPomodoro(
          { ...prev, lastActivityAt: lastActivityRef.current },
          {
            enabled: store.settings.pomodoroEnabled,
            focusMin: store.settings.pomodoroFocusMin,
            breakMin: store.settings.pomodoroBreakMin,
          },
          { deltaSec: 1, now, isVisible }
        )
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    store.settings.pomodoroEnabled,
    store.settings.pomodoroFocusMin,
    store.settings.pomodoroBreakMin,
  ]);

  const handleCheckHotUpdate = useCallback(() => {
    setUpdateBannerDismissed(false);
    void checkAndPrepareHotUpdate(store.settings.customUpdateMirror, setHotUpdateStatus);
  }, [store.settings.customUpdateMirror]);

  // 启动后仅在原生 APK 环境静默检测一次国内加速热更新通道（浏览器预览仍可在设置页手动检查）
  useEffect(() => {
    if (!store.settings.autoCheckUpdate || !isNativeAndroid()) return;
    const timer = window.setTimeout(() => {
      void checkAndPrepareHotUpdate(store.settings.customUpdateMirror, (st) => {
        if (st.kind === 'ready' || st.kind === 'downloading') {
          setHotUpdateStatus(st);
        }
      });
    }, 2200);
    return () => window.clearTimeout(timer);
    // 仅启动时执行一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTriggerPomodoroPreview = useCallback(() => {
    setPomodoro((prev) => ({
      ...prev,
      phase: 'prompt',
      focusedSec: Math.max(prev.focusedSec, store.settings.pomodoroFocusMin * 60),
    }));
  }, [store.settings.pomodoroFocusMin]);

  const pomodoroClockText = formatMinutesSeconds(pomodoro.focusedSec);

  const pomodoroOverlayNode = (
    <PomodoroOverlay
      state={pomodoro}
      focusMin={store.settings.pomodoroFocusMin}
      breakMin={store.settings.pomodoroBreakMin}
      onStartBreak={() =>
        setPomodoro((prev) => startBreak(prev, store.settings.pomodoroBreakMin))
      }
      onSnooze={() => setPomodoro((prev) => snoozePrompt(prev, 10))}
      onEndBreak={() =>
        setPomodoro((prev) => endBreakEarly(prev, store.settings.pomodoroFocusMin))
      }
    />
  );

  const launchQuiz = async (
    label: string,
    loader: () => Promise<QuizSessionConfig | null>
  ) => {
    setLaunchingMsg(label);
    try {
      const cfg = await loader();
      if (cfg && cfg.items.length > 0) {
        setActiveQuiz({ session: cfg, key: Date.now(), reloader: loader });
      }
    } finally {
      setLaunchingMsg(null);
    }
  };

  const handleStartStage = (subject: Subject, tag: string, writeOnly = false) => {
    const sub = subjectInfo(subject);
    void launchQuiz(`正在准备 ${tag} 关卡…`, async () => {
      const items = await pickQuestionsForStage(subject, tag, 8, writeOnly);
      return {
        title: tag,
        subtitle: writeOnly ? `${sub.name} · 手写专项` : `${sub.name} · 8 题闯关`,
        items,
        mode: writeOnly ? 'write' : 'path',
        stageKey: `${subject}|${tag}`,
        defaultInputMethod: writeOnly ? 'write' : 'type',
      };
    });
  };

  const handleStartReview = () => {
    const dueIds = db.getDueIds(15);
    if (dueIds.length === 0) return;
    void launchQuiz('正在生成间隔复习队列…', async () => {
      const items = await loadQuestionsByIds(dueIds);
      return {
        title: '间隔重复复习',
        subtitle: `今日到期 ${items.length} 题`,
        items,
        mode: 'review',
      };
    });
  };

  const handleStartRandomMix = () => {
    void launchQuiz('正在抽取全科随机真题…', async () => {
      const items = await pickRandomMixQuestions(10);
      return {
        title: '全科随机混练',
        subtitle: '广州中考 10 题热身',
        items,
        mode: 'random',
      };
    });
  };

  const handleStartMixedWrite = () => {
    void launchQuiz('正在抽取手写默写专项…', async () => {
      const items = await pickMixedWriteQuestions(WRITE_DRILL_TAGS, 10);
      return {
        title: '手写默写 10 题',
        subtitle: '古诗文 · 英语填词 · 化学方程式',
        items,
        mode: 'write',
        defaultInputMethod: 'write',
      };
    });
  };

  const handleStartPaperPractice = (paper: Paper, startIndex = 0) => {
    const items = paper.questions.map((q) => ({
      q,
      paper,
      context: q.contextId ? paper.contexts.find((c) => c.id === q.contextId) : undefined,
    }));
    setActiveQuiz({
      session: {
        title: paper.title,
        subtitle: `${paper.year} 广州中考真题`,
        items,
        mode: 'practice',
        startIndex,
      },
      key: Date.now(),
    });
  };

  const handleStartQuizIds = (
    title: string,
    subtitle: string,
    ids: string[],
    mode: 'review' | 'mistakes'
  ) => {
    void launchQuiz(`正在载入 ${title}…`, async () => {
      const items = await loadQuestionsByIds(ids);
      return { title, subtitle, items, mode };
    });
  };

  const toggleQuickTheme = () => {
    const isDarkNow = document.documentElement.classList.contains('dark');
    db.updateSettings({ theme: isDarkNow ? 'light' : 'dark' });
  };

  // 沉浸式全屏模考模式
  if (activeExam) {
    return (
      <>
        <MockExamArena
          paper={activeExam}
          onExit={() => setActiveExam(null)}
        />
        {pomodoroOverlayNode}
      </>
    );
  }

  // 沉浸式全屏多邻国闯关答题模式（不限体力，支持番茄护眼提醒）
  if (activeQuiz) {
    return (
      <>
        <QuizArena
          key={activeQuiz.key}
          session={activeQuiz.session}
          quickChoiceSubmit={store.settings.quickChoiceSubmit}
          pomodoroLabel={store.settings.pomodoroEnabled ? pomodoroClockText : null}
          onOpenPomodoroPrompt={handleTriggerPomodoroPreview}
          onExit={() => setActiveQuiz(null)}
          onRestart={
            activeQuiz.reloader
              ? () => {
                  const reloader = activeQuiz.reloader;
                  if (reloader) void launchQuiz('正在重新组卷…', reloader);
                }
              : undefined
          }
        />
        {pomodoroOverlayNode}
      </>
    );
  }

  const dueCount = db.getDueIds(50).length;
  const mistakeCount = db.getMistakeIds().length;
  const streak = db.getStreakDays();
  const levelInfo = db.getLevelInfo();
  const isDarkActive =
    store.settings.theme === 'dark' ||
    (store.settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--label-primary)] flex flex-col lg:flex-row">
      {/* 桌面端左侧 248px Liquid Glass 导航侧栏（Mode B: Utility Split View） */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen apple-liquid-glass border-r z-20">
        <div className="px-5 pt-6 pb-5">
          <button
            type="button"
            onClick={() => setActiveTab('path')}
            className="text-left text-lg font-bold tracking-tight text-[var(--label-primary)] whitespace-nowrap apple-focus rounded-[8px]"
          >
            穗考
          </button>
        </div>

        <nav className="flex-1 px-3 space-y-1" aria-label="主导航">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            const countHint = id === 'review' ? dueCount + mistakeCount : 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full px-3 py-2.5 rounded-[10px] flex items-center justify-between gap-2 text-sm font-medium transition-colors whitespace-nowrap apple-focus ${
                  active
                    ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                    : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)]/70'
                }`}
              >
                <span className="inline-flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span>{label}</span>
                </span>
                {countHint > 0 && (
                  <span className="text-xs font-semibold text-[var(--label-tertiary)] apple-numeric">
                    {countHint}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* 侧栏底部紧凑进度、番茄专注状态与明暗切换 */}
        <div className="p-4 border-t border-[var(--separator-hairline)] space-y-2.5">
          <div className="flex items-center justify-between text-xs apple-numeric">
            <span className="font-semibold text-[var(--label-primary)]">
              Lv.{levelInfo.level} · {store.xpTotal} XP
            </span>
            <span className="inline-flex items-center gap-1 text-[var(--semantic-amber)] font-medium">
              <Flame className="w-3.5 h-3.5" />
              {streak} 天
            </span>
          </div>

          {store.settings.pomodoroEnabled && (
            <button
              type="button"
              onClick={handleTriggerPomodoroPreview}
              aria-label="番茄护眼计时器"
              className="w-full px-3 py-2 rounded-[10px] flex items-center justify-between text-xs font-medium text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)]/70 transition-colors apple-numeric apple-focus"
            >
              <span className="inline-flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-[var(--semantic-green)]" />
                <span>专注 {pomodoroClockText}</span>
              </span>
              <span className="text-[var(--label-tertiary)]">{store.settings.pomodoroFocusMin}m 提醒</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleQuickTheme}
            aria-label="切换浅色或深色外观"
            className="w-full px-3 py-2 rounded-[10px] flex items-center justify-between text-xs font-medium text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)]/70 transition-colors apple-focus"
          >
            <span className="inline-flex items-center gap-2">
              {isDarkActive ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{isDarkActive ? '深色外观' : '浅色外观'}</span>
            </span>
            <span className="text-[var(--label-tertiary)]">切换</span>
          </button>
        </div>
      </aside>

      {/* 移动端顶部紧凑栏（48px + 刘海安全区，加底栏 56px <= 15% 视口高度） */}
      <header className="lg:hidden sticky top-0 z-20 apple-liquid-glass border-b safe-top">
        <div className="h-12 px-4 flex items-center justify-between">
          <span className="text-base font-bold tracking-tight text-[var(--label-primary)] whitespace-nowrap">
            穗考
          </span>
          <div className="flex items-center gap-2.5 text-xs font-semibold apple-numeric">
            {store.settings.pomodoroEnabled && (
              <button
                type="button"
                onClick={handleTriggerPomodoroPreview}
                aria-label="番茄学习计时"
                className="inline-flex items-center gap-1 px-2 h-8 rounded-[8px] text-[var(--label-secondary)] hover:bg-[var(--surface-grouped)] transition-colors apple-focus"
              >
                <Clock className="w-3.5 h-3.5 text-[var(--semantic-green)]" />
                <span>{pomodoroClockText}</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1 text-[var(--semantic-amber)]">
              <Flame className="w-3.5 h-3.5" />
              {streak}
            </span>
            <span className="text-[var(--accent)]">Lv.{levelInfo.level}</span>
            <button
              type="button"
              onClick={toggleQuickTheme}
              aria-label="切换浅色或深色外观"
              className="w-9 h-9 rounded-[8px] inline-flex items-center justify-center text-[var(--label-secondary)] hover:text-[var(--label-primary)] apple-focus"
            >
              {isDarkActive ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* 主工作区内容 */}
      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 lg:pb-10">
        <div className="max-w-[1140px] mx-auto">
          {hotUpdateStatus.kind === 'ready' && !updateBannerDismissed && (
            <div className="mb-4 rounded-[14px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] px-4 py-3 flex items-center justify-between gap-3">
              <div className="text-xs text-[var(--label-primary)] min-w-0">
                <span className="font-semibold text-[var(--semantic-green)]">
                  发现热更新 v{hotUpdateStatus.version}
                </span>
                {hotUpdateStatus.notes ? ` · ${hotUpdateStatus.notes}` : ' · 国内加速通道已就绪'}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void applyHotUpdateNow()}
                  className="min-h-[34px] px-3 rounded-[8px] text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] whitespace-nowrap apple-focus"
                >
                  立即更新
                </button>
                <button
                  type="button"
                  aria-label="稍后更新"
                  onClick={() => setUpdateBannerDismissed(true)}
                  className="w-8 h-8 rounded-[8px] inline-flex items-center justify-center text-[var(--label-tertiary)] hover:text-[var(--label-primary)] apple-focus"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {launchingMsg && (
            <div className="mb-4 rounded-[12px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] px-4 py-3 text-xs font-medium text-[var(--accent)]">
              {launchingMsg}
            </div>
          )}

          {dataError ? (
            <div className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-8 text-center space-y-4">
              <div className="text-base font-semibold text-[var(--label-primary)]">无法载入广州中考题库</div>
              <p className="text-xs text-[var(--label-secondary)]">{dataError}</p>
              <button
                type="button"
                onClick={bootstrapData}
                className="px-4 py-2 rounded-[10px] text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] apple-focus"
              >
                重新加载
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'path' && (
                <LearningPathView
                  store={store}
                  selectedSubject={selectedSubject}
                  onSelectSubject={setSelectedSubject}
                  papers={papers}
                  questionsMeta={questionsMeta}
                  tagsBySubject={tagsBySubject}
                  loading={dataLoading}
                  onStartStage={handleStartStage}
                  onStartReview={handleStartReview}
                  onStartRandomMix={handleStartRandomMix}
                  onStartMixedWrite={handleStartMixedWrite}
                  onOpenPapers={(sub) => {
                    setSelectedSubject(sub);
                    setActiveTab('papers');
                  }}
                />
              )}

              {activeTab === 'papers' && (
                <PapersView
                  store={store}
                  papers={papers}
                  initialSubject={selectedSubject}
                  onStartPaperPractice={handleStartPaperPractice}
                  onStartMockExam={(paper) => setActiveExam(paper)}
                />
              )}

              {activeTab === 'review' && (
                <ReviewMistakesView
                  store={store}
                  onStartQuizIds={handleStartQuizIds}
                />
              )}

              {activeTab === 'writing' && <WritingWorkshopView />}

              {activeTab === 'analytics' && (
                <AnalyticsSettingsView
                  store={store}
                  papers={papers}
                  pomodoroText={pomodoroClockText}
                  onPreviewPomodoro={handleTriggerPomodoroPreview}
                  hotUpdateStatus={hotUpdateStatus}
                  onCheckHotUpdate={handleCheckHotUpdate}
                  onApplyHotUpdate={() => void applyHotUpdateNow()}
                  onDrillTag={(sub, tag) => handleStartStage(sub, tag, false)}
                />
              )}
            </>
          )}
        </div>
      </main>

      {/* 移动端底部 Liquid Glass 标签栏（56px + 底部手势安全区） */}
      <nav
        aria-label="移动端底部导航"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 apple-liquid-glass border-t safe-bottom"
      >
        <div className="h-14 px-2 grid grid-cols-5 items-center">
          {NAV_ITEMS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`h-11 rounded-[10px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium whitespace-nowrap active:scale-95 transition-transform apple-focus ${
                  active ? 'text-[var(--accent)]' : 'text-[var(--label-secondary)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {pomodoroOverlayNode}
    </div>
  );
}
