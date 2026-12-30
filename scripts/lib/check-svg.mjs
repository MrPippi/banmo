// SVG 會以本站同源提供，也會打包進下載 ZIP，所以只能是靜態圖形。
// 不用 HTML 剖析器：它和瀏覽器的 XML 剖析結果不同，可能漏掉藏起來的 <script>。
const FORBIDDEN_ELEMENTS = ['script', 'foreignobject', 'handler', 'iframe', 'object', 'embed', 'form', 'base', 'meta'];

const IGNORED = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g;
const TAG_START = /<(?=[^\s/!?>])/g;
const TAG = /<([^\s/<>"'=]+)((?:\s+[^\s/<>"'=]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*\/?>/y;
const ATTRIBUTE = /([^\s/<>"'=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const XML_DECLARATION_ENCODING = /^\uFEFF?<\?xml\s[^>]*?encoding\s*=\s*["']([^"']*)["']/i;
const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const localName = (name) => name.slice(name.indexOf(':') + 1).toLowerCase();

const decodeEntities = (value) =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, body) => {
    if (body[0] !== '#') return NAMED_ENTITIES[body] ?? entity;
    const code = body[1] === 'x' ? Number.parseInt(body.slice(2), 16) : Number(body.slice(1));
    return code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });

// 瀏覽器會忽略網址裡的空白與控制字元
const isScriptUrl = (value) => /^javascript:/i.test(decodeEntities(value).replace(/[\u0000-\u0020]/g, ''));

function checkEncoding(source) {
  const declared = XML_DECLARATION_ENCODING.exec(source)?.[1];
  const isUtf8 = !/[\u0000\uFFFD]/.test(source) && (!declared || declared.toLowerCase() === 'utf-8');
  return isUtf8 ? [] : [{ message: 'SVG 要用 UTF-8 編碼' }];
}

function checkTag(name, attributes, line) {
  const element = FORBIDDEN_ELEMENTS.includes(localName(name)) ? [{ line, message: `SVG 不能使用 <${name}>` }] : [];
  const unsafe = [...attributes.matchAll(ATTRIBUTE)].flatMap(([, attribute, double, single]) => {
    if (localName(attribute).startsWith('on')) return [{ line, message: `SVG 不能使用 ${attribute}` }];
    return isScriptUrl(double ?? single) ? [{ line, message: '不能使用 javascript: 連結' }] : [];
  });
  return [...element, ...unsafe];
}

/** 檢查一份 SVG，回傳 { line?, message } 清單。 */
export function checkSvg(source) {
  // 保留換行，行號才會正確
  const markup = source.replace(IGNORED, (skipped) => skipped.replace(/[^\n]/g, ' '));
  const lineAt = (index) => markup.slice(0, index).split('\n').length;
  const declarations = /<!(DOCTYPE|ENTITY)|<\?xml-stylesheet/i.test(markup)
    ? [{ message: 'SVG 不能使用 DOCTYPE、ENTITY 或 xml-stylesheet' }]
    : [];
  const tags = [...markup.matchAll(TAG_START)].flatMap(({ index }) => {
    TAG.lastIndex = index;
    const tag = TAG.exec(markup);
    const line = lineAt(index);
    return tag ? checkTag(tag[1], tag[2], line) : [{ line, message: 'SVG 標籤格式錯誤' }];
  });
  return [...checkEncoding(source), ...declarations, ...tags];
}
