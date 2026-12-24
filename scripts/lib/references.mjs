import path from 'node:path';

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const LOCAL_ABSOLUTE = /^(file:|[a-z]:[\\/])/i;
const MAX_DISPLAY_LENGTH = 100;

function resolveLocalPath(reference, label, { fromFile, siteFiles }) {
  const [encodedPath] = reference.split(/[?#]/);
  if (encodedPath === '') return null;

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(encodedPath);
  } catch {
    return `${label} 路徑格式錯誤`;
  }

  const target = path.posix.join(path.posix.dirname(fromFile), decodedPath);
  if (target === '..' || target.startsWith('../')) return `${label} 超出 site 資料夾，下載後會找不到`;
  if (siteFiles.includes(target)) return null;

  const actual = siteFiles.find((file) => file.toLowerCase() === target.toLowerCase());
  return actual ? `找不到 ${label}，實際檔名是 ${actual}（大小寫不同）` : `找不到 ${label}`;
}

/**
 * 檢查一個路徑在離線時能不能用。沒問題時回傳 null，否則回傳原因。
 * kind 為 'link' 時代表使用者點擊的連結，可以指向外部網站。
 */
export function checkReference(value, { kind, fromFile, siteFiles }) {
  const reference = value.trim();
  const label = reference.length > MAX_DISPLAY_LENGTH ? `${reference.slice(0, MAX_DISPLAY_LENGTH)}…` : reference;

  if (reference === '') return '路徑是空的';
  if (reference.startsWith('#') || /^data:/i.test(reference)) return null;
  if (LOCAL_ABSOLUTE.test(reference)) return `${label} 是絕對路徑，請改用相對路徑`;
  if (/^javascript:/i.test(reference)) return '不能使用 javascript: 連結';
  if (SCHEME.test(reference) || reference.startsWith('//')) {
    return kind === 'link' ? null : `${label} 是外部資源，離線時無法顯示`;
  }
  if (reference.includes('\\')) return `${label} 路徑要用 /，不能用 \\`;
  if (reference.startsWith('/')) return `${label} 是絕對路徑，請改用相對路徑`;
  return resolveLocalPath(reference, label, { fromFile, siteFiles });
}

const lineAt = (source, index) => source.slice(0, index).split('\n').length;

/** 取出 image-set("a.png" 1x) 這種沒有 url() 的寫法；type("image/avif") 不是路徑。 */
function findImageSetStrings(source) {
  return [...source.matchAll(/image-set\(((?:"[^"]*"|'[^']*'|\([^)]*\)|[^()"'])*)\)/gi)].flatMap((set) =>
    [...set[1].matchAll(/\([^)]*\)|"([^"]*)"|'([^']*)'/g)]
      .map((match) => match[1] ?? match[2])
      .filter((value) => value !== undefined)
      .map((value) => ({ value, line: lineAt(source, set.index) })),
  );
}

/** 取出 CSS 裡的 url()、@import 與 image-set()，附上行號（從 1 開始）。 */
export function findCssReferences(css) {
  const source = css.replace(/\/\*[\s\S]*?(\*\/|$)/g, (comment) => comment.replace(/[^\n]/g, ' '));
  const pattern = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')/gi;
  const references = [...source.matchAll(pattern)].map((match) => ({
    value: match.slice(1).find((group) => group !== undefined) ?? '',
    line: lineAt(source, match.index),
  }));
  return [...references, ...findImageSetStrings(source)];
}

/** 取出 srcset 裡的每個網址。 */
export function findSrcsetReferences(srcset) {
  return [...srcset.matchAll(/\s*,*\s*(\S*[^\s,])(?:\s+[^,]+)?\s*(?:,|$)/g)].map((match) => match[1]);
}
