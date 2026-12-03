import {
  computeLevelInfo,
  computeStreakDays,
  dateKey,
  updateSrsCard,
} from './curriculum';
import type {
  ExamRecord,
  Grade,
  PracticeMode,
  SrsCard,
  Subject,
  UserSettings,
  UserState,
} from './types';

const STORAGE_KEY = 'suikao.gzzk.v2';

function defaultExamDate(): string {
  const now = new Date();
  const year = now.getMonth() >= 6 ? now.getFullYear() + 1 : now.getFullYear();
  return `${year}-06-20`;
}

function createInitialState(): UserState {
  return {
    version: 2,
    cards: {},
    attempts: [],
    bookmarks: {},
    mastery: {},
    xpTotal: 0,
    xpByDay: {},
    exams: [],
    lastVisited: null,
    settings: {
      examDate: defaultExamDate(),
      dailyGoal: 12,
      theme: 'light',
      quickChoiceSubmit: false,
      pomodoroEnabled: true,
      pomodoroFocusMin: 40,
      pomodoroBreakMin: 15,
      autoCheckUpdate: true,
      customUpdateMirror: '',
    },
  };
}

let state: UserState = loadState();
const listeners = new Set<() => void>();

function loadState(): UserState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<UserState>;
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      settings: {
        ...base.settings,
        ...(parsed.settings ?? {}),
      },
      cards: parsed.cards ?? {},
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      bookmarks: parsed.bookmarks ?? {},
      mastery: parsed.mastery ?? {},
      xpByDay: parsed.xpByDay ?? {},
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
    };
  } catch {
    return createInitialState();
  }
}

function persist() {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }
  listeners.forEach((fn) => fn());
}

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState(): UserState {
  return state;
}

export function getSettings(): UserSettings {
  return state.settings;
}

export function updateSettings(patch: Partial<UserSettings>) {
  state = {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
    },
  };
  persist();
}

export function getSrsCard(qid: string): SrsCard | undefined {
  return state.cards[qid];
}

export function recordAttempt(
  qid: string,
  subject: Subject,
  paperId: string,
  grade: Grade,
  mode: PracticeMode,
  ms: number,
  tag?: string
) {
  const now = Date.now();
  const nextCard = updateSrsCard(state.cards[qid], {
    grade,
    subject,
    paperId,
    tag,
    now,
  });

  const attempts = [
    ...state.attempts,
    { id: qid, s: subject, p: paperId, g: grade, m: mode, ms: Math.min(ms, 600_000), ts: now, tag },
  ].slice(-4000);

  state = {
    ...state,
    cards: {
      ...state.cards,
      [qid]: nextCard,
    },
    attempts,
    lastVisited: { pid: paperId, qid, ts: now },
  };
  persist();
}

export function restoreAfterUndo(snapshot: {
  qid: string;
  prevCard: SrsCard | undefined;
  xpTotalBefore: number;
  dayXpBefore: number;
}) {
  const today = dateKey();
  const nextCards = { ...state.cards };
  if (snapshot.prevCard) nextCards[snapshot.qid] = snapshot.prevCard;
  else delete nextCards[snapshot.qid];

  const nextAttempts = [...state.attempts];
  for (let i = nextAttempts.length - 1; i >= 0; i--) {
    if (nextAttempts[i].id === snapshot.qid) {
      nextAttempts.splice(i, 1);
      break;
    }
  }

  state = {
    ...state,
    cards: nextCards,
    attempts: nextAttempts,
    xpTotal: snapshot.xpTotalBefore,
    xpByDay: {
      ...state.xpByDay,
      [today]: snapshot.dayXpBefore,
    },
  };
  persist();
}

export function addXp(amount: number) {
  if (amount <= 0) return;
  const today = dateKey();
  state = {
    ...state,
    xpTotal: state.xpTotal + amount,
    xpByDay: {
      ...state.xpByDay,
      [today]: (state.xpByDay[today] ?? 0) + amount,
    },
  };
  persist();
}

export function bumpMastery(nodeKey: string) {
  const cur = state.mastery[nodeKey] ?? 0;
  if (cur >= 5) return;
  state = {
    ...state,
    mastery: {
      ...state.mastery,
      [nodeKey]: cur + 1,
    },
  };
  persist();
}

export function toggleBookmark(qid: string): boolean {
  const next = { ...state.bookmarks };
  let active = false;
  if (next[qid]) {
    delete next[qid];
  } else {
    next[qid] = Date.now();
    active = true;
  }
  state = { ...state, bookmarks: next };
  persist();
  return active;
}

export function markMistakeResolved(qid: string): SrsCard | undefined {
  const prev = state.cards[qid];
  if (!prev) return undefined;
  const resolved: SrsCard = {
    ...prev,
    last: 'right',
    right: prev.right + 1,
    reps: Math.max(2, prev.reps + 1),
    interval: Math.max(4, prev.interval || 4),
    due: Date.now() + 4 * 86_400_000,
    lastAt: Date.now(),
  };
  state = {
    ...state,
    cards: {
      ...state.cards,
      [qid]: resolved,
    },
  };
  persist();
  return prev;
}

export function restoreCard(qid: string, card: SrsCard) {
  state = {
    ...state,
    cards: {
      ...state.cards,
      [qid]: card,
    },
  };
  persist();
}

export function saveExamRecord(record: ExamRecord) {
  state = {
    ...state,
    exams: [...state.exams, record].slice(-120),
  };
  persist();
}

export function getXpToday(): number {
  return state.xpByDay[dateKey()] ?? 0;
}

export function getStreakDays(): number {
  return computeStreakDays(state.xpByDay);
}

export function getLevelInfo() {
  return computeLevelInfo(state.xpTotal);
}

export function getTodayStats(): { count: number; right: number; wrong: number; half: number } {
  const today = dateKey();
  let count = 0;
  let right = 0;
  let wrong = 0;
  let half = 0;
  for (const a of state.attempts) {
    if (dateKey(a.ts) !== today || a.g === 'skip') continue;
    count += 1;
    if (a.g === 'right') right += 1;
    else if (a.g === 'wrong') wrong += 1;
    else if (a.g === 'half') half += 1;
  }
  return { count, right, wrong, half };
}

export function getDueIds(limit = 20): string[] {
  const now = Date.now();
  return Object.entries(state.cards)
    .filter(([, c]) => c.seen > 0 && c.due <= now)
    .sort((a, b) => a[1].due - b[1].due)
    .slice(0, limit)
    .map(([id]) => id);
}

export function getMistakeIds(subject?: Subject): string[] {
  return Object.entries(state.cards)
    .filter(([, c]) => (c.last === 'wrong' || c.last === 'half') && (!subject || c.subject === subject))
    .sort((a, b) => b[1].lastAt - a[1].lastAt)
    .map(([id]) => id);
}

export function getBookmarkIds(): string[] {
  return Object.entries(state.bookmarks)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

export function getSubjectStats(subject: Subject): {
  covered: number;
  total: number;
  right: number;
  wrong: number;
  accuracy: number;
} {
  let covered = 0;
  for (const card of Object.values(state.cards)) {
    if (card.subject === subject && card.seen > 0) covered += 1;
  }
  let total = 0;
  let right = 0;
  let wrong = 0;
  for (const a of state.attempts) {
    if (a.s !== subject || a.g === 'skip') continue;
    total += 1;
    if (a.g === 'right') right += 1;
    else if (a.g === 'wrong') wrong += 1;
  }
  return { covered, total, right, wrong, accuracy: total > 0 ? right / total : 0 };
}

export function getWeakTags(limit = 8): { subject: Subject; tag: string; wrongRate: number; attempts: number }[] {
  const map = new Map<string, { subject: Subject; tag: string; total: number; bad: number }>();
  for (const a of state.attempts) {
    if (!a.tag || a.g === 'skip') continue;
    const key = `${a.s}|${a.tag}`;
    const entry = map.get(key) ?? { subject: a.s, tag: a.tag, total: 0, bad: 0 };
    entry.total += 1;
    if (a.g === 'wrong' || a.g === 'half') entry.bad += 1;
    map.set(key, entry);
  }
  return [...map.values()]
    .filter((x) => x.total >= 2 && x.bad > 0)
    .map((x) => ({ subject: x.subject, tag: x.tag, wrongRate: x.bad / x.total, attempts: x.total }))
    .sort((a, b) => b.wrongRate - a.wrongRate || b.attempts - a.attempts)
    .slice(0, limit);
}

export function exportBackupJson(): string {
  return JSON.stringify(state, null, 2);
}

export function importBackupJson(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as Partial<UserState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.cards) return false;
    const base = createInitialState();
    state = {
      ...base,
      ...parsed,
      settings: {
        ...base.settings,
        ...(parsed.settings ?? {}),
      },
    };
    persist();
    return true;
  } catch {
    return false;
  }
}

export function resetAllData() {
  const prevSettings = state.settings;
  state = {
    ...createInitialState(),
    settings: prevSettings,
  };
  persist();
}
