'use client';
import { useEffect } from 'react';
/** Registers the offline service worker (production builds only, so dev reloads stay fresh). */
export default function Pwa() {
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') navigator.serviceWorker.register('./sw.js').catch(() => {});
  }, []);
  return null;
}
