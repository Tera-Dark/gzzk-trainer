import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, ChevronUp, Keyboard, PenTool, Timer } from 'lucide-react';
import { getExemplarPack } from '../lib/exemplars';
import { cleanRef, judge, needsManual } from '../lib/judge';
import type { Grade, InputMethod, Paper, Question } from '../lib/types';
import { ExemplarPanel } from './ExemplarPanel';
import { HandwritingPad } from './HandwritingPad';
import { MarkdownContent } from './MarkdownContent';

interface AnswerInputProps {
  q: Question;
  paper?: Paper;
  defaultMethod?: InputMethod;
  onGrade: (grade: Grade) => void;
}

const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'];

function formatStopwatch(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function countDraftUnits(text: string, isEnglish: boolean): { count: number; unit: string } {
  const trimmed = text.trim();
  if (!trimmed) return { count: 0, unit: isEnglish ? '词' : '字' };
  if (isEnglish) {
    const words = trimmed.split(/\s+/).filter(Boolean).length;
    return { count: words, unit: '词' };
  }
  const chars = trimmed.replace(/\s+/g, '').length;
  return { count: chars, unit: '字' };
}

export function AnswerInput({ q, paper, defaultMethod = 'type', onGrade }: AnswerInputProps) {
  const [method, setMethod] = useState<InputMethod>(defaultMethod);
  const [text, setText] = useState('');
  const [checked, setChecked] = useState(false);
  const [hasInk, setHasInk] = useState(false);
  const [showRef, setShowRef] = useState(false);
  const [showExemplars, setShowExemplars] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const exemplarPack = useMemo(() => getExemplarPack(q, paper), [q, paper]);
  const refClean = useMemo(() => cleanRef(q.answer || ''), [q.answer]);
  const isManualOnly = useMemo(
    () => !!exemplarPack || !refClean || needsManual(q.answerHtml || q.answer || ''),
    [exemplarPack, q.answerHtml, q.answer, refClean]
  );

  const hasTextAnswer = Boolean((q.answerHtml || q.answer || '').trim());
  const hasAnalysis = Boolean((q.analysisHtml || q.analysis || '').trim());
  const draftUnits = useMemo(
    () => countDraftUnits(text, paper?.subject === 'english'),
    [text, paper?.subject]
  );

  useEffect(() => {
    setMethod(defaultMethod);
    setText('');
    setChecked(false);
    setHasInk(false);
    setShowRef(false);
    setShowExemplars(false);
    setSeconds(0);
  }, [q.id, defaultMethod]);

  useEffect(() => {
    if (method !== 'pen' || showRef) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [method, showRef, q.id]);

  const result = useMemo(() => {
    if (!checked) return null;
    if (exemplarPack) {
      return {
        verdict: 'manual' as const,
        sim: 0,
        userHtml: '',
        refHtml: '',
        missing: 0,
        extra: 0,
      };
    }
    return judge(text, q.answerHtml || q.answer || '');
  }, [checked, exemplarPack, text, q.answerHtml, q.answer]);

  /** 渲染自评对照块：优先标准答案，缺失时自动回退显示名师解析，避免学生卡住无内容可对照 */
  const renderReferenceContent = () => (
    <div className="space-y-3">
      {hasTextAnswer ? (
        <div className="space-y-1">
          <div className="text-xs font-medium text-[var(--label-tertiary)]">参考答案</div>
          <MarkdownContent src={q.answerHtml || q.answer || ''} />
        </div>
      ) : hasAnalysis ? (
        <div className="space-y-1">
          <div className="text-xs font-medium text-[var(--label-tertiary)]">参考解析与得分思路</div>
          <MarkdownContent src={q.analysisHtml || q.analysis || ''} />
        </div>
      ) : exemplarPack ? (
        <p className="text-xs text-[var(--label-secondary)] leading-relaxed">
          本题为开放性写作/论述题，请对照下方「得分要点总结」与 {exemplarPack.exemplars.length} 篇高分范例完成自评。
        </p>
      ) : (
        <p className="text-xs text-[var(--label-secondary)] leading-relaxed">
          本题原卷暂未收录文字版标准答案，请结合课本知识点与解题规范完成自评，或点击底部「跳过」继续下一题。
        </p>
      )}

      {exemplarPack && <ExemplarPanel pack={exemplarPack} compact />}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--label-secondary)]">作答方式</span>
        <div
          className="inline-flex items-center gap-0.5 rounded-[10px] p-0.5 bg-[var(--surface-grouped)]"
          role="tablist"
          aria-label="非选择题作答方式"
        >
          {(
            [
              { id: 'type', label: exemplarPack ? '输入提纲/正文' : '打字比对', Icon: Keyboard },
              { id: 'write', label: '屏幕手写', Icon: PenTool },
              { id: 'pen', label: '纸笔计时', Icon: Timer },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={method === id}
              onClick={() => {
                setMethod(id);
                setChecked(false);
                setShowRef(false);
              }}
              className={`min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] transition-colors whitespace-nowrap shrink-0 apple-focus ${
                method === id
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

      {/* 写作/历史道法开放大题专属：随时可一键展开「得分要点与 2-3 篇高分范例」 */}
      {exemplarPack && !checked && !showRef && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowExemplars((v) => !v)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-[12px] bg-[var(--accent-tint)] text-[var(--accent)] text-xs font-semibold flex items-center justify-between gap-2 hover:opacity-90 transition-opacity apple-focus"
          >
            <span className="inline-flex items-center gap-2 text-left">
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>
                {showExemplars
                  ? '收起高分写作范例与得分要点'
                  : `查看本题得分要点与 ${exemplarPack.exemplars.length} 篇高分范例参考`}
              </span>
            </span>
            {showExemplars ? <ChevronUp className="w-4 h-4 shrink-0" /> : <ChevronDown className="w-4 h-4 shrink-0" />}
          </button>

          {showExemplars && <ExemplarPanel pack={exemplarPack} compact />}
        </div>
      )}

      {method === 'type' && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (checked) setChecked(false);
              }}
              rows={exemplarPack ? 6 : refClean.length > 48 ? 4 : 3}
              placeholder={
                exemplarPack
                  ? `可先在此写下你的观点、提纲或完整正文（建议 ${exemplarPack.targetLength}），完成后对照得分要点与高分范例自评`
                  : isManualOnly
                    ? '在此键入你的解题思路或答案要点，完成后点击下方按钮对照标准解析自评'
                    : '键入你的答案（多空可用空格或换行隔开）'
              }
              className="w-full rounded-[12px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] px-4 py-3 text-[15px] leading-relaxed text-[var(--label-primary)] placeholder:text-[var(--label-tertiary)] resize-y apple-focus"
            />
            {exemplarPack && (
              <div className="flex items-center justify-between text-[11px] text-[var(--label-tertiary)] apple-numeric px-0.5">
                <span>已输入 {draftUnits.count} {draftUnits.unit}</span>
                <span>建议篇幅：{exemplarPack.targetLength}</span>
              </div>
            )}
          </div>

          {!checked ? (
            <button
              type="button"
              disabled={!text.trim()}
              onClick={() => setChecked(true)}
              className="w-full min-h-[46px] py-2.5 px-5 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 active:scale-[0.99] transition-all apple-focus"
            >
              {exemplarPack ? '写好了，对照得分要点与范例自评' : '提交并核对答案'}
            </button>
          ) : (
            result && (
              <div className="rounded-[14px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-semibold text-[var(--label-primary)]">
                    {result.verdict === 'manual'
                      ? exemplarPack
                        ? '请勾选得分要点并对照范例自评'
                        : '请对照参考答案自评'
                      : result.verdict === 'right'
                        ? '与参考答案高度吻合'
                        : result.verdict === 'half'
                          ? '部分吻合，注意增漏字词'
                          : '存在明显偏差，请核对要点'}
                  </span>
                  {result.verdict !== 'manual' && (
                    <span className="text-xs font-medium text-[var(--label-secondary)] apple-numeric">
                      吻合度 {Math.round(result.sim * 100)}%
                    </span>
                  )}
                </div>

                {result.blanks ? (
                  <div className="rounded-[10px] overflow-hidden bg-[var(--surface-primary)] border border-[var(--separator-hairline)]">
                    {result.blanks.map((b, idx) => (
                      <div key={b.i}>
                        {idx > 0 && <div className="ml-4 h-px bg-[var(--separator-hairline)]" />}
                        <div className="grid grid-cols-[24px_1fr_1fr_auto] items-center gap-3 px-3.5 py-2.5 text-sm">
                          <span className="text-xs text-[var(--label-tertiary)] apple-numeric">
                            {CIRCLED[b.i] ?? `${b.i + 1}.`}
                          </span>
                          <span className="text-[var(--label-primary)]">{b.user || '（未填）'}</span>
                          <span className="text-[var(--label-secondary)]">{b.ref}</span>
                          <span
                            className={`text-xs font-semibold ${
                              b.verdict === 'right'
                                ? 'text-[var(--semantic-green)]'
                                : b.verdict === 'half'
                                  ? 'text-[var(--semantic-amber)]'
                                  : 'text-[var(--semantic-red)]'
                            }`}
                          >
                            {b.verdict === 'right' ? '正确' : b.verdict === 'half' ? '半对' : '有误'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : result.verdict !== 'manual' ? (
                  <div className="space-y-2 text-sm">
                    <div className="flex items-baseline gap-3">
                      <span className="text-xs font-medium text-[var(--label-tertiary)] shrink-0 w-12">你的作答</span>
                      <div
                        className="text-[var(--label-primary)] leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: result.userHtml || '（空白）' }}
                      />
                    </div>
                    <div className="flex items-baseline gap-3">
                      <span className="text-xs font-medium text-[var(--label-tertiary)] shrink-0 w-12">参考答案</span>
                      <div
                        className="text-[var(--label-primary)] leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: result.refHtml }}
                      />
                    </div>
                    <p className="text-xs text-[var(--label-tertiary)]">
                      删除线为多写/错字，下划线红字为漏掉的字。
                    </p>
                  </div>
                ) : (
                  renderReferenceContent()
                )}

                <SelfGradeBar suggested={result.verdict === 'manual' ? undefined : result.verdict} onGrade={onGrade} />
              </div>
            )
          )}
        </div>
      )}

      {method === 'write' && (
        <div className="space-y-3">
          <HandwritingPad resetKey={q.id} rows={refClean.length > 60 ? 5 : 4} onChange={setHasInk} />
          {!showRef ? (
            <button
              type="button"
              disabled={!hasInk}
              onClick={() => setShowRef(true)}
              className="w-full min-h-[46px] py-2.5 px-5 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] disabled:opacity-40 active:scale-[0.99] transition-all apple-focus"
            >
              写完了，对照参考答案
            </button>
          ) : (
            <div className="rounded-[14px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] p-4 space-y-3.5">
              {renderReferenceContent()}
              <SelfGradeBar onGrade={onGrade} />
            </div>
          )}
        </div>
      )}

      {method === 'pen' && (
        <div className="space-y-3">
          {!showRef ? (
            <div className="rounded-[14px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] p-5 text-center space-y-3">
              <div className="text-3xl font-semibold tracking-tight text-[var(--label-primary)] font-mono apple-numeric">
                {formatStopwatch(seconds)}
              </div>
              <p className="text-xs text-[var(--label-secondary)] max-w-md mx-auto leading-relaxed">
                {exemplarPack
                  ? `建议在作文本或草稿纸上完成审题提纲与正文（目标篇幅：${exemplarPack.targetLength}），保持考场纸笔手感。`
                  : `在草稿纸或错题本上完整书写解题步骤，保持中考纸笔手感。${
                      refClean.length > 0 ? ` 参考答案约 ${Math.max(1, Math.round(refClean.length / 22))} 行。` : ''
                    }`}
              </p>
              <button
                type="button"
                onClick={() => setShowRef(true)}
                className="min-h-[46px] inline-flex items-center justify-center gap-1.5 py-2.5 px-6 rounded-[12px] text-sm font-semibold text-white bg-[var(--accent)] hover:bg-[var(--accent-hover)] active:scale-[0.99] transition-all apple-focus"
              >
                <Check className="w-4 h-4" />
                {exemplarPack ? '我已写完，对照得分要点与范例' : '我已写完，核对答案'}
              </button>
            </div>
          ) : (
            <div className="rounded-[14px] bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] p-4 space-y-3.5">
              <div className="text-xs text-[var(--label-secondary)] apple-numeric">
                纸笔作答用时 {formatStopwatch(seconds)} · 请对照下方内容完成自评
              </div>
              {renderReferenceContent()}
              <SelfGradeBar onGrade={onGrade} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SelfGradeBar({
  suggested,
  onGrade,
}: {
  suggested?: 'right' | 'half' | 'wrong';
  onGrade: (g: Grade) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--separator-hairline)]">
      <span className="text-xs font-medium text-[var(--label-secondary)]">确认自评结果</span>
      <div className="flex items-center gap-2">
        {(
          [
            { g: 'right', label: '答对了', color: 'var(--semantic-green)' },
            { g: 'half', label: '半对', color: 'var(--semantic-amber)' },
            { g: 'wrong', label: '没做对', color: 'var(--semantic-red)' },
          ] as const
        ).map((item) => {
          const isSuggested = suggested === item.g;
          return (
            <button
              key={item.g}
              type="button"
              onClick={() => onGrade(item.g)}
              style={isSuggested ? { borderColor: item.color, color: item.color } : undefined}
              className={`min-h-[40px] px-4 py-1.5 rounded-[10px] text-xs font-semibold border active:scale-[0.97] transition-all whitespace-nowrap shrink-0 apple-focus ${
                isSuggested
                  ? 'bg-[var(--surface-primary)]'
                  : 'bg-[var(--surface-primary)] border-[var(--separator-hairline)] text-[var(--label-primary)] hover:border-[var(--separator-strong)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
