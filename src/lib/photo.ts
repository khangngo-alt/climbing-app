const SIZE = 256;

/** Crop a picture to a square and shrink it, so it's small enough to keep with your profile. */
export async function profilePhoto(file: Blob): Promise<string> {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const draw = canvas.getContext('2d')!;
  draw.fillStyle = '#252a30'; // behind see-through pictures, which JPEG can't store
  draw.fillRect(0, 0, SIZE, SIZE);
  draw.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}
