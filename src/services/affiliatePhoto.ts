export const MAX_AFFILIATE_PHOTO_LENGTH = 48000;
export function validAffiliatePhoto(value: string) {
  return value.length <= MAX_AFFILIATE_PHOTO_LENGTH && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value);
}
export async function loadAffiliatePhoto(value: string): Promise<HTMLImageElement> {
  if (!validAffiliatePhoto(value)) throw new Error('La foto guardada no es válida. Selecciona otra foto.');
  const image = new Image(); image.src = value;
  await image.decode();
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 1024 || image.naturalHeight > 1024) throw new Error('Vuelve a seleccionar una foto para preparar tu tarjeta.');
  return image;
}
export async function prepareAffiliatePhoto(file: File): Promise<string> {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Selecciona una foto JPG, PNG o WebP.');
  if (file.size > 10 * 1024 * 1024) throw new Error('Selecciona una foto de menos de 10 MB.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url;
    await image.decode();
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height || width * height > 64000000) throw new Error('La foto es demasiado grande. Selecciona una versión más pequeña.');
    const crop = Math.min(width, height), canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Este navegador no permite preparar la foto.');
    for (const size of [512,384,256]) {
      canvas.width = canvas.height = size;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,size,size);
      ctx.drawImage(image,(width-crop)/2,(height-crop)/2,crop,crop,0,0,size,size);
      for (const quality of [.86,.70,.54]) {
        const photo = canvas.toDataURL('image/jpeg',quality);
        if (validAffiliatePhoto(photo)) return photo;
      }
    }
    throw new Error('No pudimos comprimir esta foto. Prueba con otra imagen.');
  } catch (error) {
    throw error instanceof Error && error.message.startsWith('La foto') ? error : new Error('No pudimos preparar la foto. Prueba con otro archivo JPG, PNG o WebP.');
  } finally { URL.revokeObjectURL(url); }
}
