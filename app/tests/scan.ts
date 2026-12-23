import jsQR from 'jsqr';
import type { Locator } from '@playwright/test';

export async function scan(image: Locator) {
  const png = await image.screenshot({ animations: 'disabled' });
  const { width, height, pixels } = await image.page().evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const canvas = document.createElement('canvas');
    const { width, height } = bitmap;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const source = context.getImageData(0, 0, width, height).data;
    let binary = '';
    for (let i = 0; i < source.length; i += 8192)
      binary += String.fromCharCode(...source.slice(i, i + 8192));
    return { width, height, pixels: btoa(binary) };
  }, png.toString('base64'));
  return jsQR(new Uint8ClampedArray(Buffer.from(pixels, 'base64')), width, height)?.data;
}
