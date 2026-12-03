import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import { AuthProvider } from '@/features/auth/auth-provider';
import './globals.css';

// Be Vietnam Pro: font nhận diện QCC, thiết kế cho tiếng Việt, có nét đậm 800 cho tiêu đề
const beVietnam = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-be-vietnam',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'QCC Mastery Agency',
    template: '%s | QCC Mastery Agency',
  },
  description: 'Quản lý công việc và quy trình dự án của QCC Mastery Agency.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnam.variable}>
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
