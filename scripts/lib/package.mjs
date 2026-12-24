import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { COVER_FILE, LICENSES, packageName, SITE_DIR, ZIP_MAX_BYTES } from './constants.mjs';

/** 固定時間，讓相同內容產生相同的 ZIP。使用本地時間，結果不受時區影響。 */
const ZIP_TIME = new Date(2026, 0, 1);
const OUTPUT_DIRS = ['preview', 'downloads', 'covers'];

export function createCredits(assets) {
  if (assets.length === 0) return '這款模板沒有使用圖片或字型素材。\n';
  const blocks = assets.map(({ files, author, source, license }) =>
    [
      ...files,
      `  作者：${author}`,
      `  來源：${source === 'self' ? '自製' : source}`,
      `  授權：${license}（${LICENSES[license]}）`,
    ].join('\n'),
  );
  return `圖片與字型來源\n\n${blocks.join('\n\n')}\n`;
}

async function readTree(dir) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
  return Promise.all(
    files.map(async (file) => ({
      name: path.relative(dir, file).split(path.sep).join('/'),
      content: await readFile(file),
    })),
  );
}

async function writePreview(rootDir, publicDir, { slug, dir, data }) {
  const previewDir = path.join(publicDir, 'preview', slug);
  await cp(path.join(dir, SITE_DIR), previewDir, { recursive: true });
  await Promise.all([
    cp(path.join(rootDir, 'scripts/zip-extras/README.txt'), path.join(previewDir, 'README.txt')),
    cp(path.join(rootDir, 'LICENSE'), path.join(previewDir, 'LICENSE.txt')),
    writeFile(path.join(previewDir, 'CREDITS.txt'), createCredits(data.assets)),
    cp(path.join(dir, COVER_FILE), path.join(publicDir, 'covers', `${slug}.webp`)),
  ]);
  return previewDir;
}

/** 讀回硬碟上的 ZIP，確認和預覽資料夾逐檔相同。 */
async function verifyZip(zipFile, previewDir, folder) {
  const zipped = unzipSync(await readFile(zipFile));
  const files = await readTree(previewDir);
  const matches = files.every(({ name, content }) => {
    const packed = zipped[`${folder}/${name}`];
    return packed !== undefined && content.equals(packed);
  });
  if (!matches || Object.keys(zipped).length !== files.length) {
    throw new Error(`${path.basename(zipFile)} 和預覽內容不一致，請重新打包`);
  }
}

async function packageTemplate(rootDir, publicDir, template) {
  const folder = packageName(template.slug);
  const previewDir = await writePreview(rootDir, publicDir, template);
  const files = await readTree(previewDir);
  const zip = zipSync(Object.fromEntries(files.map(({ name, content }) => [`${folder}/${name}`, content])), {
    level: 9,
    mtime: ZIP_TIME,
  });
  if (zip.length > ZIP_MAX_BYTES) {
    const [size, limit] = [zip.length, ZIP_MAX_BYTES].map((bytes) => bytes / 1024 / 1024);
    return [{ file: `templates/${template.slug}`, message: `ZIP 是 ${size.toFixed(1)} MB，超過上限 ${limit} MB` }];
  }
  const zipFile = path.join(publicDir, 'downloads', `${folder}.zip`);
  await writeFile(zipFile, zip);
  await verifyZip(zipFile, previewDir, folder);
  return [];
}

async function cleanOutputs(publicDir) {
  await Promise.all(
    OUTPUT_DIRS.map((name) => rm(path.join(publicDir, name), { recursive: true, force: true, maxRetries: 3 })),
  );
}

/** 產生預覽、縮圖和 ZIP，回傳問題清單。有問題時不留下任何產物。 */
export async function packageTemplates(rootDir, templates) {
  const publicDir = path.join(rootDir, 'public');
  await cleanOutputs(publicDir);
  await Promise.all(OUTPUT_DIRS.map((name) => mkdir(path.join(publicDir, name), { recursive: true })));
  const issues = (
    await Promise.all(templates.map((template) => packageTemplate(rootDir, publicDir, template)))
  ).flat();
  if (issues.length > 0) await cleanOutputs(publicDir);
  return issues;
}
