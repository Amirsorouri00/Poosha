import './globals.css';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = { title: 'پوشا · کمد و استایلیست شخصی', description: 'کمد دیجیتال و استایلیست هوشمند فارسی' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#f6f3ee' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
