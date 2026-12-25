export type PreviewMode = 'mobile' | 'desktop';

const SIZES: Record<PreviewMode, { width: number; height: number }> = {
  mobile: { width: 390, height: 844 },
  desktop: { width: 1280, height: 800 },
};
const SMALL_SCREEN = 700;

export const defaultMode = (screenWidth: number): PreviewMode =>
  screenWidth < SMALL_SCREEN ? 'mobile' : 'desktop';

/** iframe 維持真實寬度，讓模板的斷點正常觸發；放不下時才等比例縮小。 */
export function fitPreview(mode: PreviewMode, availableWidth: number) {
  const { width, height } = SIZES[mode];
  return { width, height, scale: Math.min(1, availableWidth / width) };
}
