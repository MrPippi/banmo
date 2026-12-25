// 占位圖的記號：寫在圖片的 EXIF 裡，換上照片後就不會有，重畫時才不會蓋掉照片。
import sharp from 'sharp';

const MARK = 'banmo-placeholder';
const JPEG_QUALITY = 85;

/** 把截下來的圖存成 JPG，並寫入占位圖的記號。 */
export const markPlaceholder = (image) => sharp(image)
  .withExif({ IFD0: { ImageDescription: MARK } })
  .jpeg({ quality: JPEG_QUALITY })
  .toBuffer();

/** 有記號就回傳左上角的底色，沒有記號（照片）就回傳 null。 */
export async function placeholderColor(image) {
  const { exif } = await sharp(image).metadata();
  if (!exif?.includes(MARK)) return null;
  const pixel = await sharp(image).extract({ left: 0, top: 0, width: 1, height: 1 }).removeAlpha().raw().toBuffer();
  return `rgb(${[...pixel].join(' ')})`;
}
