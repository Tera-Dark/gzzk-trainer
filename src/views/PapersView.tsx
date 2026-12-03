import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Clock, FileText, Play } from 'lucide-react';
import { SUBJECTS, subjectInfo } from '../lib/curriculum';
import { loadPaper } from '../lib/data';
import * as db from '../lib/db';
import { previewText } from '../lib/md';
import type { Paper, PaperMeta, Subject, UserState } from '../lib/types';

interface PapersViewProps {
  store: UserState;
  papers: PaperMeta[];
  initialSubject: Subject;
  onStartPaperPractice: (paper: Paper, startIndex?: number) => void;
  onStartMockExam: (paper: Paper) => void;
}

export function PapersView({
  store,
  papers,
  initialSubject,
  onStartPaperPractice,
  onStartMockExam,
}: PapersViewProps) {
  const [subject, setSubject] = useState<Subject>(initialSubject);
  const [openedPaperId, setOpenedPaperId] = useState<string | null>(null);
  const [openedPaper, setOpenedPaper] = useState<Paper | null>(null);
  const [paperLoading, setPaperLoading] = useState(false);
  const [detailTab, setDetailTab] = useState<'questions' | 'pages' | 'answers'>('questions');

  useEffect(() => {
    setSubject(initialSubject);
  }, [initialSubject]);

  useEffect(() => {
    if (!openedPaperId) {
      setOpenedPaper(null);
      return;
    }
    let alive = true;
    setPaperLoading(true);
    setDetailTab('questions');
    loadPaper(openedPaperId)
      .then((p) => {
        if (alive) {
          setOpenedPaper(p);
          setPaperLoading(false);
        }
      })
      .catch(() => {
        if (alive) setPaperLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [openedPaperId]);

  const filteredPapers = useMemo(() => {
    return papers
      .filter((p) => p.subject === subject)
      .sort((a, b) => b.year - a.year);
  }, [papers, subject]);

  const subMeta = subjectInfo(subject);
  const subStats = db.getSubjectStats(subject);

  const paperCoveredCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const card of Object.values(store.cards)) {
      if (card.seen > 0) {
        counts.set(card.paperId, (counts.get(card.paperId) ?? 0) + 1);
      }
    }
    return counts;
  }, [store.cards]);

  // 单套真题详情页
  if (openedPaperId) {
    if (paperLoading || !openedPaper) {
      return (
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setOpenedPaperId(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent)] hover:underline apple-focus"
          >
            <ArrowLeft className="w-4 h-4" />
            返回试卷列表
          </button>
          <div className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-12 text-center text-sm text-[var(--label-secondary)]">
            正在载入试卷题目与公式…
          </div>
        </div>
      );
    }

    const doneInPaper = openedPaper.questions.filter((q) => store.cards[q.id]?.seen).length;
    const scanPages = openedPaper.pages ?? [];
    const ansPages = openedPaper.answerPages ?? [];

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => setOpenedPaperId(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent)] hover:underline apple-focus"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              返回{openedPaper.subjectName}真题列表
            </button>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)]">
              {openedPaper.title}
            </h1>
            <div className="text-xs text-[var(--label-secondary)] apple-numeric">
              {openedPaper.questions.length} 题 · 满分 {openedPaper.fullScore} 分 · 时长 {openedPaper.durationMin} 分钟 · 已做 {doneInPaper} 题
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onStartPaperPractice(openedPaper, 0)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 apple-focus"
            >
              <Play className="w-4 h-4 fill-current" />
              逐题精练
            </button>
            {!openedPaper.incomplete && openedPaper.questions.length > 0 && (
              <button
                type="button"
                onClick={() => onStartMockExam(openedPaper)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] text-sm font-semibold text-[var(--label-primary)] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] transition-colors whitespace-nowrap shrink-0 apple-focus"
              >
                <Clock className="w-4 h-4 text-[var(--accent)]" />
                限时模考
              </button>
            )}
          </div>
        </div>

        {openedPaper.incomplete && (
          <div className="rounded-[14px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] px-5 py-3.5 text-xs text-[var(--label-secondary)] leading-relaxed">
            本套真题仅收录 {openedPaper.questions.length} 题（正常约 {openedPaper.expectedCount ?? '—'} 题），支持逐题练习，暂不开放整卷估分模考。
          </div>
        )}

        {(scanPages.length > 0 || ansPages.length > 0) && (
          <div className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-[var(--surface-grouped)]" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={detailTab === 'questions'}
              onClick={() => setDetailTab('questions')}
              className={`px-3.5 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 apple-focus ${
                detailTab === 'questions'
                  ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                  : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
              }`}
            >
              题目清单（{openedPaper.questions.length}）
            </button>
            {scanPages.length > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'pages'}
                onClick={() => setDetailTab('pages')}
                className={`px-3.5 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 apple-focus ${
                  detailTab === 'pages'
                    ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                    : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                }`}
              >
                原卷扫描（{scanPages.length} 页）
              </button>
            )}
            {ansPages.length > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'answers'}
                onClick={() => setDetailTab('answers')}
                className={`px-3.5 py-1.5 rounded-[8px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 apple-focus ${
                  detailTab === 'answers'
                    ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                    : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                }`}
              >
                答案解析图（{ansPages.length} 页）
              </button>
            )}
          </div>
        )}

        {detailTab === 'questions' ? (
          <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
            {openedPaper.questions.map((q, qIdx) => {
              const card = store.cards[q.id];
              const lastGrade = card?.last;
              return (
                <div key={q.id}>
                  {qIdx > 0 && <div className="ml-5 h-px bg-[var(--separator-hairline)]" />}
                  <button
                    type="button"
                    onClick={() => onStartPaperPractice(openedPaper, qIdx)}
                    className="w-full px-5 py-3.5 flex items-center gap-4 text-left hover:bg-[var(--surface-canvas)] transition-colors apple-focus"
                  >
                    <span className="w-8 text-xs font-semibold text-[var(--label-tertiary)] apple-numeric shrink-0">
                      #{q.no}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm text-[var(--label-primary)] truncate">
                        {previewText(q.stem, 58)}
                      </div>
                      <div className="text-xs text-[var(--label-secondary)] mt-0.5 truncate">
                        {q.type === 'choice' ? '选择题' : q.type === 'blank' ? '填空题' : '解答题'}
                        {q.score ? ` · ${q.score} 分` : ''}
                        {q.tags?.length ? ` · ${q.tags.slice(0, 2).join(' · ')}` : ''}
                      </div>
                    </div>
                    {lastGrade && (
                      <span
                        className={`text-xs font-semibold shrink-0 ${
                          lastGrade === 'right'
                            ? 'text-[var(--semantic-green)]'
                            : lastGrade === 'wrong'
                              ? 'text-[var(--semantic-red)]'
                              : 'text-[var(--semantic-amber)]'
                        }`}
                      >
                        {lastGrade === 'right' ? '已对' : lastGrade === 'wrong' ? '错题' : lastGrade === 'half' ? '半对' : '跳过'}
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </section>
        ) : (
          <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-5 space-y-4">
            {(detailTab === 'pages' ? scanPages : ansPages).map((pg, i) => (
              <img
                key={i}
                src={`${import.meta.env.BASE_URL}assets/${pg.url}`}
                alt={`第 ${i + 1} 页原卷`}
                loading="lazy"
                className="w-full rounded-[12px] border border-[var(--separator-hairline)] scan-page"
              />
            ))}
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)]">
          广州中考历年真题库
        </h1>
        <p className="text-sm text-[var(--label-secondary)] apple-numeric">
          共收录 {papers.length} 套 2017–2026 全科真题 · 支持逐题精练、原卷对照与限时整卷模考
        </p>
      </header>

      {/* 学科分段选择 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-[var(--surface-grouped)] overflow-x-auto max-w-full"
          role="tablist"
          aria-label="按学科筛选真题卷"
        >
          {SUBJECTS.map((s) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={s.key === subject}
              onClick={() => setSubject(s.key)}
              className={`px-3.5 py-1.5 rounded-[9px] text-sm font-medium transition-all whitespace-nowrap shrink-0 apple-focus ${
                s.key === subject
                  ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                  : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>

        <div className="text-xs text-[var(--label-secondary)] apple-numeric">
          {subMeta.name} · {filteredPapers.length} 套卷 · 已做 {subStats.covered} 题 · 正确率{' '}
          {subStats.total > 0 ? `${Math.round(subStats.accuracy * 100)}%` : '—'}
        </div>
      </div>

      {/* Grouped Inset List：试卷清单 */}
      <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
        {filteredPapers.map((p, idx) => {
          const covered = paperCoveredCount.get(p.id) ?? 0;
          const pct = p.count > 0 ? Math.min(100, Math.round((covered / p.count) * 100)) : 0;

          return (
            <div key={p.id}>
              {idx > 0 && <div className="ml-5 h-px bg-[var(--separator-hairline)]" />}
              <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[var(--surface-canvas)]/70 transition-colors">
                <button
                  type="button"
                  onClick={() => setOpenedPaperId(p.id)}
                  className="flex-1 min-w-0 text-left space-y-1 apple-focus rounded-[8px]"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[var(--label-tertiary)] shrink-0" />
                    <span className="text-[15px] font-semibold text-[var(--label-primary)]">
                      {p.year} 年广州中考{p.subjectName}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--label-secondary)] pl-6.5 apple-numeric">
                    {p.count} 题 · 满分 {p.fullScore} 分 · {p.durationMin} 分钟 · 已做 {covered}/{p.count}（{pct}%）
                    {p.incomplete ? ' · 部分收录' : p.withAnswer < p.count ? ` · ${p.count - p.withAnswer} 题缺详析` : ' · 解析齐全'}
                  </div>
                </button>

                <div className="flex items-center gap-2 pl-6.5 sm:pl-0 shrink-0">
                  <button
                    type="button"
                    onClick={async () => {
                      const full = await loadPaper(p.id);
                      onStartPaperPractice(full, 0);
                    }}
                    className="px-3.5 py-1.5 rounded-[8px] text-xs font-semibold text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] transition-colors whitespace-nowrap shrink-0 apple-focus"
                  >
                    逐题练
                  </button>
                  {!p.incomplete && p.count > 0 && (
                    <button
                      type="button"
                      onClick={async () => {
                        const full = await loadPaper(p.id);
                        onStartMockExam(full);
                      }}
                      className="px-3.5 py-1.5 rounded-[8px] text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 apple-focus"
                    >
                      限时模考
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
