import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth';
import { QueryProvider } from '@/lib/query-provider';
import { ToastProvider } from '@/lib/toast';

export const metadata: Metadata = {
  title: 'دفاتر — حسابات وفواتير ومخازن',
  description: 'نظام محاسبة وفواتير ومخازن',
  appleWebApp: { capable: true, title: 'دفاتر' },
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
};

// حجم الخط المختار (lib/nav-layout.ts) يُطبَّق قبل أول رسم، فلا يتغير الحجم أمام المستخدم
const FONT_SCRIPT = `try{var f=localStorage.getItem('dafater-font-size');if(f==='small'||f==='medium')document.documentElement.dataset.font=f}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: FONT_SCRIPT }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&family=Tajawal:wght@400;500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <QueryProvider>
          <AuthProvider>
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
