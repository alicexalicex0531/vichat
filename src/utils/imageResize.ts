/**
 * 聊天圖片送出前先縮小：原圖直接存會很快塞滿約 5MB 的 localStorage，
 * 也可能因為太大被 AI 供應商拒收。
 *
 * 用「總像素」而非「最長邊」當上限，長截圖的字才不會被縮到看不清楚。
 */
export const MAX_PIXELS = 2_000_000; // 一般手機截圖幾乎維持原尺寸
export const MAX_SIDE = 7_500;       // 部分供應商拒收任一邊超過 8000 的圖

export function fitSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(
    1,
    Math.sqrt(MAX_PIXELS / (width * height)),
    MAX_SIDE / Math.max(width, height),
  );
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('圖片載入失敗'));
    img.src = src;
  });
}

/** 回傳可直接存與送出的 dataURL；原圖已經夠小就原封不動 */
export async function shrinkImage(dataUrl: string): Promise<string> {
  const img = await loadImage(dataUrl);
  const { width, height } = fitSize(img.naturalWidth, img.naturalHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('圖片處理失敗');
  ctx.fillStyle = '#fff'; // JPEG 沒有透明，不墊白底會變黑
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);
  const shrunk = canvas.toDataURL('image/jpeg', 0.82);

  const resized = width !== img.naturalWidth || height !== img.naturalHeight;
  const widelySupported = /^data:image\/(jpeg|png|webp|gif);/.test(dataUrl);
  return !resized && widelySupported && dataUrl.length <= shrunk.length ? dataUrl : shrunk;
}
