import type { Affiliate } from './affiliates';
import { loadAffiliatePhoto } from './affiliatePhoto';

export async function createAffiliateCardImage(affiliate: Affiliate): Promise<Blob> {
  if (!/^[A-Z0-9]{1,5}$/.test(affiliate.code) || !affiliate.name.trim()) throw new Error('Consulta tu código antes de descargar la imagen.');
  const photo = affiliate.photoDataUrl ? await loadAffiliatePhoto(affiliate.photoDataUrl) : null;
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = 1500;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este navegador no permite generar la imagen.');
  const background = ctx.createLinearGradient(0, 0, 1200, 1500);
  background.addColorStop(0, '#163d29'); background.addColorStop(.6, '#285b35'); background.addColorStop(1, '#10291e');
  ctx.fillStyle = background; ctx.fillRect(0, 0, 1200, 1500);
  ctx.strokeStyle = '#bed783'; ctx.lineWidth = 2; ctx.strokeRect(36, 36, 1128, 1428);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  function text(value: string, y: number, size: number, color = '#f3f8ee', weight = '400', serif = false) {
    ctx!.font = `${weight} ${size}px ${serif ? 'Georgia' : 'Arial'}`; ctx!.fillStyle = color;
    ctx!.fillText(value, 600, y);
  }
  function fit(value: string, size: number, min: number, width: number, serif = false) {
    while (size > min) { ctx!.font = `400 ${size}px ${serif ? 'Georgia' : 'Arial'}`; if (ctx!.measureText(value).width <= width) break; size--; }
    return size;
  }
  text('LOS LIBROS DE', 80, 36, '#d6e7bd', '700');
  text('LA BUENA MEMORIA', 130, 48, '#f3f8ee', '700');
  text('Te ayudamos a buscar el libro que no has encontrado,', 216, 30, '#d6e7bd');
  text('y lo llevamos a tu domicilio!', 260, 30, '#d6e7bd');
  ctx.strokeStyle = '#bed783'; ctx.beginPath(); ctx.moveTo(145, 328); ctx.lineTo(1055, 328); ctx.stroke();
  if (photo) {
    const crop = Math.min(photo.naturalWidth,photo.naturalHeight);
    ctx.save();ctx.beginPath();ctx.arc(600,465,102,0,Math.PI*2);ctx.clip();
    ctx.drawImage(photo,(photo.naturalWidth-crop)/2,(photo.naturalHeight-crop)/2,crop,crop,498,363,204,204);
    ctx.restore();ctx.strokeStyle='#dbe9b9';ctx.lineWidth=5;ctx.beginPath();ctx.arc(600,465,105,0,Math.PI*2);ctx.stroke();
  } else {
  // A small open book when the affiliate chooses not to add a photo.
  ctx.fillStyle = '#d6e7bd';
  ctx.beginPath(); ctx.moveTo(510, 425); ctx.quadraticCurveTo(555, 410, 596, 440); ctx.lineTo(596, 512); ctx.quadraticCurveTo(555, 482, 510, 497); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(604, 440); ctx.quadraticCurveTo(645, 410, 690, 425); ctx.lineTo(690, 497); ctx.quadraticCurveTo(645, 482, 604, 512); ctx.closePath(); ctx.fill();
  }
  text('Usa mi código promocional', 615, 56, '#f3f8ee', '400', true);
  text('y ayúdame a crear contenido', 685, 52, '#f3f8ee', '400', true);
  ctx.fillStyle = '#dbe9b9'; ctx.beginPath(); ctx.roundRect(140, 800, 920, 220, 24); ctx.fill();
  text('MI CÓDIGO', 830, 24, '#234b30', '700');
  text(affiliate.code, 870, 112, '#123421', '700');
  const nameSize = fit(affiliate.name.trim(), 46, 20, 950);
  // Long names wrap at the minimum size rather than clipping the exported image.
  ctx.font = `400 ${nameSize}px Arial`;
  const lines: string[] = []; let line = '';
  for (const word of affiliate.name.trim().split(/\s+/)) {
    if (line && ctx.measureText(line + ' ' + word).width > 950) { lines.push(line); line = ''; }
    if (ctx.measureText(word).width > 950) {
      for (const char of word) { if (ctx.measureText(line + char).width > 950) { lines.push(line); line = ''; } line += char; }
    } else line += (line ? ' ' : '') + word;
  }
  if (line) lines.push(line);
  lines.forEach((value, i) => text(value, 1080 + i * (nameSize + 9), nameSize));
  text('¡Gracias por tu apoyo!', 1200, 52, '#dbe9b9', '400', true);
  text('Ingresa el código al preparar tu pago con Mercado Pago.', 1320, 27);
  text('El código no aplica descuentos al comprador.', 1390, 23, '#d6e7bd');
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo generar el PNG.')), 'image/png'));
}
