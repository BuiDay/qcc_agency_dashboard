import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { AuthProvider } from '@/features/auth/auth-provider';
import './globals.css';
import './legacy.css';

// Inter có bộ ký tự tiếng Việt đầy đủ, rõ ở cỡ chữ nhỏ (giao diện mật độ cao)
const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'QCC Agency',
    template: '%s | QCC Agency',
  },
  description: 'Quản lý công việc và quy trình dự án của QCC Agency.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={inter.variable}>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
