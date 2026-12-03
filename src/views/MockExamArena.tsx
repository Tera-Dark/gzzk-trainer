import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Flag,
  Pause,
  Play,
  Send,
  X,
} from 'lucide-react';
import { ExemplarPanel } from '../components/ExemplarPanel';
import { MarkdownContent } from '../components/MarkdownContent';
import { estimateExamScore, subjectInfo } from '../lib/curriculum';
import * as db from '../lib/db';
import { getExemplarPack } from '../lib/exemplars';
import { looksMultiChoice } from '../lib/md';
import type { Grade, Paper, Question } from '../lib/types';

interface MockExamArenaProps {
  paper: Paper;
  onExit: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function MockExamArena({ paper, onExit }: MockExamArenaProps) {
  const totalSec = paper.durationMin * 60;
  const [idx, setIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(totalSec);
  const [paused, setPaused] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [phase, setPhase] = useState<'taking' | 'grading' | 'report'>('taking');
  const [grades, setGrades] = useState<Record<string, Grade>>({});
  const [sheetOpen, setSheetOpen] = useState(false);

  useEffect(() => {
    if (phase !== 'taking' || paused) return;
    const id = window.setInterval(() => {
      setRemainingSec((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, paused]);

  const q = paper.questions[idx];
  const ctx = q?.contextId ? paper.contexts.find((c) => c.id === q.contextId) : undefined;
  const subMeta = subjectInfo(paper.subject);

  const isMultiChoiceQ = (item: Question) =>
    item.type === 'choice' &&
    item.options.length >= 2 &&
    (item.multi === true || (item.answerKey?.length ?? 0) >= 2 || looksMultiChoice(item.stem));

  const isAutoChoice = (item: Question) =>
    item.type === 'choice' && item.options.length >= 2 && !!item.answerKey;

  const manualQuestions = useMemo(
    () => paper.questions.filter((item) => !isAutoChoice(item)),
    [paper.questions]
  );

  const answeredCount = useMemo(
    () => paper.questions.filter((item) => (answers[item.id] ?? '').trim().length > 0).length,
    [answers, paper.questions]
  );

  const handleSubmitPaper = () => {
    const initialGrades: Record<string, Grade> = {};
    for (const item of paper.questions) {
      if (isAutoChoice(item) && item.answerKey) {
        const userAns = (answers[item.id] ?? '').toUpperCase().replace(/[^A-F]/g, '').split('').sort().join('');
        const target = item.answerKey.toUpperCase().replace(/[^A-F]/g, '').split('').sort().join('');
        if (userAns && userAns === target) {
          initialGrades[item.id] = 'right';
        } else if (userAns && target.length >= 2 && [...userAns].every((c) => target.includes(c))) {
          initialGrades[item.id] = 'half';
        } else {
          initialGrades[item.id] = 'wrong';
        }
      }
    }
    setGrades(initialGrades);
    if (manualQuestions.length > 0) {
      setPhase('grading');
    } else {
      finalizeReport(initialGrades);
    }
  };

  const finalizeReport = (finalGrades: Record<string, Grade>) => {
    const est = estimateExamScore(paper, finalGrades);
    const usedSec = Math.max(1, totalSec - remainingSec);
    db.saveExamRecord({
      pid: paper.id,
      s: paper.subject,
      ts: Date.now(),
      score: est.score,
      total: est.total,
      durationSec: usedSec,
      rightCount: est.rightCount,
      halfCount: est.halfCount,
      wrongCount: est.wrongCount,
    });
    // 将模考结果同步进 SRS 错题记录与 XP
    for (const item of paper.questions) {
      const g = finalGrades[item.id];
      if (g) {
        db.recordAttempt(item.id, paper.subject, paper.id, g, 'exam', Math.round((usedSec * 1000) / paper.questions.length), item.tags?.[0]);
      }
    }
    db.addXp(est.rightCount * 8 + est.halfCount * 4 + 20);
    setGrades(finalGrades);
    setPhase('report');
  };

  if (phase === 'report') {
    const est = estimateExamScore(paper, grades);
    const pct = est.total > 0 ? Math.round((est.score / est.total) * 100) : 0;

    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] py-10 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="rounded-[24px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-8 text-center space-y-6">
            <div className="text-xs font-medium text-[var(--label-secondary)]">
              {paper.title} · 限时模考估分报告
            </div>
            <div className="space-y-1">
              <div className="text-5xl font-semibold tracking-tight text-[var(--label-primary)] apple-numeric">
                {est.score}
                <span className="text-xl font-normal text-[var(--label-tertiary)]"> / {est.total}</span>
              </div>
              <div className="text-sm text-[var(--label-secondary)] apple-numeric">
                得分率 {pct}% · 用时 {formatClock(totalSec - remainingSec)}
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[var(--separator-hairline)] py-4 rounded-[16px] bg-[var(--surface-canvas)]">
              <div>
                <div className="text-xl font-semibold text-[var(--semantic-green)] apple-numeric">{est.rightCount}</div>
                <div className="text-xs text-[var(--label-secondary)] mt-0.5">全对</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-[var(--semantic-amber)] apple-numeric">{est.halfCount}</div>
                <div className="text-xs text-[var(--label-secondary)] mt-0.5">半对</div>
              </div>
              <div>
                <div className="text-xl font-semibold text-[var(--semantic-red)] apple-numeric">
                  {est.wrongCount + est.unansweredCount}
                </div>
                <div className="text-xs text-[var(--label-secondary)] mt-0.5">错题 / 未答</div>
              </div>
            </div>

            <p className="text-xs text-[var(--label-tertiary)]">
              本次模考中的错题与半对题已自动归档至错题本，便于后续间隔复习。
            </p>

            <button
              type="button"
              onClick={onExit}
              className="px-7 py-2.5 rounded-[10px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors apple-focus"
            >
              返回真题库
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'grading') {
    const gradedManualCount = manualQuestions.filter((item) => grades[item.id]).length;
    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] pb-24">
        <header className="sticky top-0 z-30 apple-liquid-glass border-b">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--label-primary)] truncate">
                主观题对照自评 · {paper.title}
              </div>
              <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                客观题已自动判分 · 待自评 {gradedManualCount} / {manualQuestions.length} 题
              </div>
            </div>
            <button
              type="button"
              onClick={() => finalizeReport(grades)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 apple-focus"
            >
              <CheckCircle2 className="w-4 h-4" />
              生成估分报告
            </button>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-5">
          {manualQuestions.map((item) => {
            const g = grades[item.id];
            const pack = getExemplarPack(item, paper);
            return (
              <article
                key={item.id}
                className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--label-secondary)] apple-numeric">
                  <span className="font-semibold text-[var(--label-primary)]">第 {item.no} 题</span>
                  <span>{item.score ? `${item.score} 分` : '主观题'}</span>
                </div>
                <MarkdownContent src={item.stemHtml || item.stem} />

                {answers[item.id] && (
                  <div className="rounded-[10px] bg-[var(--surface-canvas)] px-4 py-3 text-sm">
                    <div className="text-xs font-medium text-[var(--label-tertiary)] mb-1">你的作答记录</div>
                    <div className="text-[var(--label-primary)] whitespace-pre-wrap">{answers[item.id]}</div>
                  </div>
                )}

                {pack && <ExemplarPanel pack={pack} compact />}

                {(item.answerHtml || item.answer || item.analysisHtml || item.analysis) && (
                  <div className="rounded-[10px] bg-[var(--surface-canvas)] px-4 py-3 space-y-2">
                    <div className="text-xs font-medium text-[var(--label-tertiary)]">标准答案与解析</div>
                    <MarkdownContent src={item.answerHtml || item.answer || item.analysisHtml || item.analysis || ''} />
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  {(
                    [
                      { k: 'right', label: '全对', activeCls: 'border-[var(--semantic-green)] text-[var(--semantic-green)] bg-[var(--semantic-green-tint)]' },
                      { k: 'half', label: '半对', activeCls: 'border-[var(--semantic-amber)] text-[var(--semantic-amber)] bg-[var(--semantic-amber-tint)]' },
                      { k: 'wrong', label: '不得分', activeCls: 'border-[var(--semantic-red)] text-[var(--semantic-red)] bg-[var(--semantic-red-tint)]' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.k}
                      type="button"
                      onClick={() => setGrades((prev) => ({ ...prev, [item.id]: opt.k }))}
                      className={`px-3.5 py-1.5 rounded-[8px] text-xs font-semibold border transition-colors apple-focus ${
                        g === opt.k
                          ? opt.activeCls
                          : 'border-[var(--separator-hairline)] text-[var(--label-secondary)] bg-[var(--surface-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] flex flex-col">
      {/* 模考顶部 Liquid Glass 工具栏 */}
      <header className="sticky top-0 z-30 apple-liquid-glass border-b safe-top">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onExit}
              aria-label="退出模考"
              className="w-11 h-11 rounded-[10px] inline-flex items-center justify-center text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)] shrink-0 apple-focus"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[var(--label-primary)] truncate">
                {paper.title}
              </div>
              <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                已答 {answeredCount} / {paper.questions.length} 题
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-1.5 text-sm font-mono font-semibold apple-numeric ${
                remainingSec < 300 ? 'text-[var(--semantic-red)]' : 'text-[var(--label-primary)]'
              }`}
            >
              <Clock className="w-4 h-4 text-[var(--label-tertiary)]" />
              {formatClock(remainingSec)}
            </div>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? '继续计时' : '暂停计时'}
              className="w-10 h-10 rounded-[10px] inline-flex items-center justify-center text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-grouped)] apple-focus"
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleSubmitPaper}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-[10px] text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] whitespace-nowrap shrink-0 apple-focus"
            >
              <Send className="w-3.5 h-3.5" />
              交卷
            </button>
          </div>
        </div>
      </header>

      {/* Split View：左侧作答区 + 右侧桌面答题卡检查器 */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 pb-28 lg:pb-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {ctx && (
            <section className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-5 max-h-72 overflow-y-auto">
              <div className="text-xs font-semibold text-[var(--label-tertiary)] mb-2">阅读材料</div>
              <MarkdownContent src={ctx.html} />
            </section>
          )}

          {q && (
            <article className="rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                  <span className="font-semibold" style={{ color: subMeta.color }}>
                    第 {q.no} 题
                  </span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{q.type === 'choice' ? '选择题' : q.type === 'blank' ? '填空题' : '解答题'}</span>
                  {q.score ? (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{q.score} 分</span>
                    </>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setFlagged((f) => ({ ...f, [q.id]: !f[q.id] }))}
                  className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1 rounded-[8px] text-xs font-medium transition-colors apple-focus ${
                    flagged[q.id]
                      ? 'bg-[var(--semantic-amber-tint)] text-[var(--semantic-amber)]'
                      : 'text-[var(--label-secondary)] hover:bg-[var(--surface-canvas)]'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  {flagged[q.id] ? '已标记' : '标记待复查'}
                </button>
              </div>

              <MarkdownContent src={q.stemHtml || q.stem} />

              {q.type === 'choice' && q.options.length >= 2 ? (
                <div
                  className="space-y-2.5"
                  role={isMultiChoiceQ(q) ? 'group' : 'radiogroup'}
                  aria-label="模考选项"
                >
                  {isMultiChoiceQ(q) && (
                    <div className="text-xs font-medium text-[var(--accent)]">
                      多项选择题 · 可点选多项（已选：{answers[q.id] || '未选'}）
                    </div>
                  )}
                  {q.options.map((opt) => {
                    const isMultiQ = isMultiChoiceQ(q);
                    const curVal = answers[q.id] || '';
                    const isSel = isMultiQ ? curVal.includes(opt.k) : curVal === opt.k;
                    return (
                      <button
                        key={opt.k}
                        type="button"
                        role={isMultiQ ? 'checkbox' : 'radio'}
                        aria-checked={isSel}
                        onClick={() =>
                          setAnswers((prev) => {
                            if (!isMultiQ) return { ...prev, [q.id]: opt.k };
                            const oldSet = new Set((prev[q.id] || '').split('').filter(Boolean));
                            if (oldSet.has(opt.k)) oldSet.delete(opt.k);
                            else oldSet.add(opt.k);
                            return { ...prev, [q.id]: [...oldSet].sort().join('') };
                          })
                        }
                        className={`w-full min-h-[54px] text-left rounded-[12px] border p-3.5 flex items-start gap-3.5 active:scale-[0.99] transition-all apple-focus ${
                          isSel
                            ? 'border-[var(--accent)] bg-[var(--accent-tint)]'
                            : 'border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] bg-[var(--surface-primary)]'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-[8px] inline-flex items-center justify-center text-xs font-semibold shrink-0 mt-0.5 ${
                            isSel
                              ? 'bg-[var(--accent)] text-white'
                              : 'bg-[var(--surface-canvas)] text-[var(--label-secondary)]'
                          }`}
                        >
                          {opt.k}
                        </span>
                        <span className="flex-1 min-w-0 pt-0.5">
                          <MarkdownContent src={opt.html || opt.md} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  <label htmlFor="exam-subjective-input" className="text-xs font-medium text-[var(--label-secondary)] block">
                    答题草稿（也可在纸上作答，交卷后对照解析自评）
                  </label>
                  <textarea
                    id="exam-subjective-input"
                    value={answers[q.id] ?? ''}
                    onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    rows={5}
                    placeholder="记录关键解题步骤或答案要点…"
                    className="w-full rounded-[12px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] px-4 py-3 text-sm text-[var(--label-primary)] placeholder:text-[var(--label-tertiary)] resize-y apple-focus"
                  />
                </div>
              )}

              {/* 桌面端卡片内翻题栏 */}
              <div className="hidden lg:flex items-center justify-between pt-3 border-t border-[var(--separator-hairline)]">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => setIdx((i) => Math.max(0, i - 1))}
                  className="px-4 py-2 rounded-[8px] text-sm font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] disabled:opacity-40 apple-focus"
                >
                  上一题
                </button>
                <span className="text-xs text-[var(--label-tertiary)] apple-numeric">
                  {idx + 1} / {paper.questions.length}
                </span>
                <button
                  type="button"
                  disabled={idx >= paper.questions.length - 1}
                  onClick={() => setIdx((i) => Math.min(paper.questions.length - 1, i + 1))}
                  className="px-4 py-2 rounded-[8px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 apple-focus"
                >
                  下一题
                </button>
              </div>
            </article>
          )}
        </div>

        {/* 桌面端右侧答题卡导航检查器 */}
        <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-20 rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--label-primary)]">答题卡</h2>
            <span className="text-xs text-[var(--label-secondary)] apple-numeric">
              {answeredCount}/{paper.questions.length} 已作答
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {paper.questions.map((item, qIdx) => {
              const isCurrent = qIdx === idx;
              const isAnswered = (answers[item.id] ?? '').trim().length > 0;
              const isFlag = !!flagged[item.id];

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIdx(qIdx)}
                  aria-label={`跳到第 ${item.no} 题${isAnswered ? '，已作答' : ''}${isFlag ? '，已标记' : ''}`}
                  className={`relative h-10 rounded-[8px] text-xs font-semibold apple-numeric border transition-colors apple-focus ${
                    isCurrent
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : isFlag
                        ? 'border-[var(--semantic-amber)] bg-[var(--semantic-amber-tint)] text-[var(--semantic-amber)]'
                        : isAnswered
                          ? 'border-[var(--separator-hairline)] bg-[var(--accent-tint)] text-[var(--accent)]'
                          : 'border-[var(--separator-hairline)] bg-[var(--surface-canvas)] text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                  }`}
                >
                  {item.no}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[var(--separator-hairline)] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--label-secondary)]">
            <span>蓝底：已答</span>
            <span>·</span>
            <span>橙框：待复查</span>
            <span>·</span>
            <span>灰底：未答</span>
          </div>
        </aside>
      </main>

      {/* 移动端拇指区固定底部操作栏 */}
      <footer className="lg:hidden fixed bottom-0 inset-x-0 z-30 apple-liquid-glass border-t safe-bottom">
        <div className="px-4 py-2.5 flex items-center gap-2.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className="min-h-[44px] px-4 rounded-[10px] text-sm font-medium text-[var(--label-primary)] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] disabled:opacity-40 whitespace-nowrap shrink-0 apple-focus"
          >
            上一题
          </button>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="min-h-[44px] flex-1 rounded-[10px] text-xs font-semibold text-[var(--label-primary)] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] apple-numeric whitespace-nowrap apple-focus"
          >
            答题卡 · {answeredCount}/{paper.questions.length}
          </button>
          <button
            type="button"
            disabled={idx >= paper.questions.length - 1}
            onClick={() => setIdx((i) => Math.min(paper.questions.length - 1, i + 1))}
            className="min-h-[44px] px-5 rounded-[10px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 whitespace-nowrap shrink-0 apple-focus"
          >
            下一题
          </button>
        </div>
      </footer>

      {/* 移动端底部弹出答题卡抽屉 */}
      {sheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="模考答题卡"
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-sm"
          onClick={() => setSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-[24px] bg-[var(--surface-primary)] border-t border-[var(--separator-hairline)] p-5 pb-8 space-y-4 max-h-[75vh] overflow-y-auto safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--separator-strong)] mx-auto" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--label-primary)]">答题卡</h2>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="text-xs font-medium text-[var(--accent)] px-2 py-1"
              >
                收起
              </button>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {paper.questions.map((item, qIdx) => {
                const isCurrent = qIdx === idx;
                const isAnswered = (answers[item.id] ?? '').trim().length > 0;
                const isFlag = !!flagged[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setIdx(qIdx);
                      setSheetOpen(false);
                    }}
                    className={`min-h-[44px] rounded-[10px] text-xs font-semibold apple-numeric border transition-colors apple-focus ${
                      isCurrent
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : isFlag
                          ? 'border-[var(--semantic-amber)] bg-[var(--semantic-amber-tint)] text-[var(--semantic-amber)]'
                          : isAnswered
                            ? 'border-[var(--separator-hairline)] bg-[var(--accent-tint)] text-[var(--accent)]'
                            : 'border-[var(--separator-hairline)] bg-[var(--surface-canvas)] text-[var(--label-secondary)]'
                    }`}
                  >
                    {item.no}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
