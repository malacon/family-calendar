import { OCRClient } from 'tesseract-wasm';

export async function readPrintedPage(photo: Blob, signal: AbortSignal) {
  const worker = new Worker('/reader/tesseract-worker.js');
  const stop = () => worker.terminate();
  signal.addEventListener('abort', stop, { once: true });
  let bitmap: ImageBitmap | undefined;
  try {
    const client = new OCRClient({
      workerURL: '/reader/tesseract-worker.js',
      createWorker: () => worker,
    });
    bitmap = await createImageBitmap(photo);
    // Bound the OCR worker's memory separately from the preserved scan.
    const edge = Math.max(bitmap.width, bitmap.height);
    if (edge > 2300) {
      const resized = await createImageBitmap(bitmap, {
        resizeWidth: Math.max(1, Math.round((bitmap.width * 2300) / edge)),
        resizeHeight: Math.max(1, Math.round((bitmap.height * 2300) / edge)),
        resizeQuality: 'high',
      });
      bitmap.close();
      bitmap = resized;
    }
    const model = await fetch('/reader/eng.traineddata', { signal });
    if (!model.ok) throw Error('Reader data unavailable.');
    await client.loadModel(await model.arrayBuffer());
    await client.loadImage(bitmap);
    const text = await client.getText();
    await client.destroy();
    return text.trim();
  } finally {
    signal.removeEventListener('abort', stop);
    bitmap?.close();
    stop();
  }
}

export { recipeText } from './domain/cookbooks.ts';
