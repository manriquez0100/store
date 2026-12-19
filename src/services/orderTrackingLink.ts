const FOLIO = /^LBM-[A-F0-9]{10}$/;

export function readOrderTrackingFolio(hash: string): string | null {
  const match = hash.match(/^#\/seguimiento\/(LBM-[A-Fa-f0-9]{10})\/?$/);
  return match && FOLIO.test(match[1].toUpperCase()) ? match[1].toUpperCase() : null;
}

export function orderTrackingLink(folio: string, origin: string): string {
  const normalized = folio.trim().toUpperCase();
  if (!FOLIO.test(normalized)) throw new Error('Folio de seguimiento inválido.');
  return new URL(`/#/seguimiento/${normalized}`, origin).href;
}
