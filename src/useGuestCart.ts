import { useEffect, useState } from 'react';
import { CART_KEY, parseCart } from './services/guestCart';
import type { Book } from './types';

export function useGuestCart() {
  const [cart, setCart] = useState<Book[]>(() => {
    try { return parseCart(localStorage.getItem(CART_KEY)); } catch { return []; }
  });
  const [storageWarning, setStorageWarning] = useState('');
  useEffect(() => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); setStorageWarning(''); }
    catch { setStorageWarning('Tu navegador no permite guardar el carrito. Se conservará solo mientras esta página esté abierta.'); }
  }, [cart]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === CART_KEY || event.key === null) setCart(parseCart(event.newValue));
    };
    addEventListener('storage', sync);
    return () => removeEventListener('storage', sync);
  }, []);
  return { cart, setCart, storageWarning };
}
