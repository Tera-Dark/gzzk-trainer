import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Flame,
  PenTool,
  Play,
  RefreshCw,
  Shuffle,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import { ProgressRing } from '../components/ProgressRing';
import {
  buildSubjectCurriculum,
  computeDailyQuests,
  daysUntil,
  SUBJECTS,
  subjectInfo,
  WRITE_DRILL_TAGS,
} from '../lib/curriculum';
import * as db from '../lib/db';
import type { PaperMeta, QuestionMeta, Subject, TagCount, UserState } from '../lib/types';

interface LearningPathViewProps {
  store: UserState;
  selectedSubject: Subject;
  onSelectSubject: (s: Subject) => void;
  papers: PaperMeta[];
  questionsMeta: QuestionMeta[];
  tagsBySubject: Record<string, TagCount[]>;
  loading: boolean;
  onStartStage: (subject: Subject, tag: string, writeOnly?: boolean) => void;
  onStartReview: () => void;
  onStartRandomMix: () => void;
  onStartMixedWrite: () => void;
  onOpenPapers: (subject: Subject) => void;
}

const NODE_OFFSETS = [0, 36, 56, 28, -24, -52, -32, 0];

export function LearningPathView({
  store,
  selectedSubject,
  onSelectSubject,
  papers,
  questionsMeta,
  tagsBySubject,
  loading,
  onStartStage,
  onStartReview,
  onStartRandomMix,
  onStartMixedWrite,
  onOpenPapers,
}: LearningPathViewProps) {
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [showWriteDrawer, setShowWriteDrawer] = useState(false);

  const days = daysUntil(store.settings.examDate);
  const examYear = new Date(`${store.settings.examDate}T00:00:00`).getFullYear();
  const todayStats = db.getTodayStats();
  const xpToday = db.getXpToday();
  const dailyXpTarget = Math.max(40, store.settings.dailyGoal * 10);
  const dailyXpProgress = Math.min(1, xpToday / dailyXpTarget);
  const streakDays = db.getStreakDays();
  const levelInfo = db.getLevelInfo();
  const dueCount = db.getDueIds(50).length;

  const dailyQuests = useMemo(
    () => computeDailyQuests(store.attempts, store.settings.dailyGoal),
    [store.attempts, store.settings.dailyGoal]
  );

  const activeSubjectInfo = subjectInfo(selectedSubject);

  const units = useMemo(() => {
    const tags = tagsBySubject[selectedSubject] ?? [];
    return buildSubjectCurriculum(
      selectedSubject,
      tags,
      questionsMeta,
      store.cards,
      store.mastery
    );
  }, [selectedSubject, tagsBySubject, questionsMeta, store.cards, store.mastery]);

  const nextRecommendedNode = useMemo(() => {
    for (const u of units) {
      const found = u.nodes.find((n) => n.isNext);
      if (found) return found;
    }
    return units[0]?.nodes[0] ?? null;
  }, [units]);

  const subjectCoverage = useMemo(() => {
    const total = papers
      .filter((p) => p.subject === selectedSubject)
      .reduce((sum, p) => sum + p.count, 0);
    const st = db.getSubjectStats(selectedSubject);
    return { total, covered: st.covered, accuracy: st.accuracy, attempts: st.total };
  }, [papers, selectedSubject, store.cards, store.attempts]);

  const selectedNode = useMemo(() => {
    if (!activeNodeId) return nextRecommendedNode;
    for (const u of units) {
      const found = u.nodes.find((n) => n.id === activeNodeId);
      if (found) return found;
    }
    return nextRecommendedNode;
  }, [activeNodeId, nextRecommendedNode, units]);

  return (
    <div className="space-y-6">
      {/* 顶部焦点区：中考倒计时 + 今日 XP 环 + 一键进入当前主线 */}
      <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <ProgressRing
              progress={dailyXpProgress}
              size={76}
              strokeWidth={6}
              color="var(--accent)"
            >
              <div className="text-center leading-tight">
                <div className="text-sm font-bold text-[var(--label-primary)] apple-numeric">
                  {Math.round(dailyXpProgress * 100)}%
                </div>
                <div className="text-[10px] text-[var(--label-tertiary)]">今日环</div>
              </div>
            </ProgressRing>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[var(--label-secondary)] apple-numeric flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                <span>
                  距 {examYear} 年广州中考还有{' '}
                  <span className="font-semibold text-[var(--label-primary)]">{days} 天</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  Lv.{levelInfo.level}（{store.xpTotal} XP）
                </span>
              </div>
              <h1 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--label-primary)]">
                {nextRecommendedNode
                  ? `今日主线：${activeSubjectInfo.name} · ${nextRecommendedNode.tag}`
                  : '广州中考全科闯关路径'}
              </h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--label-secondary)] apple-numeric">
                <span>今日已练 {todayStats.count}/{store.settings.dailyGoal} 题</span>
                <span aria-hidden="true">·</span>
                <span>今日 +{xpToday} XP</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[var(--semantic-amber)]" />
                  连续 {streakDays} 天
                </span>
                <span aria-hidden="true">·</span>
                <span>待间隔复习 {dueCount} 题</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {dueCount > 0 && (
              <button
                type="button"
                onClick={onStartReview}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
              >
                <RefreshCw className="w-4 h-4 text-[var(--accent)]" />
                复习 {dueCount} 题
              </button>
            )}
            <button
              type="button"
              disabled={!nextRecommendedNode}
              onClick={() => {
                if (nextRecommendedNode) {
                  onStartStage(nextRecommendedNode.subject, nextRecommendedNode.tag);
                }
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 apple-focus"
            >
              <Play className="w-4 h-4 fill-current" />
              开始闯关（8 题）
            </button>
          </div>
        </div>
      </section>

      {/* 七科切换分段栏（移动端流畅横滑 + 44px 触控高度） */}
      <section aria-label="切换中考学科" className="flex items-center justify-between gap-3 flex-wrap">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-[var(--surface-grouped)] overflow-x-auto no-scrollbar snap-x max-w-full"
          role="tablist"
          aria-label="广州中考学科"
        >
          {SUBJECTS.map((sub) => {
            const active = sub.key === selectedSubject;
            return (
              <button
                key={sub.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onSelectSubject(sub.key);
                  setActiveNodeId(null);
                  setMobileSheetOpen(false);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-[9px] text-sm font-medium transition-all whitespace-nowrap shrink-0 snap-start active:scale-[0.98] apple-focus ${
                  active
                    ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                    : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
                }`}
              >
                {sub.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs text-[var(--label-secondary)] apple-numeric">
          <span>
            已覆盖 {subjectCoverage.covered} / {subjectCoverage.total} 道真题
          </span>
          <span aria-hidden="true">·</span>
          <span>
            正确率 {subjectCoverage.attempts > 0 ? `${Math.round(subjectCoverage.accuracy * 100)}%` : '—'}
          </span>
          <button
            type="button"
            onClick={() => onOpenPapers(selectedSubject)}
            className="text-[var(--accent)] font-medium hover:underline whitespace-nowrap shrink-0 apple-focus"
          >
            查看整卷真题
          </button>
        </div>
      </section>

      {/* 主体两列布局：左/中 闯关路径地图 + 右 关卡详情 & 今日任务 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* 左侧主路径：分层单元 + 蜿蜒节点 */}
        <div className="xl:col-span-8 space-y-6">
          {loading ? (
            <div className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-12 text-center text-sm text-[var(--label-secondary)]">
              正在载入广州中考 2017–2026 真题考点路径…
            </div>
          ) : units.length === 0 ? (
            <div className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-12 text-center text-sm text-[var(--label-secondary)]">
              该学科暂无考点分组，可直接进入真题试卷练习。
            </div>
          ) : (
            units.map((unit) => (
              <section
                key={unit.index}
                className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden"
              >
                {/* 单元页眉 */}
                <div className="px-5 sm:px-6 py-4 border-b border-[var(--separator-hairline)] flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--label-primary)]">{unit.title}</h2>
                    <p className="text-xs text-[var(--label-secondary)] mt-0.5">{unit.subtitle}</p>
                  </div>
                  <span className="text-xs font-medium text-[var(--label-tertiary)] apple-numeric shrink-0">
                    {unit.nodes.filter((n) => n.isCompleted).length} / {unit.nodes.length} 已满星
                  </span>
                </div>

                {/* 多邻国式蜿蜒节点路径 */}
                <div className="px-4 sm:px-6 py-7 sm:py-8">
                  <div className="relative max-w-md mx-auto flex flex-col items-center gap-6 sm:gap-7">
                    {/* 中心引导虚线脊柱（位于不透明节点卡片后方） */}
                    <div
                      aria-hidden="true"
                      className="absolute top-10 bottom-10 left-1/2 -translate-x-1/2 w-px border-l border-dashed border-[var(--separator-strong)] pointer-events-none"
                    />

                    {unit.nodes.map((node, nodeIdx) => {
                      const offsetX = NODE_OFFSETS[nodeIdx % NODE_OFFSETS.length];
                      const isSelected = selectedNode?.id === node.id;
                      const ringProgress = node.mastery / 5;
                      const nodeAccent = node.isCompleted
                        ? 'var(--semantic-green)'
                        : node.isNext
                          ? 'var(--accent)'
                          : activeSubjectInfo.color;

                      return (
                        <div
                          key={node.id}
                          className="relative z-10 flex flex-col items-center w-full sm:translate-x-[var(--node-x)]"
                          style={{ ['--node-x' as string]: `${offsetX}px` }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveNodeId(node.id);
                              setMobileSheetOpen(true);
                            }}
                            aria-label={`${node.tag}，${node.count} 题，掌握度 ${node.mastery}/5 星`}
                            style={
                              isSelected
                                ? {
                                    backgroundColor:
                                      'color-mix(in srgb, var(--accent) 11%, var(--surface-primary))',
                                  }
                                : undefined
                            }
                            className={`group flex items-center gap-4 px-4 py-3 rounded-[18px] active:scale-[0.98] transition-all duration-200 apple-focus ${
                              isSelected
                                ? 'ring-1 ring-[var(--accent)] shadow-[var(--shadow-control)]'
                                : 'bg-[var(--surface-primary)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)]'
                            }`}
                          >
                            <div className="relative">
                              <ProgressRing
                                progress={ringProgress}
                                size={60}
                                strokeWidth={4.5}
                                color={nodeAccent}
                              >
                                <div
                                  className={`w-11 h-11 rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
                                    node.isCompleted
                                      ? 'bg-[var(--semantic-green)] text-white'
                                      : node.isNext
                                        ? 'bg-[var(--accent)] text-white'
                                        : 'bg-[var(--surface-canvas)] text-[var(--label-primary)] border border-[var(--separator-hairline)]'
                                  }`}
                                >
                                  {node.isCompleted ? (
                                    <Check className="w-5 h-5 stroke-[2.5]" />
                                  ) : node.isNext ? (
                                    <Play className="w-4 h-4 fill-current ml-0.5" />
                                  ) : (
                                    <span className="text-xs font-semibold apple-numeric">
                                      {nodeIdx + 1}
                                    </span>
                                  )}
                                </div>
                              </ProgressRing>
                            </div>

                            <div className="text-left min-w-[152px] max-w-[210px]">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[15px] font-semibold text-[var(--label-primary)] truncate">
                                  {node.tag}
                                </span>
                              </div>
                              <div className="text-xs text-[var(--label-secondary)] mt-0.5 apple-numeric">
                                {node.count} 题 · 已做 {node.done}
                                {node.wrong > 0 ? ` · ${node.wrong} 错题` : ''}
                              </div>
                              <div className="flex items-center gap-0.5 mt-1" aria-hidden="true">
                                {[1, 2, 3, 4, 5].map((starIdx) => (
                                  <Star
                                    key={starIdx}
                                    className={`w-3 h-3 ${
                                      starIdx <= node.mastery
                                        ? 'text-[var(--semantic-amber)] fill-[var(--semantic-amber)]'
                                        : 'text-[var(--label-quaternary)]'
                                    }`}
                                  />
                                ))}
                                {node.isNext && (
                                  <span className="ml-1.5 text-[11px] font-semibold text-[var(--accent)]">
                                    推荐下一关
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            ))
          )}
        </div>

        {/* 右侧检查器列：当前选中关卡启动卡 + 今日任务 + 专项快捷入口 */}
        <aside className="xl:col-span-4 space-y-5 xl:sticky xl:top-6">
          {/* 当前选中关卡启动面板 */}
          {selectedNode && (
            <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-5 space-y-4">
              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--label-secondary)]">
                  {activeSubjectInfo.name} · 考点闯关
                </div>
                <h2 className="text-lg font-semibold text-[var(--label-primary)]">
                  {selectedNode.tag}
                </h2>
                <p className="text-xs text-[var(--label-secondary)] leading-relaxed">
                  每关精选 8 道广州真题，错题本轮末尾自动回炉。正确率达到 80% 即提升 1 星掌握度。
                </p>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[var(--separator-hairline)] py-3 rounded-[12px] bg-[var(--surface-canvas)] text-center">
                <div>
                  <div className="text-base font-semibold text-[var(--label-primary)] apple-numeric">
                    {selectedNode.count}
                  </div>
                  <div className="text-[11px] text-[var(--label-secondary)]">收录真题</div>
                </div>
                <div>
                  <div className="text-base font-semibold text-[var(--label-primary)] apple-numeric">
                    {selectedNode.done}
                  </div>
                  <div className="text-[11px] text-[var(--label-secondary)]">已练题数</div>
                </div>
                <div>
                  <div className="text-base font-semibold text-[var(--semantic-amber)] apple-numeric">
                    {selectedNode.mastery}/5
                  </div>
                  <div className="text-[11px] text-[var(--label-secondary)]">星级掌握</div>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => onStartStage(selectedNode.subject, selectedNode.tag, false)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[10px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors apple-focus"
                >
                  <Play className="w-4 h-4 fill-current" />
                  开始本关闯关
                </button>
                <button
                  type="button"
                  onClick={() => onStartStage(selectedNode.subject, selectedNode.tag, true)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-[10px] text-xs font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] transition-colors apple-focus"
                >
                  <PenTool className="w-3.5 h-3.5 text-[var(--label-secondary)]" />
                  仅练本考点主观/手写题
                </button>
              </div>
            </section>
          )}

          {/* 今日任务（真实联动今日作答数据） */}
          <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--separator-hairline)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--label-primary)]">今日任务</h2>
              <span className="text-xs text-[var(--label-secondary)] apple-numeric">
                {dailyQuests.filter((q) => q.completed).length} / {dailyQuests.length} 已达成
              </span>
            </div>
            <div>
              {dailyQuests.map((quest, qIdx) => {
                const pct = Math.min(100, Math.round((quest.current / quest.target) * 100));
                return (
                  <div key={quest.id}>
                    {qIdx > 0 && <div className="ml-5 h-px bg-[var(--separator-hairline)]" />}
                    <div className="px-5 py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[var(--label-primary)]">{quest.title}</span>
                        <span
                          className={`font-semibold apple-numeric ${
                            quest.completed ? 'text-[var(--semantic-green)]' : 'text-[var(--label-secondary)]'
                          }`}
                        >
                          {quest.completed ? '已达成' : `${quest.current}/${quest.target} ${quest.unit}`}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--surface-grouped)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            quest.completed ? 'bg-[var(--semantic-green)]' : 'bg-[var(--accent)]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 专项强化入口（手写默写 + 全科随机 10 题） */}
          <section className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--separator-hairline)]">
              <h2 className="text-sm font-semibold text-[var(--label-primary)]">专项热身</h2>
            </div>

            <button
              type="button"
              onClick={() => setShowWriteDrawer((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-canvas)] transition-colors apple-focus"
            >
              <div className="flex items-center gap-3 min-w-0">
                <PenTool className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--label-primary)]">手写与默写专项</div>
                  <div className="text-xs text-[var(--label-secondary)] truncate">
                    古诗文默写 · 语篇填词 · 化学方程式
                  </div>
                </div>
              </div>
              <ArrowRight className={`w-4 h-4 text-[var(--label-tertiary)] shrink-0 transition-transform ${showWriteDrawer ? 'rotate-90' : ''}`} />
            </button>

            {showWriteDrawer && (
              <div className="px-5 pb-4 pt-1 space-y-2 border-t border-[var(--separator-hairline)] bg-[var(--surface-secondary)]">
                {WRITE_DRILL_TAGS.map((item) => {
                  const sub = subjectInfo(item.subject);
                  return (
                    <button
                      key={`${item.subject}-${item.tag}`}
                      type="button"
                      onClick={() => onStartStage(item.subject, item.tag, true)}
                      className="w-full py-2 px-3 rounded-[10px] text-left hover:bg-[var(--surface-primary)] flex items-center justify-between gap-2 transition-colors apple-focus"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--label-primary)]">
                          {item.tag}
                          <span className="font-normal text-[var(--label-tertiary)]"> · {sub.name}</span>
                        </div>
                        <div className="text-[11px] text-[var(--label-secondary)] truncate">{item.hint}</div>
                      </div>
                      <span className="text-xs font-medium text-[var(--accent)] shrink-0">开始写</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={onStartMixedWrite}
                  className="w-full mt-1 py-2 px-3 rounded-[10px] text-xs font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] transition-colors apple-focus"
                >
                  混合抽 10 道默写与方程式
                </button>
              </div>
            )}

            <div className="ml-5 h-px bg-[var(--separator-hairline)]" />

            <button
              type="button"
              onClick={onStartRandomMix}
              className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-canvas)] transition-colors apple-focus"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Shuffle className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--label-primary)]">全科随机抽 10 题</div>
                  <div className="text-xs text-[var(--label-secondary)] truncate">
                    跨学科保持题感，快速拿 XP
                  </div>
                </div>
              </div>
              <Sparkles className="w-4 h-4 text-[var(--label-tertiary)] shrink-0" />
            </button>
          </section>
        </aside>
      </div>

      {/* 移动端 Cupertino Bottom Sheet 关卡启动抽屉（点击任意考点节点即从拇指区平滑弹出） */}
      {mobileSheetOpen && selectedNode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-stage-sheet-title"
          className="xl:hidden fixed inset-0 z-40 flex items-end bg-black/40 backdrop-blur-[2px]"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full rounded-t-[28px] bg-[var(--surface-primary)] border-t border-[var(--separator-hairline)] shadow-[var(--shadow-sheet)] px-5 pt-3 pb-6 space-y-4 safe-bottom"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--separator-strong)] mx-auto" />

            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-medium text-[var(--label-secondary)]">
                  {activeSubjectInfo.name} · 考点闯关
                </div>
                <h2
                  id="mobile-stage-sheet-title"
                  className="text-lg font-semibold text-[var(--label-primary)] truncate"
                >
                  {selectedNode.tag}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="关闭关卡面板"
                className="w-10 h-10 rounded-[10px] inline-flex items-center justify-center text-[var(--label-secondary)] hover:bg-[var(--surface-grouped)] shrink-0 apple-focus"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[var(--separator-hairline)] py-3 rounded-[14px] bg-[var(--surface-canvas)] text-center">
              <div>
                <div className="text-base font-semibold text-[var(--label-primary)] apple-numeric">
                  {selectedNode.count}
                </div>
                <div className="text-[11px] text-[var(--label-secondary)]">收录真题</div>
              </div>
              <div>
                <div className="text-base font-semibold text-[var(--label-primary)] apple-numeric">
                  {selectedNode.done}
                </div>
                <div className="text-[11px] text-[var(--label-secondary)]">已练题数</div>
              </div>
              <div>
                <div className="text-base font-semibold text-[var(--semantic-amber)] apple-numeric">
                  {selectedNode.mastery}/5
                </div>
                <div className="text-[11px] text-[var(--label-secondary)]">星级掌握</div>
              </div>
            </div>

            <p className="text-xs text-[var(--label-secondary)] leading-relaxed">
              每关精选 8 道广州真题，不限体力不限刷题量；错题本轮末尾自动回炉。
            </p>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onStartStage(selectedNode.subject, selectedNode.tag, false);
                }}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 py-3 px-4 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:scale-[0.98] transition-all apple-focus"
              >
                <Play className="w-4 h-4 fill-current" />
                开始本关闯关（8 题）
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSheetOpen(false);
                  onStartStage(selectedNode.subject, selectedNode.tag, true);
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-[12px] text-xs font-medium text-[var(--label-primary)] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] hover:border-[var(--separator-strong)] active:scale-[0.98] transition-all apple-focus"
              >
                <PenTool className="w-3.5 h-3.5 text-[var(--label-secondary)]" />
                仅练本考点主观/手写题
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
