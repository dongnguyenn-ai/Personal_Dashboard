import type { Metadata, Viewport } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/providers/ThemeProvider';
import { AppDataProvider } from '@/components/providers/AppDataProvider';
import { PomodoroProvider } from '@/components/providers/PomodoroProvider';
import { AppShell } from '@/components/layout/AppShell';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam-pro',
});

export const metadata: Metadata = {
  title: 'Nhịp Sống — Quản Lý Cá Nhân',
  description:
    'Ứng dụng quản lý cá nhân lấy Lịch làm trung tâm: việc cần làm, học tập, kế hoạch 12 tuần, dinh dưỡng AI, thiền và chi tiêu.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#2f6f5e',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body className={`${beVietnamPro.className} antialiased`}>
        <ThemeProvider>
          <AppDataProvider>
            <PomodoroProvider>
              <AppShell>{children}</AppShell>
            </PomodoroProvider>
          </AppDataProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
