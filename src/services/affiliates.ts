import { cloudCall } from './mercadoPago';
export type Affiliate = { code: string; name: string; photoDataUrl?: string };
export const affiliateTerms = 'referrals-v2';
export const affiliatePopupHiddenKey = 'lbm-affiliate-popup-hidden';
export function hideAffiliatePopup() {
  try { localStorage.setItem(affiliatePopupHiddenKey, 'true'); return true; }
  catch { return false; }
}
export function validAffiliateCode(value: string) { return /^[A-Z0-9]{1,5}$/.test(value); }
export function shouldInviteAffiliate(location: { search: string }) {
  if (new URLSearchParams(location.search).has('pedido')) return false;
  // Closing only affects this visit; the explicit opt-out persists in this browser.
  try { return localStorage.getItem(affiliatePopupHiddenKey) !== 'true'; }
  catch { return true; }
}
async function call<T>(path: string, data = {}): Promise<T> {
  let result;
  try { result = await cloudCall('/affiliates/' + path, data); }
  catch (cause) {
    if (path !== 'recover' && (cause as Error & {status?: number}).status === 404)
      throw new Error('El servicio de afiliados no está disponible en este momento. Inténtalo de nuevo en unos minutos.');
    throw cause;
  }
  if (!result) throw new Error('El programa de afiliados requiere el servicio de pagos en la nube. Contacta a la librería.');
  return result as T;
}
export function myAffiliate() { return call<{ affiliate: Affiliate | null }>('me'); }
export function updateAffiliatePhoto(photoDataUrl: string) { return call<Affiliate>('photo', {photoDataUrl}); }
export type AffiliateSearchKind = 'email' | 'phone' | 'name' | 'code';
export function recoverAffiliate(kind: AffiliateSearchKind, value: string) {
  value = value.trim();
  if (!value || value.length > 200) throw new Error('Escribe el dato completo que registraste.');
  return call<Affiliate>('recover', {kind, value});
}
export function lookupAffiliate(code: string) {
  if (!validAffiliateCode(code)) throw new Error('Usa de 1 a 5 letras mayúsculas o números.');
  return call<Affiliate>('lookup', { code });
}
export function registerAffiliate(data: { name: string; phone: string; email: string; code: string; consent: boolean; photoDataUrl?: string }) {
  if (!validAffiliateCode(data.code)) throw new Error('Usa de 1 a 5 letras mayúsculas o números.');
  return call<Affiliate>('register', { ...data, termsVersion: affiliateTerms });
}
