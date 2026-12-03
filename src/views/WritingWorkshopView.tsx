import { useMemo, useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';
import { ExemplarPanel } from '../components/ExemplarPanel';
import { MarkdownContent } from '../components/MarkdownContent';
import { getWorkshopExemplarPacks } from '../lib/exemplars';
import { WRITING_DOCS } from '../lib/writing';

export function WritingWorkshopView() {
  const [docId, setDocId] = useState(WRITING_DOCS[0].id);
  const [activeSecId, setActiveSecId] = useState(WRITING_DOCS[0].sections[0].id);
  const [selectedPackId, setSelectedPackId] = useState<string | null>(null);

  const doc = WRITING_DOCS.find((d) => d.id === docId) ?? WRITING_DOCS[0];
  const exemplarPacks = useMemo(() => getWorkshopExemplarPacks(doc.subject), [doc.subject]);
  const activePack = useMemo(
    () => exemplarPacks.find((p) => p.id === selectedPackId) ?? exemplarPacks[0] ?? null,
    [exemplarPacks, selectedPackId]
  );

  const handleSelectDoc = (id: string) => {
    const next = WRITING_DOCS.find((d) => d.id === id) ?? WRITING_DOCS[0];
    setDocId(next.id);
    setActiveSecId(next.sections[0].id);
    setSelectedPackId(null);
  };

  const scrollToSection = (sid: string) => {
    setActiveSecId(sid);
    const el = document.getElementById(`writing-sec-${sid}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--label-primary)]">
          高分写作与小论文工坊
        </h1>
        <p className="text-sm text-[var(--label-secondary)]">
          覆盖广州中考语文十年真题作文、历史观点论述大题、道法开放探究与英语书面表达，每题配备 2–3 篇不同视角高分范例与采分要点总结。
        </p>
      </header>

      {/* 四学科分段切换 */}
      <div
        className="inline-flex items-center gap-1 p-1 rounded-[12px] bg-[var(--surface-grouped)] overflow-x-auto no-scrollbar max-w-full"
        role="tablist"
        aria-label="选择写作学科指南"
      >
        {WRITING_DOCS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === doc.id}
            onClick={() => handleSelectDoc(item.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-[9px] text-sm font-medium transition-all whitespace-nowrap shrink-0 apple-focus ${
              item.id === doc.id
                ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
            }`}
          >
            {item.title}
          </button>
        ))}
      </div>

      {/* Mode C Reading 布局：左侧舒适阅读与真题范例库 + 右侧章节目录 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-9 space-y-5">
          {/* 精选真题高分范例与得分要点库（每题 2-3 篇） */}
          {activePack && (
            <section
              id="writing-sec-exemplars"
              className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-5 sm:p-6 space-y-4 scroll-mt-20"
            >
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent)]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>历年真题高分范例与得分要点库（每题 2–3 篇）</span>
                </div>
                <h2 className="text-lg font-semibold tracking-tight text-[var(--label-primary)]">
                  {doc.title} · 考场对标范例
                </h2>
              </div>

              {exemplarPacks.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {exemplarPacks.map((pack) => {
                    const selected = pack.id === activePack.id;
                    const shortTitle = pack.label
                      .replace('广州中考语文作文 · 50 分', '')
                      .replace('广州中考语文作文 · 60 分', '')
                      .replace('广州中考历史开放论述 · ', '')
                      .trim();
                    const chipLabel =
                      pack.subject === 'chinese'
                        ? `${shortTitle} ${pack.promptSummary.match(/《[^》]+》/)?.[0] ?? ''}`.trim()
                        : shortTitle;
                    return (
                      <button
                        key={pack.id}
                        type="button"
                        onClick={() => setSelectedPackId(pack.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-[10px] text-xs font-medium transition-colors text-left apple-focus ${
                          selected
                            ? 'bg-[var(--accent)] text-white'
                            : 'bg-[var(--surface-canvas)] border border-[var(--separator-hairline)] text-[var(--label-primary)] hover:border-[var(--separator-strong)]'
                        }`}
                      >
                        {chipLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              <ExemplarPanel key={activePack.id} pack={activePack} defaultTab={0} compact />
            </section>
          )}

          {doc.sections.map((sec, idx) => (
            <article
              key={sec.id}
              id={`writing-sec-${sec.id}`}
              className="rounded-[20px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] p-6 sm:p-8 scroll-mt-20"
            >
              <div className="max-w-[68ch] space-y-4">
                <div className="space-y-1 pb-3 border-b border-[var(--separator-hairline)]">
                  <div className="text-xs font-medium text-[var(--label-tertiary)] apple-numeric">
                    0{idx + 1}. {doc.title}
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight text-[var(--label-primary)]">
                    {sec.title}
                  </h2>
                </div>
                <MarkdownContent src={sec.md} />
              </div>
            </article>
          ))}
        </div>

        <aside className="xl:col-span-3 xl:sticky xl:top-6 rounded-[16px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--separator-hairline)] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--accent)]" />
            <span className="text-xs font-semibold text-[var(--label-primary)]">本篇目录</span>
          </div>
          <nav className="p-2 space-y-0.5" aria-label="写作章节目录">
            {activePack && (
              <button
                type="button"
                onClick={() => scrollToSection('exemplars')}
                className={`w-full text-left px-3 py-2 rounded-[8px] text-xs font-medium transition-colors apple-focus ${
                  activeSecId === 'exemplars'
                    ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                    : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-canvas)]'
                }`}
              >
                ★ 真题高分范例库（{exemplarPacks.length} 套）
              </button>
            )}
            {doc.sections.map((sec, idx) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => scrollToSection(sec.id)}
                className={`w-full text-left px-3 py-2 rounded-[8px] text-xs font-medium transition-colors apple-focus ${
                  activeSecId === sec.id
                    ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                    : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)] hover:bg-[var(--surface-canvas)]'
                }`}
              >
                {idx + 1}. {sec.title}
              </button>
            ))}
          </nav>
        </aside>
      </div>
    </div>
  );
}
