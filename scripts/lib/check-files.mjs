import path from 'node:path';
import { ALLOWED_EXTENSIONS, ASSET_EXTENSIONS, GENERATED_FILES } from './constants.mjs';

const SAFE_PATH = /^[a-z0-9]+([.-][a-z0-9]+)*(\/[a-z0-9]+([.-][a-z0-9]+)*)*$/;
const TYPE_LABELS = { image: '圖片檔', font: '字型檔' };
const RESERVED_NAMES = GENERATED_FILES.map((file) => file.toLowerCase());

const extensionOf = (file) => path.posix.extname(file).toLowerCase();
const isAsset = (file) => Object.values(ASSET_EXTENSIONS).flat().includes(extensionOf(file));

/** 檢查 site/ 內單一檔案的名稱與類型，沒問題時回傳 null。 */
export function checkFileName(file) {
  if (RESERVED_NAMES.includes(file.toLowerCase())) return '這個檔名保留給打包腳本，請改名';
  if (!SAFE_PATH.test(file)) return '檔名只能用小寫英文、數字、連字號和點';
  if (!ALLOWED_EXTENSIONS.includes(extensionOf(file))) return `不支援 ${extensionOf(file) || '沒有副檔名的'} 檔`;
  return null;
}

/** 比對 assets 登記與實際檔案，分別回傳資料與檔案的問題。 */
export function checkAssets(assets, siteFiles) {
  const entries = assets.flatMap(({ files, type }, index) => files.map((file) => ({ file, type, index })));
  const registered = entries.map(({ file }) => file);

  const dataProblems = entries.flatMap(({ file, type, index }, position) => {
    const label = `assets[${index}].files：`;
    if (registered.indexOf(file) !== position) return [`${label}${file} 重複登記`];
    if (!siteFiles.includes(file)) return [`${label}找不到 ${file}`];
    if (!ASSET_EXTENSIONS[type].includes(extensionOf(file))) return [`${label}${file} 不是${TYPE_LABELS[type]}`];
    return [];
  });
  const unregistered = siteFiles.filter((file) => isAsset(file) && !registered.includes(file));
  return { dataProblems, unregistered };
}
