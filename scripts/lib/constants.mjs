const KB = 1024;
const MB = 1024 * KB;

export const COVER_MAX_BYTES = 200 * KB;
export const ZIP_MAX_BYTES = 10 * MB;
export const SUMMARY_MAX_LENGTH = 60;

export const HTML_LANG = 'zh-Hant-TW';
export const EDIT_MARK = '【修改】';

export const DATA_FILE = 'template.json';
export const COVER_FILE = 'cover.webp';
export const SITE_DIR = 'site';
export const REQUIRED_SITE_FILES = ['index.html', 'css/style.css'];

/** 打包時加入的檔案。模板不能使用相同檔名（不分大小寫）。 */
export const GENERATED_FILES = ['README.txt', 'LICENSE.txt', 'CREDITS.txt'];

/** ZIP 檔名和解壓縮後的資料夾名稱。 */
export const packageName = (slug) => `banmo-${slug}`;

export const ASSET_EXTENSIONS = {
  image: ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg', '.ico'],
  font: ['.woff2'],
};
export const ALLOWED_EXTENSIONS = ['.html', '.css', '.txt', ...ASSET_EXTENSIONS.image, ...ASSET_EXTENSIONS.font];

export const LICENSES = {
  'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'CC-BY-4.0': 'https://creativecommons.org/licenses/by/4.0/',
  'OFL-1.1': 'https://openfontlicense.org/',
  MIT: 'https://opensource.org/license/mit',
};
