import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import { AnswerInput } from '../components/AnswerInput';
import { ExemplarPanel } from '../components/ExemplarPanel';
import { MarkdownContent } from '../components/MarkdownContent';
import { computeQuestionXp, subjectInfo } from '../lib/curriculum';
import * as db from '../lib/db';
import { getExemplarPack } from '../lib/exemplars';
import { looksMultiChoice } from '../lib/md';
import type { Grade, InputMethod, LoadedQuestion, PracticeMode, SrsCard } from '../lib/types';

export interface QuizSessionConfig {
  title: string;
  subtitle: string;
  items: LoadedQuestion[];
  mode: PracticeMode;
  stageKey?: string;
  startIndex?: number;
  defaultInputMethod?: InputMethod;
}

interface QuizArenaProps {
  session: QuizSessionConfig;
  quickChoiceSubmit: boolean;
  pomodoroLabel?: string | null;
  onOpenPomodoroPrompt?: () => void;
  onExit: () => void;
  onRestart?: () => void;
}

interface UndoSnapshot {
  qid: string;
  prevCard: SrsCard | undefined;
  xpTotalBefore: number;
  dayXpBefore: number;
  tally: Record<Grade, number>;
  combo: number;
  maxCombo: number;
  sessionXp: number;
  queueLen: number;
  requeued: boolean;
}

export function QuizArena({
  session,
  quickChoiceSubmit,
  pomodoroLabel,
  onOpenPomodoroPrompt,
  onExit,
  onRestart,
}: QuizArenaProps) {
  const [queue, setQueue] = useState<LoadedQuestion[]>(() => session.items);
  const [idx, setIdx] = useState(() =>
    Math.max(0, Math.min(session.startIndex ?? 0, Math.max(0, session.items.length - 1)))
  );
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [graded, setGraded] = useState<Grade | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [mobileCtxOpen, setMobileCtxOpen] = useState(false);

  const [tally, setTally] = useState<Record<Grade, number>>({ right: 0, half: 0, wrong: 0, skip: 0 });
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [sessionXp, setSessionXp] = useState(0);
  const [done, setDone] = useState(false);
  const [masteryBumped, setMasteryBumped] = useState(false);
  const [bookmarkedMap, setBookmarkedMap] = useState<Record<string, boolean>>(() => {
    const bm = db.getState().bookmarks;
    const out: Record<string, boolean> = {};
    for (const it of session.items) out[it.q.id] = !!bm[it.q.id];
    return out;
  });

  const [undoSnap, setUndoSnap] = useState<UndoSnapshot | null>(null);
  const [flashMsg, setFlashMsg] = useState<{ kind: 'right' | 'half' | 'wrong'; text: string } | null>(null);

  const t0Ref = useRef<number>(Date.now());
  const seenSetRef = useRef<Set<string>>(new Set());
  const requeuedSetRef = useRef<Set<string>>(new Set());
  const undoTimerRef = useRef<number | null>(null);

  const item = queue[idx];
  const total = queue.length;

  useEffect(() => {
    t0Ref.current = Date.now();
    setSelectedKeys([]);
    setGraded(null);
    setRevealed(false);
    setShowAnalysis(false);
    setFlashMsg(null);
    setUndoSnap(null);
    // 完形填空/语法选择等强依赖材料的题目在手机端默认展开阅读材料，避免盲选
    setMobileCtxOpen(Boolean(item?.context && item.q.stem.startsWith('请结合阅读材料')));
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
  }, [idx, item?.q.id, item?.context, item?.q.stem]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const submitGrade = useCallback(
    (grade: Grade) => {
      if (!item || graded !== null) return;

      const prevCard = db.getSrsCard(item.q.id);
      const xpTotalBefore = db.getState().xpTotal;
      const dayXpBefore = db.getXpToday();
      const prevTally = { ...tally };
      const prevCombo = combo;
      const prevMaxCombo = maxCombo;
      const prevSessionXp = sessionXp;

      const isFirst = !seenSetRef.current.has(item.q.id);
      const willRequeue =
        (grade === 'wrong' || grade === 'half') && !requeuedSetRef.current.has(item.q.id);

      if (grade !== 'skip') {
        db.recordAttempt(
          item.q.id,
          item.paper.subject,
          item.paper.id,
          grade,
          session.mode,
          Date.now() - t0Ref.current,
          item.q.tags?.[0]
        );
      }
      seenSetRef.current.add(item.q.id);

      setGraded(grade);
      setTally((prev) => ({ ...prev, [grade]: prev[grade] + 1 }));

      const gain = computeQuestionXp(grade, isFirst, combo);
      if (grade === 'right') {
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        setMaxCombo((m) => Math.max(m, nextCombo));
        setFlashMsg({
          kind: 'right',
          text: nextCombo >= 3 ? `回答正确 · ${nextCombo} 连击 · +${gain} XP` : `回答正确 · +${gain} XP`,
        });
      } else if (grade === 'half') {
        setCombo(0);
        setFlashMsg({
          kind: 'half',
          text: willRequeue ? `部分正确 · +${gain} XP · 本轮末尾再巩固` : `部分正确 · +${gain} XP`,
        });
      } else if (grade === 'wrong') {
        setCombo(0);
        setFlashMsg({
          kind: 'wrong',
          text: willRequeue ? '暂未拿下 · 已加入本轮末尾重练' : '暂未拿下 · 建议对照解析复盘',
        });
        setShowAnalysis(true);
      }

      if (gain > 0) {
        setSessionXp((x) => x + gain);
        db.addXp(gain);
      }

      if (willRequeue) {
        requeuedSetRef.current.add(item.q.id);
        setQueue((qs) => [...qs, item]);
      }

      if (item.q.type === 'choice' && item.q.answerKey) {
        setUndoSnap({
          qid: item.q.id,
          prevCard,
          xpTotalBefore,
          dayXpBefore,
          tally: prevTally,
          combo: prevCombo,
          maxCombo: prevMaxCombo,
          sessionXp: prevSessionXp,
          queueLen: queue.length,
          requeued: willRequeue,
        });
        if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = window.setTimeout(() => setUndoSnap(null), 6000);
      }
    },
    [combo, graded, item, maxCombo, queue.length, session.mode, sessionXp, tally]
  );

  const handleUndo = () => {
    if (!undoSnap) return;
    db.restoreAfterUndo({
      qid: undoSnap.qid,
      prevCard: undoSnap.prevCard,
      xpTotalBefore: undoSnap.xpTotalBefore,
      dayXpBefore: undoSnap.dayXpBefore,
    });
    if (undoSnap.requeued) {
      requeuedSetRef.current.delete(undoSnap.qid);
      setQueue((qs) => qs.slice(0, undoSnap.queueLen));
    }
    setTally(undoSnap.tally);
    setCombo(undoSnap.combo);
    setMaxCombo(undoSnap.maxCombo);
    setSessionXp(undoSnap.sessionXp);
    setGraded(null);
    setSelectedKeys([]);
    setRevealed(false);
    setShowAnalysis(false);
    setFlashMsg(null);
    setUndoSnap(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
  };

  const handleNext = useCallback(() => {
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    setUndoSnap(null);
    if (idx + 1 >= queue.length) {
      const answered = tally.right + tally.half + tally.wrong;
      const acc = answered > 0 ? tally.right / answered : 0;
      if (session.stageKey && answered >= 4 && acc >= 0.8) {
        db.bumpMastery(session.stageKey);
        setMasteryBumped(true);
      }
      setDone(true);
    } else {
      setIdx((i) => i + 1);
    }
  }, [idx, queue.length, session.stageKey, tally.half, tally.right, tally.wrong]);

  const isChoice = !!item && item.q.type === 'choice' && item.q.options.length >= 2;
  const isMulti =
    isChoice && (item.q.multi === true || (item.q.answerKey?.length ?? 0) >= 2 || looksMultiChoice(item.q.stem));
  const canAutoCheckChoice = isChoice && !!item.q.answerKey;
  const correctKeySet = useMemo(() => {
    const raw = (item?.q.answerKey || '').toUpperCase().replace(/[^A-F]/g, '');
    return new Set(raw.split(''));
  }, [item?.q.answerKey]);
  const exemplarPack = useMemo(
    () => (item ? getExemplarPack(item.q, item.paper) : null),
    [item]
  );

  const handleSelectOption = useCallback(
    (optKey: string) => {
      if (!item || graded !== null) return;
      if (isMulti) {
        setSelectedKeys((prev) =>
          prev.includes(optKey) ? prev.filter((k) => k !== optKey) : [...prev, optKey].sort()
        );
        return;
      }
      setSelectedKeys([optKey]);
      if (quickChoiceSubmit && canAutoCheckChoice) {
        submitGrade(optKey === item.q.answerKey ? 'right' : 'wrong');
      }
    },
    [canAutoCheckChoice, graded, isMulti, item, quickChoiceSubmit, submitGrade]
  );

  const handleCheckChoice = useCallback(() => {
    if (!item || selectedKeys.length === 0 || graded !== null) return;
    if (!item.q.answerKey || correctKeySet.size === 0) {
      setRevealed(true);
      setShowAnalysis(true);
      return;
    }
    if (isMulti) {
      const picked = [...new Set(selectedKeys)].sort().join('');
      const target = [...correctKeySet].sort().join('');
      if (picked === target) {
        submitGrade('right');
      } else {
        const hasRight = selectedKeys.some((k) => correctKeySet.has(k));
        const hasWrong = selectedKeys.some((k) => !correctKeySet.has(k));
        submitGrade(hasRight && !hasWrong ? 'half' : 'wrong');
      }
      return;
    }
    submitGrade(selectedKeys[0] === item.q.answerKey ? 'right' : 'wrong');
  }, [correctKeySet, graded, isMulti, item, selectedKeys, submitGrade]);

  // 键盘快捷键：A-F / 1-6 选选项，Enter 检查或继续
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      if (done || !item) return;

      if (graded !== null && e.key === 'Enter') {
        e.preventDefault();
        handleNext();
        return;
      }

      if (isChoice && graded === null) {
        const keyMap: Record<string, number> = {
          '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, '6': 5,
          a: 0, b: 1, c: 2, d: 3, e: 4, f: 5,
          A: 0, B: 1, C: 2, D: 3, E: 4, F: 5,
        };
        if (e.key in keyMap) {
          const opt = item.q.options[keyMap[e.key]];
          if (opt) {
            e.preventDefault();
            handleSelectOption(opt.k);
          }
        } else if (e.key === 'Enter' && selectedKeys.length > 0) {
          e.preventDefault();
          handleCheckChoice();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [done, graded, handleCheckChoice, handleNext, handleSelectOption, isChoice, item, selectedKeys]);

  const progressRatio = useMemo(() => {
    if (total === 0) return 0;
    return Math.min(1, (idx + (graded !== null ? 1 : 0)) / total);
  }, [graded, idx, total]);

  if (!item && !done) {
    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-8 text-center space-y-4">
          <h1 className="text-xl font-semibold text-[var(--label-primary)]">{session.title}</h1>
          <p className="text-sm text-[var(--label-secondary)]">当前关卡暂无符合条件的真题。</p>
          <button
            type="button"
            onClick={onExit}
            className="px-5 py-2.5 rounded-[10px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors apple-focus"
          >
            返回学习路径
          </button>
        </div>
      </div>
    );
  }

  if (done) {
    const answered = tally.right + tally.half + tally.wrong;
    const accuracy = answered > 0 ? Math.round((tally.right / answered) * 100) : 0;
    const headline =
      accuracy >= 85 ? '出色完成本轮训练' : accuracy >= 60 ? '稳步推进，继续巩固' : '发现薄弱点就是收获';

    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] flex items-center justify-center p-6">
        <div className="max-w-lg w-full space-y-5">
          <div className="rounded-[24px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-8 text-center space-y-6">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-[16px] bg-[var(--accent-tint)] text-[var(--accent)]">
              <Trophy className="w-7 h-7" />
            </div>

            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)]">
                {headline}
              </h1>
              <p className="text-sm text-[var(--label-secondary)]">
                {session.title} · {session.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[var(--separator-hairline)] py-4 rounded-[16px] bg-[var(--surface-canvas)]">
              <div className="px-3">
                <div className="text-2xl font-semibold text-[var(--accent)] apple-numeric">+{sessionXp}</div>
                <div className="text-xs text-[var(--label-secondary)] mt-1">获得 XP</div>
              </div>
              <div className="px-3">
                <div className="text-2xl font-semibold text-[var(--semantic-green)] apple-numeric">{accuracy}%</div>
                <div className="text-xs text-[var(--label-secondary)] mt-1">正确率</div>
              </div>
              <div className="px-3">
                <div className="text-2xl font-semibold text-[var(--semantic-amber)] apple-numeric">{maxCombo}</div>
                <div className="text-xs text-[var(--label-secondary)] mt-1">最高连击</div>
              </div>
            </div>

            <div className="text-xs text-[var(--label-secondary)] flex flex-wrap items-center justify-center gap-x-2 gap-y-1 apple-numeric">
              <span>做对 {tally.right} 题</span>
              <span aria-hidden="true">·</span>
              <span>半对 {tally.half} 题</span>
              <span aria-hidden="true">·</span>
              <span>错题 {tally.wrong} 题</span>
              {masteryBumped && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[var(--semantic-green)]">该考点掌握度 +1 星</span>
                </>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              {onRestart && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 rounded-[12px] text-sm font-semibold text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] transition-colors apple-focus"
                >
                  <RotateCcw className="w-4 h-4" />
                  再来一轮
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="w-full sm:flex-1 py-3 px-5 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors apple-focus"
              >
                返回学习工作台
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const subMeta = subjectInfo(item.paper.subject);
  const isBookmarked = !!bookmarkedMap[item.q.id];
  const hasContext = !!item.context;

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] flex flex-col">
      {/* 顶部 Liquid Glass 进度条与状态栏 */}
      <header className="sticky top-0 z-30 apple-liquid-glass border-b safe-top">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={onExit}
            aria-label="退出练习"
            className="w-11 h-11 rounded-[10px] inline-flex items-center justify-center text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)] active:scale-95 transition-all shrink-0 apple-focus"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--label-primary)] truncate">
                {session.title}
                <span className="hidden sm:inline text-[var(--label-tertiary)] font-normal"> · {session.subtitle}</span>
              </span>
              <span className="text-[var(--label-secondary)] apple-numeric shrink-0">
                {idx + 1} / {total}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--separator-hairline)] overflow-hidden">
              <div
                className="h-full w-full rounded-full bg-[var(--accent)] origin-left transition-transform duration-300 ease-out"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0 text-xs font-semibold apple-numeric">
            {combo >= 2 && (
              <span className="inline-flex items-center gap-1 text-[var(--semantic-amber)] whitespace-nowrap">
                <Flame className="w-4 h-4" />
                {combo}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[var(--accent)] whitespace-nowrap">
              <Sparkles className="w-3.5 h-3.5" />+{sessionXp}
            </span>
            {pomodoroLabel && (
              <button
                type="button"
                onClick={onOpenPomodoroPrompt}
                aria-label="番茄学习计时"
                title="已连续学习时长，点击可随时进入休息"
                className="inline-flex items-center gap-1 px-2 h-9 rounded-[9px] text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)] transition-colors whitespace-nowrap apple-focus"
              >
                <Clock className="w-3.5 h-3.5 text-[var(--semantic-green)]" />
                <span>{pomodoroLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const next = db.toggleBookmark(item.q.id);
                setBookmarkedMap((m) => ({ ...m, [item.q.id]: next }));
              }}
              aria-label={isBookmarked ? '取消收藏本题' : '收藏本题'}
              className={`w-11 h-11 rounded-[10px] inline-flex items-center justify-center active:scale-95 transition-all apple-focus ${
                isBookmarked
                  ? 'text-[var(--accent)] bg-[var(--accent-tint)]'
                  : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        </div>
      </header>

      {/* 主答题区域：有阅读材料时桌面端自动启用双栏分屏 */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 pb-36">
        <div className={hasContext ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'max-w-3xl mx-auto'}>
          {/* 左侧阅读材料（仅当本题关联阅读上下文时展示） */}
          {hasContext && item.context && (
            <section className="lg:col-span-6 lg:sticky lg:top-20">
              <div className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setMobileCtxOpen((o) => !o)}
                  className="w-full lg:cursor-default px-5 py-3.5 flex items-center justify-between gap-2 text-left border-b border-[var(--separator-hairline)]"
                >
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--label-primary)]">
                    <BookOpen className="w-4 h-4 text-[var(--accent)]" />
                    阅读材料
                  </span>
                  <span className="lg:hidden text-xs text-[var(--label-secondary)] inline-flex items-center gap-1">
                    {mobileCtxOpen ? '收起' : '展开'}
                    {mobileCtxOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>
                <div
                  className={`px-5 py-4 max-h-[38vh] overflow-y-auto overscroll-contain lg:max-h-[calc(100vh-12rem)] ${
                    mobileCtxOpen ? 'block' : 'hidden lg:block'
                  }`}
                >
                  <MarkdownContent src={item.context.html} />
                </div>
              </div>
            </section>
          )}

          {/* 右侧（或居中）题目卡 */}
          <section className={hasContext ? 'lg:col-span-6 space-y-5' : 'space-y-5'}>
            <article className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-6 space-y-5">
              {/* 零胶囊元数据行 */}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--label-secondary)] apple-numeric">
                <span className="font-semibold" style={{ color: subMeta.color }}>
                  {item.paper.year} 广州{subMeta.name}
                </span>
                <span aria-hidden="true">·</span>
                <span>第 {item.q.no} 题</span>
                <span aria-hidden="true">·</span>
                <span>
                  {item.q.type === 'choice' ? (isMulti ? '多项选择' : '选择题') : item.q.type === 'blank' ? '填空题' : '解答题'}
                </span>
                {item.q.score ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.q.score} 分</span>
                  </>
                ) : null}
                {item.q.tags?.slice(0, 2).map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-2">
                    <span aria-hidden="true">·</span>
                    <span>{tag}</span>
                  </span>
                ))}
              </div>

              {/* 题干 */}
              <div className="text-[16px] leading-[1.75] text-[var(--label-primary)]">
                <MarkdownContent src={item.q.stemHtml || item.q.stem} />
              </div>

              {/* 选择题选项（支持单选与多选自动判分） */}
              {isChoice && (
                <div
                  className="space-y-2.5 pt-1"
                  role={isMulti ? 'group' : 'radiogroup'}
                  aria-label={isMulti ? '多项选择选项' : '题目选项'}
                >
                  {isMulti && (
                    <div className="text-xs font-medium text-[var(--accent)]">
                      多项选择题 · 请点选所有正确选项后点击「检查答案」（已选 {selectedKeys.length} 项）
                    </div>
                  )}
                  {item.q.options.map((opt) => {
                    const isSelected = selectedKeys.includes(opt.k);
                    const showOutcome = correctKeySet.size > 0 && (graded !== null || revealed);
                    const isCorrectOpt = showOutcome && correctKeySet.has(opt.k);
                    const isWrongSelected = showOutcome && isSelected && !correctKeySet.has(opt.k);

                    let borderCls = 'border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] bg-[var(--surface-primary)]';
                    let keyCls = 'bg-[var(--surface-canvas)] text-[var(--label-secondary)]';
                    if (isCorrectOpt) {
                      borderCls = 'border-[var(--semantic-green)] bg-[var(--semantic-green-tint)]';
                      keyCls = 'bg-[var(--semantic-green)] text-white';
                    } else if (isWrongSelected) {
                      borderCls = 'border-[var(--semantic-red)] bg-[var(--semantic-red-tint)]';
                      keyCls = 'bg-[var(--semantic-red)] text-white';
                    } else if (isSelected) {
                      borderCls = 'border-[var(--accent)] bg-[var(--accent-tint)]';
                      keyCls = 'bg-[var(--accent)] text-white';
                    }

                    return (
                      <button
                        key={opt.k}
                        type="button"
                        role={isMulti ? 'checkbox' : 'radio'}
                        aria-checked={isSelected}
                        disabled={graded !== null}
                        onClick={() => handleSelectOption(opt.k)}
                        className={`w-full min-h-[56px] text-left rounded-[14px] border p-4 flex items-start gap-3.5 active:scale-[0.99] transition-all duration-150 apple-focus ${borderCls}`}
                      >
                        <span
                          className={`w-7 h-7 rounded-[8px] inline-flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 transition-colors ${keyCls}`}
                        >
                          {opt.k}
                        </span>
                        <span className="flex-1 min-w-0 pt-0.5">
                          <MarkdownContent src={opt.html || opt.md} />
                        </span>
                        {isCorrectOpt && (
                          <CheckCircle2 className="w-5 h-5 text-[var(--semantic-green)] shrink-0 mt-1" aria-label="正确答案" />
                        )}
                        {isWrongSelected && (
                          <XCircle className="w-5 h-5 text-[var(--semantic-red)] shrink-0 mt-1" aria-label="所选错误" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 非选择题多模态作答面板（打字 / 手写 / 纸笔 + 开放题范例与得分要点） */}
              {!isChoice && graded === null && !revealed && (
                <div className="pt-2 border-t border-[var(--separator-hairline)]">
                  <AnswerInput
                    q={item.q}
                    paper={item.paper}
                    defaultMethod={session.defaultInputMethod ?? 'type'}
                    onGrade={(g) => submitGrade(g)}
                  />
                </div>
              )}

              {/* 主动查看答案或无自动判分键的选择题自评 */}
              {graded === null && revealed && (
                <div className="rounded-[12px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] p-4 space-y-3">
                  <div className="text-xs font-semibold text-[var(--label-secondary)]">参考答案与自评</div>
                  {item.q.answerHtml || item.q.answer ? (
                    <MarkdownContent src={item.q.answerHtml || item.q.answer || ''} />
                  ) : item.q.analysisHtml || item.q.analysis ? (
                    <MarkdownContent src={item.q.analysisHtml || item.q.analysis || ''} />
                  ) : exemplarPack ? (
                    <p className="text-sm text-[var(--label-secondary)]">请查阅下方得分要点与高分范例完成自评。</p>
                  ) : (
                    <p className="text-sm text-[var(--label-secondary)]">本题原卷暂未收录文字版标准答案，请结合教材知识点完成自评或跳过。</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--separator-hairline)]">
                    <span className="text-xs text-[var(--label-secondary)]">记录本题掌握情况</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => submitGrade('right')}
                        className="min-h-[40px] px-4 py-1.5 rounded-[10px] text-xs font-semibold bg-[var(--surface-primary)] border border-[var(--separator-hairline)] text-[var(--semantic-green)] hover:border-[var(--semantic-green)] apple-focus"
                      >
                        答对了
                      </button>
                      <button
                        type="button"
                        onClick={() => submitGrade('half')}
                        className="min-h-[40px] px-4 py-1.5 rounded-[10px] text-xs font-semibold bg-[var(--surface-primary)] border border-[var(--separator-hairline)] text-[var(--semantic-amber)] hover:border-[var(--semantic-amber)] apple-focus"
                      >
                        半对
                      </button>
                      <button
                        type="button"
                        onClick={() => submitGrade('wrong')}
                        className="min-h-[40px] px-4 py-1.5 rounded-[10px] text-xs font-semibold bg-[var(--surface-primary)] border border-[var(--separator-hairline)] text-[var(--semantic-red)] hover:border-[var(--semantic-red)] apple-focus"
                      >
                        没做对
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </article>

            {/* 答案、解析与开放题高分范例展开区 */}
            {(graded !== null || revealed) && (
              <article className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAnalysis((s) => !s)}
                  className="w-full px-6 py-4 flex items-center justify-between gap-3 text-left apple-focus"
                >
                  <div>
                    <div className="text-sm font-semibold text-[var(--label-primary)]">
                      {exemplarPack ? '高分写作范例、得分要点与解析' : '真题解析与思路'}
                    </div>
                    <div className="text-xs text-[var(--label-secondary)] mt-0.5">
                      {item.q.answerKey
                        ? `标准答案：${item.q.answerKey}`
                        : exemplarPack
                          ? `含 ${exemplarPack.exemplars.length} 篇不同视角高分范例与采分要点`
                          : '点击展开详细分步解析'}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[var(--accent)] inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                    {showAnalysis ? '收起解析' : '展开解析'}
                    {showAnalysis ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>
                {showAnalysis && (
                  <div className="px-5 sm:px-6 pb-6 pt-3 border-t border-[var(--separator-hairline)] space-y-4">
                    {exemplarPack && <ExemplarPanel pack={exemplarPack} compact />}
                    {item.q.answerHtml || item.q.answer ? (
                      <div className="space-y-1">
                        <div className="text-xs font-medium text-[var(--label-tertiary)]">标准答案</div>
                        <MarkdownContent src={item.q.answerHtml || item.q.answer || ''} />
                      </div>
                    ) : null}
                    {item.q.analysisHtml || item.q.analysis ? (
                      <div className="space-y-1">
                        <div className="text-xs font-medium text-[var(--label-tertiary)]">名师详析</div>
                        <MarkdownContent src={item.q.analysisHtml || item.q.analysis || ''} />
                      </div>
                    ) : !exemplarPack ? (
                      <p className="text-sm text-[var(--label-secondary)]">
                        本题原始试卷未附文字详析，可在「历年真题」整卷视图中核对前后题目上下文。
                      </p>
                    ) : null}
                  </div>
                )}
              </article>
            )}
          </section>
        </div>
      </main>

      {/* 底部多邻国式浮动 Liquid Glass 检查与即时反馈栏（手机拇指区 48px 主控） */}
      <footer className="fixed bottom-0 inset-x-0 z-30 apple-liquid-glass border-t safe-bottom">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          {graded === null ? (
            <>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => {
                    submitGrade('skip');
                    handleNext();
                  }}
                  className="min-h-[44px] px-3.5 sm:px-4 rounded-[12px] text-sm font-medium text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
                >
                  跳过
                </button>
                {!revealed && (
                  <button
                    type="button"
                    onClick={() => {
                      if (canAutoCheckChoice) {
                        setRevealed(true);
                        setShowAnalysis(true);
                        submitGrade('wrong');
                      } else {
                        setRevealed(true);
                        setShowAnalysis(true);
                      }
                    }}
                    className="min-h-[44px] px-3.5 sm:px-4 rounded-[12px] text-sm font-medium text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
                  >
                    看解析
                  </button>
                )}
              </div>

              {isChoice && (
                <button
                  type="button"
                  disabled={selectedKeys.length === 0}
                  onClick={handleCheckChoice}
                  className="flex-1 sm:flex-none min-h-[48px] px-7 sm:px-8 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
                >
                  检查答案
                </button>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 min-w-0">
                {flashMsg?.kind === 'right' && (
                  <CheckCircle2 className="w-5 h-5 text-[var(--semantic-green)] shrink-0" />
                )}
                {flashMsg?.kind === 'half' && (
                  <AlertCircle className="w-5 h-5 text-[var(--semantic-amber)] shrink-0" />
                )}
                {flashMsg?.kind === 'wrong' && (
                  <XCircle className="w-5 h-5 text-[var(--semantic-red)] shrink-0" />
                )}
                <span
                  className={`text-sm font-semibold truncate ${
                    flashMsg?.kind === 'right'
                      ? 'text-[var(--semantic-green)]'
                      : flashMsg?.kind === 'half'
                        ? 'text-[var(--semantic-amber)]'
                        : 'text-[var(--semantic-red)]'
                  }`}
                >
                  {flashMsg?.text}
                </span>

                {undoSnap && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-[8px] text-xs font-medium text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)] transition-colors whitespace-nowrap shrink-0 apple-focus"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    撤销
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleNext}
                className="w-full sm:w-auto min-h-[48px] px-7 sm:px-8 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
              >
                {idx + 1 >= total ? '查看本轮总结' : '继续下一题'}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
