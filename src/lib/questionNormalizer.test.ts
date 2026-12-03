import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  extractInlineOptions,
  extractMultiAnswerKey,
  normalizePaper,
} from './questionNormalizer';
import type { Paper } from './types';

test('extractInlineOptions cleanly separates inline A-D choices including pandoc numbering glitches', () => {
  const stem =
    '犯罪的法律标志是（) A．违反刑事法律 <!-- --> 2. 具有主观恶意 C．造成严重后果 D．法官独立裁决';
  const res = extractInlineOptions(stem);
  assert.ok(res);
  assert.equal(res.cleanStem, '犯罪的法律标志是（)');
  assert.equal(res.options.length, 4);
  assert.equal(res.options[0].k, 'A');
  assert.equal(res.options[1].k, 'B');
  assert.equal(res.options[1].md, '具有主观恶意');
  assert.equal(res.options[3].k, 'D');
});

test('extractMultiAnswerKey parses multi-choice answer strings accurately', () => {
  assert.equal(extractMultiAnswerKey('（1）AD'), 'AD');
  assert.equal(extractMultiAnswerKey('（1）B；D（2）在乎山水之间也'), 'BD');
  assert.equal(extractMultiAnswerKey('(1). （1）B (2). D (3). （2）杨花'), 'BD');
});

test('normalizePaper fixes all real anomalies across all 66 Guangzhou Zhongkao papers (1,675 questions)', () => {
  const dataDir = path.resolve(process.cwd(), 'public/data');
  const idx = JSON.parse(fs.readFileSync(path.join(dataDir, 'index.json'), 'utf8')) as {
    papers: { id: string }[];
  };

  let totalQuestions = 0;
  let emptyStemsWithContext = 0;
  let misclassifiedChoicesLeft = 0;

  for (const meta of idx.papers) {
    const raw = JSON.parse(fs.readFileSync(path.join(dataDir, `${meta.id}.json`), 'utf8')) as Paper;
    const norm = normalizePaper(raw);

    for (const q of norm.questions) {
      totalQuestions++;
      if (!q.stem.trim() && q.contextId) emptyStemsWithContext++;

      const looksLikeHasABCD =
        /(?:^|[\s）)])A[.．、\s<]/.test(q.stem) &&
        /(?:^|[\s）)])B[.．、\s<]|<!--\s*-->\s*2\./.test(q.stem) &&
        /(?:^|[\s）)])C[.．、\s<]/.test(q.stem);
      if (q.type !== 'choice' && /^[A-D]$/i.test((q.answer || '').trim()) && looksLikeHasABCD) {
        misclassifiedChoicesLeft++;
      }

      if (q.id === 'chinese-2018-q15') {
        assert.ok(!q.stem.includes('2600字以上'), '2600字以上 typo should be repaired');
        assert.equal(q.answer, '');
        assert.equal(q.type, 'long');
      }
      if (q.id === 'english-2019-q63') {
        assert.ok(!q.stem.includes('答案：'), 'Leaked answer should be stripped from stem');
        assert.equal(q.answer, 'whether he can');
      }
      if (q.id === 'history-2024-q14' || q.id === 'politics-2025-q03' || q.id === 'math-2025-q02') {
        assert.equal(q.type, 'choice', `${q.id} should be promoted to choice`);
        assert.ok(q.options.length === 4, `${q.id} should have 4 tappable options`);
        assert.ok(/^[A-D]$/.test(q.answerKey || ''), `${q.id} should have valid answerKey`);
      }
      if (q.id === 'chinese-2019-q07') {
        assert.equal(q.multi, true);
        assert.equal(q.answerKey, 'AD');
      }
      if (q.id === 'chemistry-2025-q18') {
        assert.equal(q.type, 'long', 'Composite multi-part chemistry question should be long');
      }
    }
  }

  assert.equal(totalQuestions, 1675);
  assert.equal(emptyStemsWithContext, 0, 'No context question should have an empty stem');
  assert.equal(misclassifiedChoicesLeft, 0, 'No misclassified choice questions should remain');
});
