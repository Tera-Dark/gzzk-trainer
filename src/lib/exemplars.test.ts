import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getExemplarPack, getWorkshopExemplarPacks } from './exemplars';
import { normalizePaper } from './questionNormalizer';
import type { Paper } from './types';

test('all 10 years of Guangzhou Zhongkao Chinese essays (2017-2026) receive 2-3 exemplars and scoring rubric', () => {
  const dataDir = path.resolve(process.cwd(), 'public/data');
  const essayIds = [
    'chinese-2026-q08',
    'chinese-2025-q20',
    'chinese-2024-q20',
    'chinese-2023-q20',
    'chinese-2022-q12',
    'chinese-2021-q22',
    'chinese-2020-q25',
    'chinese-2019-q23',
    'chinese-2018-q15',
    'chinese-2017-q13',
  ];

  for (const id of essayIds) {
    const pid = id.split('-q')[0];
    const paper = normalizePaper(
      JSON.parse(fs.readFileSync(path.join(dataDir, `${pid}.json`), 'utf8')) as Paper
    );
    const q = paper.questions.find((item) => item.id === id);
    assert.ok(q, `Question ${id} should exist`);
    const pack = getExemplarPack(q, paper);
    assert.ok(pack, `Exemplar pack should exist for ${id}`);
    assert.ok(pack.exemplars.length >= 2 && pack.exemplars.length <= 3, `${id} should have 2-3 exemplars`);
    assert.ok(pack.scoringPoints.length >= 3, `${id} should have scoring rubric points`);
  }
});

test('all Guangzhou Zhongkao History open-ended subjective questions receive 3 curated exemplars and rubric', () => {
  const dataDir = path.resolve(process.cwd(), 'public/data');
  const historyFiles = fs
    .readdirSync(dataDir)
    .filter((f) => f.startsWith('history-') && f.endsWith('.json'));

  let matched = 0;
  for (const file of historyFiles) {
    const paper = normalizePaper(JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8')) as Paper);
    for (const q of paper.questions) {
      if (q.type === 'choice') continue;
      const pack = getExemplarPack(q, paper);
      assert.ok(pack, `History non-choice question ${q.id} should match an exemplar pack`);
      assert.equal(pack.exemplars.length, 3, `${q.id} should provide 3 exemplar angles`);
      assert.ok(pack.scoringPoints.length >= 3);
      matched++;
    }
  }
  assert.ok(matched >= 20, `Expected at least 20 history open-ended questions, got ${matched}`);
});

test('workshop exemplar packs cover chinese, history, politics, and english', () => {
  assert.equal(getWorkshopExemplarPacks('chinese').length, 10);
  assert.equal(getWorkshopExemplarPacks('history').length, 4);
  assert.equal(getWorkshopExemplarPacks('politics').length, 1);
  assert.equal(getWorkshopExemplarPacks('english').length, 1);
});
