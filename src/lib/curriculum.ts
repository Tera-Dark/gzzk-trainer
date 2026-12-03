import type {
  AttemptRecord,
  Grade,
  Paper,
  Question,
  QuestionMeta,
  SrsCard,
  Subject,
  SubjectInfo,
  TagCount,
} from './types';

export const SUBJECTS: SubjectInfo[] = [
  { key: 'math', name: '数学', short: '数', color: '#0071E3', fullScore: 120, examMinutes: 120 },
  { key: 'chinese', name: '语文', short: '语', color: '#D70015', fullScore: 120, examMinutes: 120 },
  { key: 'english', name: '英语', short: '英', color: '#B25000', fullScore: 120, examMinutes: 100 },
  { key: 'physics', name: '物理', short: '物', color: '#6E56CF', fullScore: 100, examMinutes: 60 },
  { key: 'chemistry', name: '化学', short: '化', color: '#248A3D', fullScore: 90, examMinutes: 60 },
  { key: 'history', name: '历史', short: '史', color: '#8E5B24', fullScore: 90, examMinutes: 60 },
  { key: 'politics', name: '道德与法治', short: '道', color: '#BE185D', fullScore: 90, examMinutes: 60 },
];

export const WRITE_DRILL_TAGS: { subject: Subject; tag: string; hint: string }[] = [
  { subject: 'chinese', tag: '古诗文默写', hint: '一字不能错，默完立刻红蓝字对照' },
  { subject: 'chinese', tag: '文言翻译', hint: '落实关键词与特殊句式，写顺整句' },
  { subject: 'english', tag: '语篇填词', hint: '拼写、时态、单复数与词性变形' },
  { subject: 'english', tag: '完成句子', hint: '固定搭配、被动语态与宾语从句' },
  { subject: 'chemistry', tag: '化学方程式', hint: '配平系数、反应条件与气体沉淀符号' },
  { subject: 'chemistry', tag: '化学式与化合价', hint: '离子符号与常见物质化学式速写' },
];

export function subjectInfo(subject: Subject): SubjectInfo {
  return SUBJECTS.find((s) => s.key === subject) ?? SUBJECTS[0];
}

export function dateKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysUntil(examDate: string, nowTs: number = Date.now()): number {
  const target = new Date(`${examDate}T00:00:00`).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, Math.ceil((target - nowTs) / 86_400_000));
}

/** 计算等级信息：阶梯成长，低级轻快、高级稳健 */
export function computeLevelInfo(xpTotal: number): {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
} {
  let level = 1;
  let remaining = Math.max(0, Math.floor(xpTotal));
  while (true) {
    const need = 100 + (level - 1) * 40;
    if (remaining < need) {
      return {
        level,
        currentXp: remaining,
        nextLevelXp: need,
        progress: need > 0 ? remaining / need : 0,
      };
    }
    remaining -= need;
    level += 1;
  }
}

/** 计算单题 XP 奖励：首次作答 + 连击加成 */
export function computeQuestionXp(grade: Grade, isFirstAttempt: boolean, currentCombo: number): number {
  if (grade === 'skip') return 0;
  if (!isFirstAttempt) {
    return grade === 'right' || grade === 'half' ? 5 : 0;
  }
  if (grade === 'right') return 12 + Math.min(8, currentCombo * 2);
  if (grade === 'half') return 6;
  return 2;
}

/** SM-2 间隔重复算法更新单卡 */
export function updateSrsCard(
  prev: SrsCard | undefined,
  params: {
    grade: Grade;
    subject: Subject;
    paperId: string;
    tag?: string;
    now?: number;
  }
): SrsCard {
  const now = params.now ?? Date.now();
  const base: SrsCard = prev
    ? { ...prev }
    : {
        seen: 0,
        right: 0,
        wrong: 0,
        half: 0,
        last: params.grade,
        lastAt: now,
        ease: 2.5,
        interval: 0,
        reps: 0,
        due: now,
        subject: params.subject,
        paperId: params.paperId,
        tag: params.tag,
      };

  base.seen += 1;
  base.last = params.grade;
  base.lastAt = now;
  if (params.tag) base.tag = params.tag;

  const DAY = 86_400_000;
  if (params.grade === 'right') {
    base.right += 1;
    base.reps += 1;
    if (base.reps === 1) base.interval = 1;
    else if (base.reps === 2) base.interval = 3;
    else base.interval = Math.min(60, Math.round(base.interval * base.ease));
    base.ease = Math.min(2.8, Number((base.ease + 0.08).toFixed(2)));
    base.due = now + base.interval * DAY;
  } else if (params.grade === 'half') {
    base.half += 1;
    base.reps = Math.max(1, base.reps);
    base.interval = 1;
    base.ease = Math.max(1.5, Number((base.ease - 0.1).toFixed(2)));
    base.due = now + 12 * 3_600_000; // 12 小时后巩固
  } else if (params.grade === 'wrong') {
    base.wrong += 1;
    base.reps = 0;
    base.interval = 0;
    base.ease = Math.max(1.3, Number((base.ease - 0.2).toFixed(2)));
    base.due = now + 4 * 3_600_000; // 4 小时后回炉复习
  }

  return base;
}

/** 计算连续打卡天数（按日统计 XP 或做题记录） */
export function computeStreakDays(xpByDay: Record<string, number>, nowTs: number = Date.now()): number {
  let streak = 0;
  const cursor = new Date(nowTs);
  cursor.setHours(12, 0, 0, 0);

  // 今天还没练，允许从昨天起算连续天数（不会一早清零打击积极性）
  const todayStr = dateKey(cursor.getTime());
  if (!xpByDay[todayStr] || xpByDay[todayStr] <= 0) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = dateKey(cursor.getTime());
    if ((xpByDay[key] ?? 0) > 0) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export interface CurriculumNode {
  id: string;
  subject: Subject;
  tag: string;
  count: number;
  done: number;
  wrong: number;
  mastery: number; // 0..5
  unitIndex: number;
  isNext: boolean;
  isCompleted: boolean;
}

export interface CurriculumUnit {
  index: number;
  title: string;
  subtitle: string;
  nodes: CurriculumNode[];
}

/**
 * 将某学科真实中考考点按真题出现频次分层，构建多邻国风格闯关单元与节点路径
 */
export function buildSubjectCurriculum(
  subject: Subject,
  tags: TagCount[],
  allQuestions: QuestionMeta[],
  cards: Record<string, SrsCard>,
  masteryMap: Record<string, number>
): CurriculumUnit[] {
  const tagStats = new Map<string, { done: number; wrong: number }>();
  for (const q of allQuestions) {
    if (q.s !== subject) continue;
    const card = cards[q.id];
    if (!card?.seen) continue;
    for (const t of q.g ?? []) {
      const entry = tagStats.get(t) ?? { done: 0, wrong: 0 };
      entry.done += 1;
      if (card.last === 'wrong' || card.last === 'half') entry.wrong += 1;
      tagStats.set(t, entry);
    }
  }

  const sorted = [...tags].sort((a, b) => b.count - a.count);
  const core: TagCount[] = [];
  const advance: TagCount[] = [];
  const challenge: TagCount[] = [];

  for (const t of sorted) {
    if (t.count >= 15) core.push(t);
    else if (t.count >= 5) advance.push(t);
    else challenge.push(t);
  }

  // 仅当某学科没有任何 ≥15 题的高频考点时，取前若干高频考点作为第一单元
  if (core.length === 0 && sorted.length > 0) {
    const fallbackCore = sorted.slice(0, Math.min(4, sorted.length));
    const rest = sorted.slice(fallbackCore.length);
    advance.length = 0;
    challenge.length = 0;
    core.push(...fallbackCore);
    for (const item of rest) {
      if (item.count >= 4) advance.push(item);
      else challenge.push(item);
    }
  }

  const rawUnits: { title: string; subtitle: string; items: TagCount[] }[] = [
    {
      title: '第一单元 · 高频核心考点',
      subtitle: '历年广州中考必考支柱，优先拿满 5 星掌握度',
      items: core,
    },
    {
      title: '第二单元 · 专项进阶突破',
      subtitle: '拉分关键模块，强化解题节奏与规范作答',
      items: advance,
    },
    {
      title: '第三单元 · 拓展与零散考点',
      subtitle: '查漏补缺，堵住冷门失分点',
      items: challenge,
    },
  ].filter((u) => u.items.length > 0);

  let foundNext = false;
  return rawUnits.map((u, unitIndex) => {
    const nodes: CurriculumNode[] = u.items.map((t) => {
      const st = tagStats.get(t.name) ?? { done: 0, wrong: 0 };
      const mastery = Math.min(5, masteryMap[`${subject}|${t.name}`] ?? 0);
      const isCompleted = mastery >= 5;
      let isNext = false;
      if (!foundNext && !isCompleted) {
        isNext = true;
        foundNext = true;
      }
      return {
        id: `${subject}|${t.name}`,
        subject,
        tag: t.name,
        count: t.count,
        done: st.done,
        wrong: st.wrong,
        mastery,
        unitIndex,
        isNext,
        isCompleted,
      };
    });
    return {
      index: unitIndex,
      title: u.title,
      subtitle: u.subtitle,
      nodes,
    };
  });
}

export interface DailyQuest {
  id: string;
  title: string;
  current: number;
  target: number;
  unit: string;
  xpBonus: number;
  completed: boolean;
}

/** 基于今日真实作答计算 3 个每日任务进度 */
export function computeDailyQuests(
  attempts: AttemptRecord[],
  dailyGoal: number,
  nowTs: number = Date.now()
): DailyQuest[] {
  const today = dateKey(nowTs);
  const todayAttempts = attempts.filter((a) => dateKey(a.ts) === today && a.g !== 'skip');
  const totalCount = todayAttempts.length;
  const rightCount = todayAttempts.filter((a) => a.g === 'right').length;

  // 计算今日最长连对
  let bestStreak = 0;
  let cur = 0;
  for (const a of todayAttempts) {
    if (a.g === 'right') {
      cur += 1;
      if (cur > bestStreak) bestStreak = cur;
    } else {
      cur = 0;
    }
  }

  const targetCount = Math.max(5, dailyGoal);
  const targetRight = Math.max(3, Math.round(targetCount * 0.6));
  const targetCombo = 3;

  return [
    {
      id: 'daily-count',
      title: `完成 ${targetCount} 道中考真题`,
      current: Math.min(totalCount, targetCount),
      target: targetCount,
      unit: '题',
      xpBonus: 30,
      completed: totalCount >= targetCount,
    },
    {
      id: 'daily-accuracy',
      title: `准确攻克 ${targetRight} 道题`,
      current: Math.min(rightCount, targetRight),
      target: targetRight,
      unit: '题',
      xpBonus: 25,
      completed: rightCount >= targetRight,
    },
    {
      id: 'daily-combo',
      title: `单日达成 ${targetCombo} 连对`,
      current: Math.min(bestStreak, targetCombo),
      target: targetCombo,
      unit: '连击',
      xpBonus: 20,
      completed: bestStreak >= targetCombo,
    },
  ];
}

/** 模拟考试自动估分：客观题按标答计分，主观题按学生自评计分，按原卷满分折算 */
export function estimateExamScore(
  paper: Paper,
  grades: Record<string, Grade>
): {
  score: number;
  total: number;
  rightCount: number;
  halfCount: number;
  wrongCount: number;
  unansweredCount: number;
} {
  let rightCount = 0;
  let halfCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;

  const totalQs = paper.questions.length;
  if (totalQs === 0) {
    return { score: 0, total: paper.fullScore, rightCount: 0, halfCount: 0, wrongCount: 0, unansweredCount: 0 };
  }

  // 计算每题权重：若原卷有分值则按分值，否则按客观题3分、主观题按剩余均分
  const weights = computeQuestionWeights(paper.questions, paper.fullScore);
  let earned = 0;

  paper.questions.forEach((q, idx) => {
    const g = grades[q.id];
    const w = weights[idx];
    if (g === 'right') {
      rightCount += 1;
      earned += w;
    } else if (g === 'half') {
      halfCount += 1;
      earned += w * 0.5;
    } else if (g === 'wrong') {
      wrongCount += 1;
    } else {
      unansweredCount += 1;
    }
  });

  return {
    score: Math.round(earned * 2) / 2,
    total: paper.fullScore,
    rightCount,
    halfCount,
    wrongCount,
    unansweredCount,
  };
}

function computeQuestionWeights(questions: Question[], fullScore: number): number[] {
  const knownSum = questions.reduce((sum, q) => sum + (q.score ?? 0), 0);
  const unknownCount = questions.filter((q) => !q.score).length;

  if (unknownCount === 0 && knownSum > 0) {
    const ratio = fullScore / knownSum;
    return questions.map((q) => (q.score ?? 0) * ratio);
  }

  const remaining = Math.max(0, fullScore - knownSum);
  const unknownChoice = questions.filter((q) => !q.score && q.type === 'choice').length;
  const unknownOpen = unknownCount - unknownChoice;

  // 选择题默认 3 分，剩余分值均分给非选择题
  const defaultChoiceWeight = unknownChoice > 0 && remaining >= unknownChoice * 3 ? 3 : remaining / Math.max(1, unknownCount);
  const openRemaining = Math.max(0, remaining - unknownChoice * defaultChoiceWeight);
  const openWeight = unknownOpen > 0 ? openRemaining / unknownOpen : defaultChoiceWeight;

  return questions.map((q) => {
    if (q.score && q.score > 0) return q.score;
    return q.type === 'choice' ? defaultChoiceWeight : openWeight;
  });
}
