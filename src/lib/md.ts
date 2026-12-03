import katex from 'katex';
import { marked } from 'marked';

marked.setOptions({ gfm: true, breaks: false });

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string);
}

function fixTex(tex: string): string {
  return tex
    .replace(/\\sqrt\[\\?\]\s*\{/g, '\\sqrt{')
    .replace(/\\lbrack/g, '[')
    .replace(/\\rbrack/g, ']')
    .replace(/\\bigtriangleup/g, '\\triangle')
    .replace(/\\mathbf\{\\cdot\}/g, '\\cdot')
    .replace(/\\mathrm\{([^}]*)\}/g, '\\text{$1}')
    .replace(/\\text\{([^}]*)\}/g, (_m, g) => `\\text{${g}}`);
}

function protectMath(src: string): { text: string; items: string[] } {
  const items: string[] = [];
  const text = src.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (_m, display, inline) => {
    const tex = (display ?? inline ?? '').trim();
    let html: string;
    try {
      html = katex.renderToString(fixTex(tex), {
        displayMode: display != null,
        throwOnError: false,
        strict: false,
        output: 'html',
      });
    } catch {
      html = `<code>${escapeHtml(tex)}</code>`;
    }
    items.push(html);
    return `\u0000${items.length - 1}\u0000`;
  });
  return { text, items };
}

const SEP_ROW_RE = /^\s*\|(?:\s*:?-{2,}:?\s*\|)+\s*$/;
const PIPE_ROW_RE = /^\s*\|.*\|\s*$/;

/**
 * 修复 pandoc 导出真题时的无表头 Markdown 表格（分隔行 `|:---|:---|` 出现在首行之前）
 * - 多行数据表：把第一行数据提升为标准 GFM 表头
 * - 单行图片/并列表：转为整齐的横向自适应单元格表格，彻底消除原始 `|` 符号
 */
export function repairHeaderlessTables(md: string): string {
  if (!md || !md.includes('|')) return md;
  const lines = md.split('\n');
  const out: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const prevNonEmpty = out.length > 0 ? out[out.length - 1] : '';
    const isStandaloneSep = SEP_ROW_RE.test(line) && !PIPE_ROW_RE.test(prevNonEmpty);

    if (isStandaloneSep && i + 1 < lines.length && PIPE_ROW_RE.test(lines[i + 1])) {
      const dataRows: string[] = [];
      let j = i + 1;
      while (j < lines.length && PIPE_ROW_RE.test(lines[j])) {
        dataRows.push(lines[j]);
        j++;
      }

      if (dataRows.length >= 2) {
        // 将第一行数据提升到分隔行之前，符合 GFM 表格语法
        out.push(dataRows[0]);
        out.push(line);
        for (let k = 1; k < dataRows.length; k++) {
          out.push(dataRows[k]);
        }
      } else if (dataRows.length === 1) {
        // 单行并列内容（如 4 张古文物图），直接转为无表头 HTML 表格行
        const cells = dataRows[0]
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
        const tds = cells.map((c) => `<td style="text-align:center;vertical-align:middle">${c}</td>`).join('');
        out.push(`<div class="tableWrap"><table><tbody><tr>${tds}</tr></tbody></table></div>`);
      }
      i = j;
      continue;
    }

    out.push(line);
    i++;
  }

  return out.join('\n');
}

const cache = new Map<string, string>();

const BASE_URL = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

export function fixAssetUrls(html: string): string {
  if (!html) return '';
  const prefix = `${BASE_URL}assets/papers/`;
  return html
    .replace(/!\[[^\]]*\]\(media\/[^)]+\.wmf\)/gi, '〔公式图〕')
    .replace(/src="papers\//g, `src="${prefix}`)
    .replace(/src='papers\//g, `src='${prefix}`)
    .replace(/!\[\]\(papers\//g, `![](${prefix}`)
    .replace(/!\[([^\]]*)\]\(papers\//g, `![$1](${prefix}`);
}

export function renderMarkdown(md: string): string {
  if (!md) return '';
  const fixed = repairHeaderlessTables(fixAssetUrls(md));
  const hit = cache.get(fixed);
  if (hit !== undefined) return hit;

  const { text, items } = protectMath(fixed);
  let html = marked.parse(text) as string;
  html = html.replace(/\u0000(\d+)\u0000/g, (_m, i) => items[Number(i)] ?? '');
  html = html.replace(/<u>\s*<\/u>/g, '<span class="blank-box"></span>');
  html = html
    .replace(/(?<!<div class="tableWrap">)<table/gi, '<div class="tableWrap"><table')
    .replace(/<\/table>(?!<\/div>)/gi, '</table></div>');

  if (cache.size > 800) cache.clear();
  cache.set(fixed, html);
  return html;
}

export function previewText(md: string, maxLen = 48): string {
  const text = (md || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '〔图〕')
    .replace(/<img[^>]*>/gi, '〔图〕')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]*\$/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const clean = text || '〔图形与公式题〕';
  return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
}

export function looksMultiChoice(stem: string): boolean {
  return /正确的(两|三)项|不定项|双项选择|多项选择/.test(stem || '');
}
