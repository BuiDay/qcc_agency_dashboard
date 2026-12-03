import Image from 'next/image';
import logoColor from '@/assets/logo-color-trim.png';
import logoWhite from '@/assets/logo-white-trim.png';
import { cn } from '@/lib/utils';

/**
 * Logo QCC Mastery Agency.
 * tone="white": trên nền tối (sidebar, khung xanh trang đăng nhập); tone="color": trên nền sáng.
 * Chiều cao do className quyết định (mặc định h-9), chiều rộng tự theo tỉ lệ.
 */
export function BrandLogo({ tone = 'color', className, priority }: { tone?: 'color' | 'white'; className?: string; priority?: boolean }) {
  return (
    <Image
      src={tone === 'white' ? logoWhite : logoColor}
      alt="QCC Mastery Agency"
      priority={priority}
      className={cn('h-9 w-auto select-none', className)}
    />
  );
}
