import { looksMultiChoice } from './md';
import type { OptionItem, Paper, Question } from './types';

const LETTER_ORDER = ['A', 'B', 'C', 'D', 'E', 'F'];

/**
 * 尝试从题干中拆分出被错误混入 stem 的 A/B/C/D 选项
 * 仅在结构清晰且不会截断 HTML 标签时进行拆分；否则返回 null 由上层采用「保留题干 + 快捷选项按钮」方案。
 */
export function extractInlineOptions(stem: string): { cleanStem: string; options: OptionItem[] } | null {
  if (!stem || /<table|<tr|<td|<img/i.test(stem)) return null;

  // 处理诸如 `A．xxx <!-- --> 2. yyy C．zzz D．www` 的 pandoc 编号错乱
  const preCleaned = stem
    .replace(/<!--\s*-->\s*2\.\s*/g, ' B. ')
    .replace(/<!--\s*-->\s*3\.\s*/g, ' C. ')
    .replace(/<!--\s*-->\s*4\.\s*/g, ' D. ');

  const markerRe = /(?:^|[\s）)])([A-D])(?:\s*[.．、]\s*|\s+)/g;
  const hits: { key: string; matchStart: number; textStart: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(preCleaned)) !== null) {
    const key = m[1];
    // 保证按 A -> B -> C -> D 顺序首次出现
    const expected = LETTER_ORDER[hits.length];
    if (key === expected) {
      const leadOffset = m[0].indexOf(key);
      hits.push({
        key,
        matchStart: m.index + leadOffset,
        textStart: m.index + m[0].length,
      });
    }
    if (hits.length === 4) break;
  }

  if (hits.length < 4) return null;

  const cleanStem = preCleaned.slice(0, hits[0].matchStart).trim();
  const options: OptionItem[] = [];
  for (let i = 0; i < hits.length; i++) {
    const start = hits[i].textStart;
    const end = i + 1 < hits.length ? hits[i + 1].matchStart : preCleaned.length;
    const body = preCleaned.slice(start, end).trim();
    if (!body || body.length > 260) return null;
    options.push({ k: hits[i].key, md: body });
  }

  return { cleanStem, options };
}

/**
 * 为多选题从非规范 answer 文本中提取多选答案键（如 `（1）AD`、`（1）B；D`、`(1). （1）B (2). D`）
 */
export function extractMultiAnswerKey(answer: string): string | null {
  const s = (answer || '').trim();
  if (!s) return null;

  // 形式 1: 开头就是（1）AD 或 （1）B；D 或 AD
  const direct = s.match(/^(?:[（(]1[）)]\s*)?([A-F])(?:\s*[;；,，、和与]\s*([A-F]))+(?![a-zA-Z])/);
  if (direct) {
    const letters = direct[0].match(/[A-F]/g);
    if (letters && letters.length >= 2) {
      return [...new Set(letters)].sort().join('');
    }
  }

  // 形式 2: （1）AD 紧跟后续说明或结尾
  const compact = s.match(/^(?:[（(]1[）)]\s*)?([A-F]{2,4})(?:\s|$|[（(。；，])/);
  if (compact) {
    return [...new Set(compact[1].split(''))].sort().join('');
  }

  // 形式 3: (1). （1）B (2). D
  const pair = s.match(/\(1\)\.\s*(?:（1）)?([A-F])\s+\(2\)\.\s*([A-F])/);
  if (pair) {
    return [...new Set([pair[1], pair[2]])].sort().join('');
  }

  return null;
}

/**
 * 判断该题是否为「广州中考语文大作文」
 */
export function isChineseEssayQuestion(q: Question, subject: string): boolean {
  if (subject !== 'chinese') return false;
  const stem = q.stem || '';
  return (
    /写一篇文章|按要求作文|写一封信.*独特经历|600\s*字以上|不少于\s*600\s*字/.test(stem) ||
    (q.score !== null && q.score >= 50)
  );
}

/**
 * 清洗并规范化单道真题，修复原题库中可能导致「无法作答 / 卡住 / 错判」的 6 类数据异常
 */
export function normalizeQuestion(q: Question, paper: Paper): Question {
  const next: Question = {
    ...q,
    options: Array.isArray(q.options) ? [...q.options] : [],
    tags: Array.isArray(q.tags) ? [...q.tags] : [],
  };

  // 1. 修复个别题干中泄露的 `答案：... 解析：...`（如 english-2019-q63）
  if (!(next.answer || '').trim() && /答案[:：]/.test(next.stem)) {
    const idx = next.stem.search(/答案[:：]/);
    if (idx > 10) {
      const leaked = next.stem.slice(idx).trim();
      next.stem = next.stem.slice(0, idx).trim();
      next.stemHtml = undefined;
      const anaIdx = leaked.search(/解析[:：]/);
      if (anaIdx > 0) {
        next.answer = leaked
          .slice(0, anaIdx)
          .replace(/^答案[:：]\s*/, '')
          .replace(/难度[:：]\S+/g, '')
          .trim();
        if (!(next.analysis || '').trim()) {
          next.analysis = leaked.slice(anaIdx).trim();
          next.analysisHtml = undefined;
        }
      } else {
        next.answer = leaked.replace(/^答案[:：]\s*/, '').trim();
      }
    }
  }

  // 2. 修复语文作文题 OCR 错别字与错位答案（如 chinese-2018-q15 的 "2600字以上" 与 "C"、chinese-2019-q23 的乱码答案）
  if (isChineseEssayQuestion(next, paper.subject)) {
    if (next.stem.includes('2600字以上')) {
      next.stem = next.stem.replace(/2600字以上/g, '600字以上');
      next.stemHtml = undefined;
    }
    if (/\*\*20\d{2}年广东省广州市中考语文试卷\*\*/.test(next.stem)) {
      next.stem = next.stem.replace(/\s*\*\*20\d{2}年广东省广州市中考语文试卷\*\*\s*/g, '').trim();
      next.stemHtml = undefined;
    }
    const cleanAns = (next.answer || '').trim();
    if (!cleanAns || /^[A-D]$/.test(cleanAns) || cleanAns === '略' || /^BDACB/.test(cleanAns)) {
      next.answer = '';
      next.answerHtml = undefined;
    }
    next.type = 'long';
    next.answerKey = null;
  }

  // 3. 修复完形填空/语法选择等空题干问题（201 题），自动补齐清晰中文引导语
  if (!next.stem.trim() && next.contextId) {
    next.stem =
      next.type === 'choice'
        ? `请结合阅读材料，选出第 ${next.no} 空最恰当的一项。`
        : `请结合阅读材料，完成第 ${next.no} 题作答。`;
    next.stemHtml = undefined;
  }

  // 4. 修复被误标为 blank/long 的单选题（37 题）：转为可点选的 A/B/C/D 选择题，避免让学生手打字母
  const singleKeyMatch = (next.answer || '').trim().match(/^([A-D])$/i);
  const looksLikeHasABCD =
    /(?:^|[\s）)])A[.．、\s<]/.test(next.stem) &&
    /(?:^|[\s）)])B[.．、\s<]|<!--\s*-->\s*2\./.test(next.stem) &&
    /(?:^|[\s）)])C[.．、\s<]/.test(next.stem);

  if (next.type !== 'choice' && singleKeyMatch && looksLikeHasABCD && !isChineseEssayQuestion(next, paper.subject)) {
    const key = singleKeyMatch[1].toUpperCase();
    const extracted = extractInlineOptions(next.stem);
    next.type = 'choice';
    next.answerKey = key;
    if (extracted) {
      next.stem = extracted.cleanStem || `请阅读材料并选出第 ${next.no} 题的正确答案。`;
      next.stemHtml = undefined;
      next.options = extracted.options;
    } else {
      // 选项含图片或表格时保留完整题干，提供快捷 A/B/C/D 触控按钮
      next.options = ['A', 'B', 'C', 'D'].map((k) => ({
        k,
        md: `选择 ${k} 项（选项内容见上方题干）`,
      }));
    }
  }

  // 5. 修复带多小问的主观综合题被误标为 choice（如 chemistry-2025-q18、chinese-2017-q11、physics-2019-q17）
  const isTrueMulti = Boolean(next.multi || looksMultiChoice(next.stem));
  const hasMultiPartAnswer =
    /[（(]1[）)][\s\S]*[（(]2[）)]|①[\s\S]*②/.test(next.answer || '');

  if (next.type === 'choice' && !next.answerKey && !isTrueMulti && hasMultiPartAnswer) {
    if (next.options.length > 0) {
      const optLines = next.options.map((o) => `${o.k}. ${o.md}`).join('\n\n');
      if (!next.stem.includes(next.options[0].md.slice(0, 12))) {
        next.stem = `${next.stem}\n\n${optLines}`.trim();
        next.stemHtml = undefined;
      }
    }
    next.type = 'long';
    next.options = [];
  }

  // 6. 为多选题提取标准化多选 answerKey（如 AD / BD），支持真正多选并自动判分
  if (next.type === 'choice' && isTrueMulti) {
    next.multi = true;
    if (!next.answerKey || next.answerKey.length < 2) {
      const multiKey = extractMultiAnswerKey(next.answer || '');
      if (multiKey) {
        next.answerKey = multiKey;
      }
    }
  }

  // 7. 为合并答案字符串（如 `26. B 27. A 28. C`）补提单题 answerKey
  if (next.type === 'choice' && !next.answerKey && next.answer) {
    const numRe = new RegExp(`(?:^|\\s)${next.no}\\s*[.．、:]\\s*([A-F])(?:\\s|$)`);
    const hit = next.answer.match(numRe);
    if (hit) {
      next.answerKey = hit[1].toUpperCase();
    }
  }

  return next;
}

export function normalizePaper(paper: Paper): Paper {
  return {
    ...paper,
    questions: paper.questions.map((q) => normalizeQuestion(q, paper)),
  };
}
