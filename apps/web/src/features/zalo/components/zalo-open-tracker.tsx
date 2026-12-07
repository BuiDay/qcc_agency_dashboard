'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { markZaloOpened } from '@/features/zalo/api/zalo-api';

/**
 * Link trong tin Zalo có ?z=<id> → báo API "đã mở" (kèm đánh dấu thông báo đã đọc) rồi xoá tham số khỏi URL.
 * Gắn 1 lần ở layout khu nội bộ.
 */
export function ZaloOpenTracker() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const sent = useRef<string | null>(null);
  const deliveryId = params.get('z');

  useEffect(() => {
    if (!deliveryId || sent.current === deliveryId) return;
    sent.current = deliveryId;
    void markZaloOpened(deliveryId).catch(() => undefined);
    const next = new URLSearchParams(params.toString());
    next.delete('z');
    const query = next.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [deliveryId, params, pathname, router]);

  return null;
}
