import { host } from './host.ts';

export function pictureUrl(id: string, google = false) {
  return (
    (google ? 'https://album.calendar.example/' : 'https://pictures.calendar.example/') + id + '.jpg'
  );
}

export function foodUrl(name: string) {
  return 'assets/' + name + '.jpg';
}

export const imageTypes = 'image/jpeg,image/png,image/webp';

// Decode locally and store a bounded, orientation-correct JPEG. The camera
// original, filename and location metadata do not go into the household file.
export async function preparePicture(file: File) {
  if (!imageTypes.split(',').includes(file.type)) throw new Error('Choose a JPEG, PNG or WebP image.');
  if (file.size > 32 * 1024 * 1024) throw new Error('Choose an image smaller than 32 MB.');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This picture could not be opened. Choose another image.');
  }
  const scale = Math.min(1, 2300 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d')!;
  try {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const encode = (quality: number) =>
      new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (image) =>
            image ? resolve(image) : reject(new Error('This picture could not be converted.')),
          'image/jpeg',
          quality,
        );
      });
    const limit = 4 * 1024 * 1024;
    let jpeg = await encode(0.9);
    if (jpeg.size > limit) jpeg = await encode(0.76);
    if (jpeg.size > limit) throw new Error('Choose a smaller picture.');
    return jpeg;
  } finally {
    bitmap.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function saveJpeg(jpeg: Blob, google = false) {
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = () => reject(new Error('This picture could not be read.'));
    reader.readAsDataURL(jpeg);
  });
  return google ? host('stageGooglePhoto', { google: { content } }) : host('picture', { content });
}
