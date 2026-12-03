import { useEffect, useMemo, useState } from 'react';
import { Bookmark, Check, Play, RefreshCw, Undo2 } from 'lucide-react';
import { MarkdownContent } from '../components/MarkdownContent';
import { SUBJECTS, subjectInfo } from '../lib/curriculum';
import { loadQuestionsByIds } from '../lib/data';
import * as db from '../lib/db';
import { previewText } from '../lib/md';
import type { LoadedQuestion, SrsCard, Subject, UserState } from '../lib/types';

interface ReviewMistakesViewProps {
  store: UserState;
  onStartQuizIds: (title: string, subtitle: string, ids: string[], mode: 'review' | 'mistakes') => void;
}

export function ReviewMistakesView({ store, onStartQuizIds }: ReviewMistakesViewProps) {
  const [tab, setTab] = useState<'review' | 'mistakes' | 'bookmarks'>('mistakes');
  const [subjectFilter, setSubjectFilter] = useState<Subject | 'all'>('all');
  const [loadedItems, setLoadedItems] = useState<LoadedQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{ qid: string; prevCard: SrsCard } | null>(null);

  const dueIds = useMemo(() => db.getDueIds(40), [store.cards]);
  const mistakeIds = useMemo(
    () => db.getMistakeIds(subjectFilter === 'all' ? undefined : subjectFilter),
    [store.cards, subjectFilter]
  );
  const bookmarkIds = useMemo(() => db.getBookmarkIds(), [store.bookmarks]);

  const activeIds = tab === 'review' ? dueIds : tab === 'mistakes' ? mistakeIds : bookmarkIds;

  useEffect(() => {
    let alive = true;
    if (activeIds.length === 0) {
      setLoadedItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    loadQuestionsByIds(activeIds.slice(0, 40)).then((items) => {
      if (alive) {
        setLoadedItems(items);
        setLoading(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [activeIds]);

  const filteredLoaded = useMemo(() => {
    if (subjectFilter === 'all') return loadedItems;
    return loadedItems.filter((it) => it.paper.subject === subjectFilter);
  }, [loadedItems, subjectFilter]);

  const handleResolveMistake = (qid: string) => {
    const prev = db.markMistakeResolved(qid);
    if (prev) {
      setUndoToast({ qid, prevCard: prev });
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)]">
            复习舱与错题本
          </h1>
          <p className="text-sm text-[var(--label-secondary)] apple-numeric">
            待间隔复习 {dueIds.length} 题 · 未消灭错题 {mistakeIds.length} 题 · 已收藏 {bookmarkIds.length} 题
          </p>
        </div>

        {activeIds.length > 0 && (
          <button
            type="button"
            onClick={() =>
              onStartQuizIds(
                tab === 'review' ? '间隔重复复习' : tab === 'mistakes' ? '错题消灭专场' : '收藏精选重练',
                `共 ${Math.min(12, activeIds.length)} 道真题`,
                activeIds.slice(0, 12),
                tab === 'review' ? 'review' : 'mistakes'
              )
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[10px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors whitespace-nowrap shrink-0 apple-focus"
          >
            {tab === 'review' ? <RefreshCw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            {tab === 'review'
              ? `开始间隔复习（${Math.min(12, activeIds.length)} 题）`
              : tab === 'mistakes'
                ? `一键重练错题（${Math.min(12, activeIds.length)} 题）`
                : `重练收藏题（${Math.min(12, activeIds.length)} 题）`}
          </button>
        )}
      </header>

      {/* 分段切换 + 学科筛选 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-[var(--surface-grouped)]" role="tablist">
          {(
            [
              { id: 'mistakes', label: `错题本（${db.getMistakeIds().length}）` },
              { id: 'review', label: `待复习（${dueIds.length}）` },
              { id: 'bookmarks', label: `收藏夹（${bookmarkIds.length}）` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-[9px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 apple-focus ${
                tab === t.id
                  ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                  : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          aria-label="按学科筛选错题"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value as Subject | 'all')}
          className="px-3 py-1.5 rounded-[8px] text-xs font-medium bg-[var(--surface-primary)] border border-[var(--separator-hairline)] text-[var(--label-primary)] apple-focus"
        >
          <option value="all">全部学科</option>
          {SUBJECTS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* 可撤销内联提示条（符合 Cupertino 用 Undo 替代破坏性弹窗） */}
      {undoToast && (
        <div className="rounded-[12px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span className="text-[var(--label-primary)]">已将该题标记为掌握并移出错题本。</span>
          <button
            type="button"
            onClick={() => {
              db.restoreCard(undoToast.qid, undoToast.prevCard);
              setUndoToast(null);
            }}
            className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 apple-focus"
          >
            <Undo2 className="w-3.5 h-3.5" />
            撤销
          </button>
        </div>
      )}

      {/* 内容列表 */}
      {loading ? (
        <div className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-12 text-center text-sm text-[var(--label-secondary)]">
          正在整理题目…
        </div>
      ) : filteredLoaded.length === 0 ? (
        <div className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-12 text-center space-y-2">
          <div className="text-base font-semibold text-[var(--label-primary)]">
            {tab === 'mistakes'
              ? '当前没有待消灭的错题'
              : tab === 'review'
                ? '今天到期的间隔复习已全部清空'
                : '收藏夹还是空的'}
          </div>
          <p className="text-xs text-[var(--label-secondary)] max-w-md mx-auto leading-relaxed">
            {tab === 'mistakes'
              ? '在闯关路径或真题模考中做错的题目会自动进入这里，方便集中复盘。'
              : tab === 'review'
                ? '系统基于 SM-2 记忆曲线安排回炉时间，做题后到期的题目会自动出现在此。'
                : '做题时点击右上角书签图标，即可把高价值压轴题收入收藏夹。'}
          </p>
        </div>
      ) : (
        <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
          {filteredLoaded.map((item, idx) => {
            const sub = subjectInfo(item.paper.subject);
            const card = store.cards[item.q.id];
            const isOpen = expandedId === item.q.id;
            return (
              <div key={item.q.id}>
                {idx > 0 && <div className="ml-5 h-px bg-[var(--separator-hairline)]" />}
                <div className="px-5 py-4 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : item.q.id)}
                      className="flex-1 min-w-0 text-left space-y-1 apple-focus rounded-[8px]"
                    >
                      <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                        <span className="font-semibold" style={{ color: sub.color }}>
                          {item.paper.year} {sub.name}
                        </span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>第 {item.q.no} 题</span>
                        {item.q.tags?.[0] && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>{item.q.tags[0]}</span>
                          </>
                        )}
                        {card && (
                          <>
                            <span className="mx-1.5" aria-hidden="true">·</span>
                            <span>错 {card.wrong} 次</span>
                          </>
                        )}
                      </div>
                      <div className="text-sm font-medium text-[var(--label-primary)] leading-relaxed">
                        {previewText(item.q.stem, 78)}
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {tab === 'mistakes' && (
                        <button
                          type="button"
                          onClick={() => handleResolveMistake(item.q.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-[var(--semantic-green)] hover:bg-[var(--semantic-green-tint)] transition-colors whitespace-nowrap shrink-0 apple-focus"
                        >
                          <Check className="w-3.5 h-3.5" />
                          已掌握
                        </button>
                      )}
                      {tab === 'bookmarks' && (
                        <button
                          type="button"
                          onClick={() => db.toggleBookmark(item.q.id)}
                          aria-label="取消收藏"
                          className="p-1.5 rounded-[8px] text-[var(--accent)] hover:bg-[var(--accent-tint)] apple-focus"
                        >
                          <Bookmark className="w-4 h-4 fill-current" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onStartQuizIds(
                            `${item.paper.year} ${sub.name} 第 ${item.q.no} 题`,
                            '单题重练',
                            [item.q.id],
                            'mistakes'
                          )
                        }
                        className="px-3 py-1.5 rounded-[8px] text-xs font-semibold text-[var(--accent)] bg-[var(--accent-tint)] hover:opacity-90 whitespace-nowrap shrink-0 apple-focus"
                      >
                        重练
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="rounded-[12px] bg-[var(--surface-canvas)] p-4 space-y-3 border border-[var(--separator-hairline)]">
                      <MarkdownContent src={item.q.stemHtml || item.q.stem} />
                      {(item.q.answerHtml || item.q.answer) && (
                        <div className="pt-2 border-t border-[var(--separator-hairline)] space-y-1">
                          <div className="text-xs font-semibold text-[var(--label-tertiary)]">标准答案</div>
                          <MarkdownContent src={item.q.answerHtml || item.q.answer || ''} />
                        </div>
                      )}
                      {(item.q.analysisHtml || item.q.analysis) && (
                        <div className="pt-2 border-t border-[var(--separator-hairline)] space-y-1">
                          <div className="text-xs font-semibold text-[var(--label-tertiary)]">解析要点</div>
                          <MarkdownContent src={item.q.analysisHtml || item.q.analysis || ''} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
