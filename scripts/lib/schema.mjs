import { z } from 'astro/zod';
import { ASSET_EXTENSIONS, LICENSES, SUMMARY_MAX_LENGTH } from './constants.mjs';

const TYPE_NAMES = { string: '文字', array: '清單', object: '物件' };

const text = () => z.string().trim().min(1, '不能是空白');
const list = (item) => z.array(item).min(1, '至少要有 1 項');
const date = () => z.iso.date('日期要寫成 YYYY-MM-DD');

function isSource(value) {
  return value === 'self' || (URL.canParse(value) && /^https?:$/.test(new URL(value).protocol));
}

export const assetsSchema = z.array(
  z.strictObject({
    files: list(text()),
    type: z.enum(Object.keys(ASSET_EXTENSIONS)),
    author: text(),
    source: z.string().refine(isSource, '要填 https:// 開頭的網址，自製素材填 self'),
    license: z.enum(Object.keys(LICENSES)),
  }),
);

export const templateSchema = z.strictObject({
  name: text(),
  summary: text().refine((value) => [...value].length <= SUMMARY_MAX_LENGTH, `最多 ${SUMMARY_MAX_LENGTH} 字`),
  category: text(),
  industry: text(),
  sections: list(text()),
  publishedAt: date(),
  updatedAt: date().optional(),
  assets: assetsSchema,
});

const formatPath = (keys) =>
  keys.reduce((label, key) => (typeof key === 'number' ? `${label}[${key}]` : label ? `${label}.${key}` : key), '');

function describeProblem(issue, value) {
  if (issue.code === 'unrecognized_keys') return `不認識的欄位：${issue.keys.join('、')}`;
  if (value === undefined) return '必填欄位，目前沒有填';
  const current = `目前是 ${JSON.stringify(value)}`;
  if (issue.code === 'invalid_type') return `要填${TYPE_NAMES[issue.expected] ?? issue.expected}，${current}`;
  if (issue.code === 'invalid_value') return `只能填 ${issue.values.join('、')}，${current}`;
  if (issue.format === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return `沒有 ${value} 這一天`;
  if (issue.code === 'invalid_format') return `${issue.message}，${current}`;
  return issue.message;
}

/** 把 Zod 的錯誤轉成繁體中文訊息。 */
export function describeSchemaIssue(issue, data) {
  const value = issue.path.reduce((current, key) => current?.[key], data);
  const label = formatPath(issue.path);
  return `${label ? `${label}：` : ''}${describeProblem(issue, value)}`;
}
