import * as db from './db';
import { normalizePaper } from './questionNormalizer';
import type { LoadedQuestion, Paper, PaperMeta, QuestionMeta, Subject, TagCount } from './types';

let indexPromise: Promise<PaperMeta[]> | null = null;
let flatPromise: Promise<QuestionMeta[]> | null = null;
let tagsPromise: Promise<Record<string, TagCount[]>> | null = null;
const paperCache = new Map<string, Promise<Paper>>();

const BASE_URL = import.meta.env?.BASE_URL ?? '/';

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}data/${path}`);
  if (!res.ok) throw new Error(`无法加载题库数据：${path} (${res.status})`);
  return (await res.json()) as T;
}

export function loadIndex(): Promise<PaperMeta[]> {
  if (!indexPromise) {
    indexPromise = fetchJson<{ papers: PaperMeta[] }>('index.json').then((d) => d.papers);
  }
  return indexPromise;
}

export function loadQuestionsMeta(): Promise<QuestionMeta[]> {
  if (!flatPromise) {
    flatPromise = fetchJson<{ questions: QuestionMeta[] }>('questions.json').then((d) => d.questions);
  }
  return flatPromise;
}

export function loadTags(): Promise<Record<string, TagCount[]>> {
  if (!tagsPromise) {
    tagsPromise = fetchJson<Record<string, TagCount[]>>('tags.json');
  }
  return tagsPromise;
}

export function loadPaper(id: string): Promise<Paper> {
  let cached = paperCache.get(id);
  if (!cached) {
    cached = fetchJson<Paper>(`${id}.json`).then((paper) => normalizePaper(paper));
    paperCache.set(id, cached);
  }
  return cached;
}

export async function loadQuestionsByIds(ids: string[]): Promise<LoadedQuestion[]> {
  if (!ids.length) return [];
  const flat = await loadQuestionsMeta();
  const byId = new Map(flat.map((q) => [q.id, q]));
  const paperIds = [...new Set(ids.map((id) => byId.get(id)?.p).filter(Boolean) as string[])];

  const papers = new Map<string, Paper>();
  await Promise.all(
    paperIds.map(async (pid) => {
      try {
        papers.set(pid, await loadPaper(pid));
      } catch {
        // Skip unreadable paper gracefully
      }
    })
  );

  const result: LoadedQuestion[] = [];
  for (const id of ids) {
    const meta = byId.get(id);
    if (!meta) continue;
    const paper = papers.get(meta.p);
    if (!paper) continue;
    const q = paper.questions.find((item) => item.id === id);
    if (!q) continue;
    const context = q.contextId ? paper.contexts.find((c) => c.id === q.contextId) : undefined;
    result.push({ q, paper, context });
  }
  return result;
}

/**
 * 为闯关关卡智能挑题：优先从未做过和曾做错的真题里抽取，保证每关都有新收获
 */
export async function pickQuestionsForStage(
  subject: Subject,
  tag: string,
  count = 8,
  writeOnly = false
): Promise<LoadedQuestion[]> {
  const all = await loadQuestionsMeta();
  const pool = all.filter((q) => {
    if (q.s !== subject) return false;
    if (!q.g?.includes(tag)) return false;
    if (q.a === 0) return false;
    if (writeOnly && q.t === 'choice') return false;
    return true;
  });

  // 按优先级分桶：错题/半对 > 未做过 > 较久未复习
  const prioritized = [...pool].sort((a, b) => {
    const ca = db.getSrsCard(a.id);
    const cb = db.getSrsCard(b.id);
    const scoreOf = (c: ReturnType<typeof db.getSrsCard>) => {
      if (!c || c.seen === 0) return 1;
      if (c.last === 'wrong' || c.last === 'half') return 0;
      return 2 + (c.lastAt / 1e14);
    };
    const diff = scoreOf(ca) - scoreOf(cb);
    if (Math.abs(diff) > 0.0001) return diff;
    return b.y - a.y; // 同优先级下优先近年广州中考真题
  });

  const chosenIds = prioritized.slice(0, count).map((q) => q.id);
  return loadQuestionsByIds(chosenIds);
}

export async function pickRandomMixQuestions(count = 10): Promise<LoadedQuestion[]> {
  const all = await loadQuestionsMeta();
  const valid = all.filter((q) => q.a !== 0);
  const pool = [...valid];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return loadQuestionsByIds(pool.slice(0, count).map((q) => q.id));
}

export async function pickMixedWriteQuestions(
  targets: { subject: Subject; tag: string }[],
  limit = 10
): Promise<LoadedQuestion[]> {
  const all = await loadQuestionsMeta();
  const ids: string[] = [];
  for (const t of targets) {
    const pool = all
      .filter((q) => q.s === t.subject && q.g?.includes(t.tag) && q.a !== 0 && q.t !== 'choice' && !ids.includes(q.id))
      .sort((a, b) => b.y - a.y);
    ids.push(...pool.slice(0, 2).map((q) => q.id));
  }
  return loadQuestionsByIds(ids.slice(0, limit));
}
