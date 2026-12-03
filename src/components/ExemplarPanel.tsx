import { useState } from 'react';
import { AlertTriangle, BookOpen, CheckSquare, Sparkles, Square } from 'lucide-react';
import type { ExemplarPack } from '../lib/exemplars';

interface ExemplarPanelProps {
  pack: ExemplarPack;
  /** 是否默认显示「得分要点」Tab，用户可随时切换至范例 1 / 2 / 3 */
  defaultTab?: 'rubric' | number;
  /** 紧凑模式用于做题卡内部嵌入 */
  compact?: boolean;
}

export function ExemplarPanel({ pack, defaultTab = 'rubric', compact = false }: ExemplarPanelProps) {
  const [tab, setTab] = useState<'rubric' | number>(defaultTab);
  const [checkedPts, setCheckedPts] = useState<Record<number, boolean>>({});

  const togglePoint = (idx: number) => {
    setCheckedPts((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const checkedCount = Object.values(checkedPts).filter(Boolean).length;
  const activeExemplar = typeof tab === 'number' ? pack.exemplars[tab] : null;

  return (
    <div
      className={`rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden ${
        compact ? '' : 'shadow-[var(--shadow-card)]'
      }`}
    >
      {/* 顶部标题与考纲说明 */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--separator-hairline)] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span>{pack.label}</span>
          </div>
          <p className="text-xs text-[var(--label-secondary)] mt-0.5 leading-relaxed">
            {pack.promptSummary}
          </p>
        </div>
        <span className="text-[11px] font-medium text-[var(--label-tertiary)] apple-numeric shrink-0">
          建议篇幅：{pack.targetLength}
        </span>
      </div>

      {/* Apple 分段控制器：得分要点总结 + 范例 1 / 2 / 3 */}
      <div className="px-4 sm:px-5 pt-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-[10px] bg-[var(--surface-grouped)] overflow-x-auto no-scrollbar max-w-full"
          role="tablist"
          aria-label="切换得分要点与高分范例"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'rubric'}
            onClick={() => setTab('rubric')}
            className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-[8px] text-xs font-medium transition-all whitespace-nowrap shrink-0 apple-focus ${
              tab === 'rubric'
                ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
            }`}
          >
            <span className="sm:hidden">得分要点({checkedCount}/{pack.scoringPoints.length})</span>
            <span className="hidden sm:inline">得分要点总结（{checkedCount}/{pack.scoringPoints.length}）</span>
          </button>
          {pack.exemplars.map((ex, idx) => (
            <button
              key={ex.title}
              type="button"
              role="tab"
              aria-selected={tab === idx}
              onClick={() => setTab(idx)}
              className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-[8px] text-xs font-medium transition-all whitespace-nowrap shrink-0 apple-focus ${
                tab === idx
                  ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                  : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
              }`}
            >
              <span className="sm:hidden">范例 {idx + 1}</span>
              <span className="hidden sm:inline">高分范例 {idx + 1}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 内容区 */}
      <div className="p-4 sm:p-5">
        {tab === 'rubric' ? (
          <div className="space-y-4">
            <div className="text-xs text-[var(--label-secondary)]">
              对照下方中考阅卷采分点逐条勾选自查，确认自己覆盖了关键得分项：
            </div>

            <div className="rounded-[12px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] overflow-hidden">
              {pack.scoringPoints.map((pt, idx) => {
                const isChecked = !!checkedPts[idx];
                return (
                  <div key={pt.title}>
                    {idx > 0 && <div className="ml-4 h-px bg-[var(--separator-hairline)]" />}
                    <button
                      type="button"
                      onClick={() => togglePoint(idx)}
                      className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[var(--surface-primary)]/60 transition-colors apple-focus"
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-[var(--semantic-green)] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-[var(--label-tertiary)] shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              isChecked ? 'text-[var(--semantic-green)]' : 'text-[var(--label-primary)]'
                            }`}
                          >
                            {pt.title}
                          </span>
                          <span className="text-xs font-semibold text-[var(--accent)] apple-numeric">
                            {pt.weight}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--label-secondary)] leading-relaxed">{pt.detail}</p>
                        {pt.pitfall && (
                          <p className="text-[11px] text-[var(--semantic-amber)] leading-relaxed">
                            避坑：{pt.pitfall}
                          </p>
                        )}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>

            {pack.avoidList.length > 0 && (
              <div className="rounded-[12px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] px-4 py-3 space-y-1.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--label-primary)]">
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--semantic-amber)]" />
                  <span>考场高频失分提醒</span>
                </div>
                <ul className="space-y-1 text-xs text-[var(--label-secondary)] leading-relaxed list-disc pl-4">
                  {pack.avoidList.map((tip) => (
                    <li key={tip}>{tip}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : activeExemplar ? (
          <div className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-[15px] font-semibold text-[var(--label-primary)]">
                {activeExemplar.title}
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--label-secondary)] apple-numeric">
                <span>切入角度：{activeExemplar.angle}</span>
                <span aria-hidden="true">·</span>
                <span>{activeExemplar.wordCount}</span>
              </div>
            </div>

            <div className="rounded-[12px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] px-4 sm:px-5 py-4 text-[15px] leading-[1.85] text-[var(--label-primary)] whitespace-pre-line">
              {activeExemplar.content}
            </div>

            <div className="rounded-[12px] bg-[var(--accent-tint)] px-4 py-3 flex items-start gap-2.5 text-xs leading-relaxed text-[var(--label-primary)]">
              <BookOpen className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-[var(--accent)]">得分亮点点评：</span>
                {activeExemplar.commentary}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
