import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'پوشا · کمد و استایلیست شخصی', description: 'کمد دیجیتال و استایلیست هوشمند فارسی' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f6f3ee' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <meta name="claude:search" content="Poosha, a Persian right-to-left digital wardrobe and personal stylist app. Add clothes to a closet, get outfit suggestions for occasions like work or a party, lock or exclude pieces, save looks and plan them on a calendar. Mobile-first with a cream and navy look, similar to closet and outfit-planner apps." />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/vazirmatn@33.0.3/Vazirmatn-font-face.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
