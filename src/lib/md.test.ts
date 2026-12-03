import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMarkdown, repairHeaderlessTables } from './md';

test('repairHeaderlessTables promotes first row of multi-row headerless pandoc tables to valid GFM', () => {
  const raw = [
    '下列物质的性质和用途表述没有直接联系的是（　　）',
    '',
    '|:----:|:----:|:----:|',
    '| 选项 | 性质 | 用途 |',
    '| A | 活性炭有吸附性 | 脱色制白糖 |',
  ].join('\n');

  const fixed = repairHeaderlessTables(raw);
  const html = renderMarkdown(raw);
  assert.ok(fixed.includes('| 选项 | 性质 | 用途 |\n|:----:|:----:|:----:|'));
  assert.ok(html.includes('<thead>'));
  assert.ok(!html.includes('|:----:'));
});

test('repairHeaderlessTables converts single-row image tables into clean horizontal table cells', () => {
  const raw = [
    '器物是文化的重要载体。',
    '',
    '|:---|:---|',
    '| <img src="papers/chemistry-2026/a.webp" /> | <img src="papers/chemistry-2026/b.webp" /> |',
  ].join('\n');

  const html = renderMarkdown(raw);
  assert.ok(html.includes('<tbody><tr>'));
  assert.ok(html.includes('/assets/papers/chemistry-2026/a.webp'));
  assert.ok(!html.includes('|:---'));
});
