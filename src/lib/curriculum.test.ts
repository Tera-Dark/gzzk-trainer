import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSubjectCurriculum,
  computeDailyQuests,
  computeLevelInfo,
  computeQuestionXp,
  computeStreakDays,
  dateKey,
  estimateExamScore,
  updateSrsCard,
} from './curriculum';
import type { AttemptRecord, Paper, QuestionMeta, TagCount } from './types';

test('computeLevelInfo scales cleanly across levels', () => {
  assert.equal(computeLevelInfo(0).level, 1);
  assert.equal(computeLevelInfo(99).level, 1);
  assert.equal(computeLevelInfo(100).level, 2);
  assert.equal(computeLevelInfo(100).currentXp, 0);
  assert.equal(computeLevelInfo(240).level, 3);
});

test('computeQuestionXp rewards combo streaks on first attempt and caps bonus', () => {
  assert.equal(computeQuestionXp('right', true, 0), 12);
  assert.equal(computeQuestionXp('right', true, 2), 16);
  assert.equal(computeQuestionXp('right', true, 10), 20);
  assert.equal(computeQuestionXp('right', false, 5), 5);
  assert.equal(computeQuestionXp('wrong', true, 3), 2);
  assert.equal(computeQuestionXp('skip', true, 0), 0);
});

test('updateSrsCard schedules longer intervals on right and resets on wrong', () => {
  const t0 = 1_700_000_000_000;
  const c1 = updateSrsCard(undefined, { grade: 'right', subject: 'math', paperId: 'math-2025', now: t0 });
  assert.equal(c1.reps, 1);
  assert.equal(c1.interval, 1);
  assert.ok(c1.due > t0);

  const c2 = updateSrsCard(c1, { grade: 'right', subject: 'math', paperId: 'math-2025', now: t0 + 86_400_000 });
  assert.equal(c2.reps, 2);
  assert.equal(c2.interval, 3);

  const c3 = updateSrsCard(c2, { grade: 'wrong', subject: 'math', paperId: 'math-2025', now: t0 + 2 * 86_400_000 });
  assert.equal(c3.reps, 0);
  assert.equal(c3.interval, 0);
  assert.equal(c3.wrong, 1);
});

test('computeStreakDays counts consecutive days including yesterday grace period', () => {
  const now = new Date('2026-05-10T10:00:00').getTime();
  const d0 = dateKey(now);
  const d1 = dateKey(now - 86_400_000);
  const d2 = dateKey(now - 2 * 86_400_000);

  assert.equal(computeStreakDays({ [d0]: 40, [d1]: 20, [d2]: 15 }, now), 3);
  assert.equal(computeStreakDays({ [d1]: 20, [d2]: 15 }, now), 2);
  assert.equal(computeStreakDays({ [d2]: 15 }, now), 0);
});

test('buildSubjectCurriculum stratifies tags into units and marks next incomplete node', () => {
  const tags: TagCount[] = [
    { name: '酸碱盐', count: 96 },
    { name: '化学方程式', count: 31 },
    { name: '溶液与溶解度', count: 10 },
    { name: '物质推断', count: 2 },
  ];
  const meta: QuestionMeta[] = [
    { id: 'c1', p: 'chemistry-2025', s: 'chemistry', y: 2025, no: 1, t: 'choice', a: 1, g: ['酸碱盐'] },
  ];
  const units = buildSubjectCurriculum('chemistry', tags, meta, {}, { 'chemistry|酸碱盐': 5 });
  assert.equal(units.length, 3);
  assert.equal(units[0].nodes[0].isCompleted, true);
  assert.equal(units[0].nodes[1].isNext, true);
  assert.equal(units[1].nodes[0].isNext, false);
});

test('computeDailyQuests calculates count, accuracy, and combo quests accurately', () => {
  const now = new Date('2026-05-10T15:00:00').getTime();
  const attempts: AttemptRecord[] = [
    { id: 'q1', s: 'math', p: 'math-2025', g: 'right', m: 'path', ms: 5000, ts: now - 3000 },
    { id: 'q2', s: 'math', p: 'math-2025', g: 'right', m: 'path', ms: 5000, ts: now - 2000 },
    { id: 'q3', s: 'math', p: 'math-2025', g: 'right', m: 'path', ms: 5000, ts: now - 1000 },
    { id: 'q4', s: 'math', p: 'math-2025', g: 'wrong', m: 'path', ms: 5000, ts: now },
  ];
  const quests = computeDailyQuests(attempts, 5, now);
  assert.equal(quests[0].current, 4);
  assert.equal(quests[0].completed, false);
  assert.equal(quests[1].current, 3);
  assert.equal(quests[1].completed, true);
  assert.equal(quests[2].current, 3);
  assert.equal(quests[2].completed, true);
});

test('estimateExamScore calculates objective and subjective weighted score', () => {
  const paper: Paper = {
    id: 'chemistry-2025',
    subject: 'chemistry',
    subjectCn: '化学',
    subjectName: '化学',
    color: '#248A3D',
    year: 2025,
    title: '2025年广州中考化学',
    fullScore: 90,
    durationMin: 60,
    contexts: [],
    questions: [
      { id: 'q1', no: 1, type: 'choice', score: 30, stem: 'a', options: [] },
      { id: 'q2', no: 2, type: 'choice', score: 30, stem: 'b', options: [] },
      { id: 'q3', no: 3, type: 'open', score: 30, stem: 'c', options: [] },
    ],
  };
  const result = estimateExamScore(paper, { q1: 'right', q2: 'wrong', q3: 'half' });
  assert.equal(result.score, 45);
  assert.equal(result.rightCount, 1);
  assert.equal(result.halfCount, 1);
  assert.equal(result.wrongCount, 1);
});
