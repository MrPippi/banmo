import assert from 'node:assert/strict';
import { test } from 'node:test';
import sharp from 'sharp';
import { markPlaceholder, placeholderColor } from '../../scripts/lib/placeholder.mjs';

const flat = (background) => sharp({ create: { width: 80, height: 60, channels: 3, background } }).jpeg().toBuffer();

test('有標記的占位圖，回傳它的底色', async () => {
  const image = await markPlaceholder(await flat('rgb(160 120 80)'));
  const [red, green, blue] = (await placeholderColor(image)).match(/\d+/g).map(Number);
  assert.ok(Math.abs(red - 160) <= 3 && Math.abs(green - 120) <= 3 && Math.abs(blue - 80) <= 3);
});

test('純色背景的照片不是占位圖', async () => {
  assert.equal(await placeholderColor(await flat('white')), null);
});

test('用照片編輯軟體另存、帶有其他 EXIF 的照片不是占位圖', async () => {
  const photo = await sharp(await flat('white')).withExif({ IFD0: { ImageDescription: 'Blender render' } }).jpeg().toBuffer();
  assert.equal(await placeholderColor(photo), null);
});

test('加上標記後尺寸不變', async () => {
  const { width, height, format } = await sharp(await markPlaceholder(await flat('teal'))).metadata();
  assert.deepEqual({ width, height, format }, { width: 80, height: 60, format: 'jpeg' });
});
