import { host } from './host.ts';

export function pictureUrl(id: string, google = false) {
  return (
    (google ? 'https://album.calendar.example/' : 'https://pictures.calendar.example/') + id + '.jpg'
  );
}

export function foodUrl(name: string) {
  return 'assets/' + name + '.webp';
}

export const imageTypes = 'image/jpeg,image/png,image/webp';

export function jpegFromText(data: string) {
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
}

// Decode locally and store a bounded, orientation-correct JPEG. The camera
// original, filename and location metadata do not go into the household file.
export async function preparePicture(file: File) {
  return (await convertImage(file, false)).jpeg;
}

// Handwriting can be hard to read after resizing. Preserve the pixel grid of
// ordinary phone scans when a clean copy fits the existing 4 MiB backup limit.
// The caller always knows which dimensions the household will keep.
export function prepareCookbookPage(file: File) {
  return convertImage(file, true);
}

async function convertImage(file: File, cookbook: boolean) {
  if (!imageTypes.split(',').includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (file.size > 32 * 1024 * 1024) throw new Error('Choose an image smaller than 32 MB.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This picture could not be opened. Choose another image.');
  }
  const canvas = document.createElement('canvas');
  const large = Math.max(bitmap.width, bitmap.height);
  const standard = Math.min(1, 2300 / large);
  async function draw(scale: number) {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw Error('Choose a smaller picture.');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.76]) {
      const jpeg = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      );
      if (jpeg && jpeg.size <= 4 * 1024 * 1024) {
        const dimensions =
          (scale === 1 ? 'Original dimensions' : 'Reduced copy') +
          ' · ' +
          canvas.width +
          ' × ' +
          canvas.height;
        return { jpeg, dimensions };
      }
    }
  }
  try {
    if (cookbook && large > 2300 && large <= 8192 && bitmap.width * bitmap.height <= 16000000) {
      const full = await draw(1).catch(() => undefined);
      if (full) return full;
    }
    const result = await draw(standard);
    if (!result) throw new Error('Choose a smaller picture.');
    return result;
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function jpegText(jpeg: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(new Error('This picture could not be read.'));
    reader.readAsDataURL(jpeg);
  });
}

export async function saveJpeg(jpeg: Blob, google = false) {
  const content = await jpegText(jpeg);
  return google ? host('stageGooglePhoto', { google: { content } }) : host('picture', { content });
}
