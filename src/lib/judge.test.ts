import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanRef, diffMark, judge, normalize, splitBlanks } from './judge';

test('normalize strips punctuation, spaces, fullwidth chars, and markdown noise', () => {
  assert.equal(normalize('ＡＢＣ，１２３！'), 'abc123');
  assert.equal(normalize('① 落红不是无情物，化作春泥更护花。'), '落红不是无情物化作春泥更护花');
});

test('cleanRef strips standard Chinese exam answer prefixes', () => {
  assert.equal(cleanRef('参考答案：水落石出'), '水落石出');
  assert.equal(cleanRef('示例一：坚持绿色发展'), '坚持绿色发展');
});

test('judge marks exact and near-exact Chinese dictation as right', () => {
  const res = judge('海内存知己，天涯若比邻。', '参考答案：海内存知己，天涯若比邻');
  assert.equal(res.verdict, 'right');
  assert.equal(res.sim, 1);
  assert.equal(res.missing, 0);
  assert.equal(res.extra, 0);
});

test('judge identifies missing and extra characters with diffMark', () => {
  const diff = diffMark('化作春泥护花', '化作春泥更护花');
  assert.equal(diff.matched, 6);
  assert.ok(diff.refHtml.includes('diff-lack'));

  const res = judge('化作春泥护花', '化作春泥更护花');
  assert.equal(res.verdict, 'half');
  assert.equal(res.missing, 1);
});

test('judge handles multi-blank ordered comparison and falls back to manual on blank mismatch', () => {
  assert.deepEqual(splitBlanks('①沉淀 ②过滤 ③蒸馏'), ['沉淀', '过滤', '蒸馏']);

  const ok = judge('①沉淀 ②过滤 ③蒸馏', '①沉淀 ②过滤 ③蒸馏');
  assert.equal(ok.verdict, 'right');
  assert.equal(ok.blanks?.length, 3);

  const mismatch = judge('沉淀 过滤', '①沉淀 ②过滤 ③蒸馏');
  assert.equal(mismatch.verdict, 'manual');
});

test('judge routes image or LaTeX answers to manual self-evaluation', () => {
  assert.equal(judge('x=2', '$x = 2$').verdict, 'manual');
  assert.equal(judge('图', '<img src="papers/math-2025/a.webp" />').verdict, 'manual');
});
