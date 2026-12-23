import type { Page } from '@playwright/test';

export async function printedPage(p: Page, title = 'Summer Soup') {
  const data = await p.evaluate((label) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1100;
    canvas.height = 900;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1100, 900);
    ctx.fillStyle = 'black';
    [
      label,
      'Serves 4',
      'Ingredients',
      '2 cups milk',
      '1 cup carrots',
      'Directions',
      'Warm the milk.',
      'Add the carrots.',
    ].forEach((line, i) => {
      ctx.font = i === 0 ? 'bold 64px Arial' : '46px Arial';
      ctx.fillText(line, 64, 95 + 95 * i);
    });
    return canvas.toDataURL('image/png').split(',')[1];
  }, title);
  return { name: 'cookbook.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
}

// A portrait photo can leave the sensor in landscape order. Its EXIF orientation
// says to rotate it clockwise for display. No actual phone or camera data.
export async function sidewaysPage(p: Page, title: string) {
  const encoded = await p.evaluate((label) => {
    const canvas = document.createElement('canvas');
    canvas.width = 4032;
    canvas.height = 3024;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#fffcf2';
    ctx.fillRect(0, 0, 3024, 4032);
    ctx.fillStyle = '#833a1a';
    ctx.fillRect(0, 0, 3024, 150);
    ctx.fillStyle = '#271708';
    const lines = [label, 'Serves 6', 'Ingredients', '1½ cups greens', 'Directions', 'Wash and dry.'];
    lines.forEach((line, i) => {
      ctx.font = i === 0 ? 'bold 182px Georgia' : '128px Georgia';
      ctx.fillText(line, 200, 550 + 280 * i);
    });
    return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
  }, title);
  const jpeg = Buffer.from(encoded, 'base64');
  // APP1 Exif, little-endian TIFF, one tag (0x0112, orientation 6).
  const exif = Buffer.from(
    'ffe1002245786966000049492a0008000000010012010300010000000600000000000000',
    'hex',
  );
  const note = Buffer.from('Private test camera note');
  const comment = Buffer.concat([Buffer.from([255, 254, 0, note.length + 2]), note]);
  const buffer = Buffer.concat([jpeg.subarray(0, 2), exif, comment, jpeg.subarray(2)]);
  return { name: 'portrait.jpg', mimeType: 'image/jpeg', buffer };
}
