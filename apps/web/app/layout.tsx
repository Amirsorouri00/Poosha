import './globals.css';
import type { Metadata, Viewport } from 'next';
import Pwa from './Pwa';

export const metadata: Metadata = {
  title: 'پوشا · کمد و استایلیست شخصی', description: 'کمد دیجیتال و استایلیست هوشمند فارسی',
  manifest: './manifest.webmanifest', icons: { icon: './icon-192.png', apple: './apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'پوشا', statusBarStyle: 'default' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#ffffff' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <meta name="claude:search" content="Poosha, a Persian right-to-left digital wardrobe and personal stylist app. Add clothes to a closet, get outfit suggestions for occasions like work or a party, lock or exclude pieces, save looks and plan them on a calendar. Mobile-first: light-grey ground, white product cards, a centred wordmark header with today's date, and a floating black dock with a silver stylist orb. Installable as a PWA and works offline." />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vazirmatn@33.0.3/Vazirmatn-font-face.css" />
      </head>
      <body>{children}<Pwa /></body>
    </html>
  );
}
