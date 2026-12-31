import { parse } from 'parse5';
import { EDIT_MARK, HTML_LANG } from './constants.mjs';
import { checkReference, findCssReferences, findSrcsetReferences } from './references.mjs';

const FORBIDDEN_TAGS = ['script', 'form', 'base', 'iframe', 'object', 'embed'];
const SRCSET_ATTRIBUTES = ['srcset', 'imagesrcset'];
const LINK_TAGS = ['a', 'area'];
const RESOURCE_ATTRIBUTES = {
  img: ['src'],
  source: ['src'],
  video: ['src', 'poster'],
  audio: ['src'],
  track: ['src'],
  input: ['src'],
  image: ['href'],
  use: ['href'],
};
/** 這些 <link rel> 只是說明關係，瀏覽器不會下載。 */
const DESCRIPTIVE_RELS = ['canonical', 'alternate', 'author', 'license', 'me'];

const flatten = (node) => [
  node,
  ...(node.childNodes ?? []).flatMap(flatten),
  ...(node.content ? flatten(node.content) : []),
];

const attributeOf = (node, name) => node.attrs.find((attribute) => attribute.name === name)?.value;

function isDownloadedLink(node) {
  const rels = (attributeOf(node, 'rel') ?? '').toLowerCase().split(/\s+/);
  return !rels.every((rel) => DESCRIPTIVE_RELS.includes(rel));
}

function referencesOf(node, line) {
  const attributes = node.attrs.map((attribute) => ({
    ...attribute,
    line: node.sourceCodeLocation?.attrs?.[attribute.name]?.startLine ?? line,
  }));
  const resourceNames = RESOURCE_ATTRIBUTES[node.tagName] ?? (node.tagName === 'link' && isDownloadedLink(node) ? ['href'] : []);

  return attributes.flatMap(({ name, value, line: attributeLine }) => {
    if (name === 'href' && LINK_TAGS.includes(node.tagName)) return [{ kind: 'link', value, line: attributeLine }];
    if (resourceNames.includes(name)) return [{ kind: 'resource', value, line: attributeLine }];
    if (SRCSET_ATTRIBUTES.includes(name)) {
      return findSrcsetReferences(value).map((url) => ({ kind: 'resource', value: url, line: attributeLine }));
    }
    if (name === 'style') return cssReferences(value, attributeLine);
    return [];
  });
}

const cssReferences = (css, startLine) =>
  findCssReferences(css).map(({ value, line }) => ({ kind: 'resource', value, line: startLine + line - 1 }));

function checkElement(node, context) {
  const line = node.sourceCodeLocation?.startLine;
  const forbidden = FORBIDDEN_TAGS.includes(node.tagName) ? [{ line, message: `不能使用 <${node.tagName}>` }] : [];
  const refresh =
    node.tagName === 'meta' && attributeOf(node, 'http-equiv')?.trim().toLowerCase() === 'refresh'
      ? [{ line, message: '不能使用 <meta http-equiv="refresh"> 自動跳轉' }]
      : [];
  const handlers = node.attrs
    .filter(({ name }) => name.startsWith('on'))
    .map(({ name }) => ({ line, message: `不能使用 ${name}，模板只能有 HTML 和 CSS` }));
  const styleReferences =
    node.tagName === 'style'
      ? node.childNodes.flatMap((child) => cssReferences(child.value, child.sourceCodeLocation?.startLine ?? line))
      : [];
  const references = [...referencesOf(node, line), ...styleReferences].flatMap(({ kind, value, line: at }) => {
    const message = checkReference(value, { ...context, kind });
    return message ? [{ line: at, message }] : [];
  });
  return [...forbidden, ...refresh, ...handlers, ...references];
}

function checkDocument(nodes, { isIndex }) {
  const elements = nodes.filter((node) => node.tagName);
  const lang = attributeOf(elements.find((node) => node.tagName === 'html'), 'lang');
  const hasCharset = elements.some(
    (node) => node.tagName === 'meta' && attributeOf(node, 'charset')?.toLowerCase() === 'utf-8',
  );
  const hasEditMark = nodes.some((node) => node.nodeName === '#comment' && node.data.includes(EDIT_MARK));
  return [
    lang?.toLowerCase() === HTML_LANG.toLowerCase() ? null : `<html> 要寫 lang="${HTML_LANG}"`,
    hasCharset ? null : '缺少 <meta charset="utf-8">',
    isIndex && !hasEditMark ? `找不到任何「${EDIT_MARK}」註解，使用者會不知道要改哪裡` : null,
  ]
    .filter(Boolean)
    .map((message) => ({ message }));
}

/** 檢查一份 HTML，回傳 { line?, message } 清單。 */
export function checkHtml(html, { fromFile, siteFiles }) {
  // scriptingEnabled: false 才會把 <noscript> 的內容當成元素解析
  const nodes = flatten(parse(html, { sourceCodeLocationInfo: true, scriptingEnabled: false }));
  return [
    ...checkDocument(nodes, { isIndex: fromFile === 'index.html' }),
    ...nodes.filter((node) => node.tagName).flatMap((node) => checkElement(node, { fromFile, siteFiles })),
  ];
}
