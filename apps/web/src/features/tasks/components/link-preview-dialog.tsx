'use client';

import { useState } from 'react';
import { AttachmentProvider } from '@qcc/shared';
import { ExternalLink, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface LinkPreviewDialogProps {
  /** null = đóng */
  link: { name: string; url: string; embedUrl: string; provider: AttachmentProvider } | null;
  providerLabel: string;
  providerIcon: React.ReactNode;
  onClose: () => void;
}

/**
 * Xem nhanh tài liệu Google ngay trong app (iframe, chế độ xem).
 * Không đọc được nội dung iframe khác domain → không biết chắc có lỗi quyền hay không, nên luôn hiện gợi ý + nút mở tab Google.
 */
export function LinkPreviewDialog({ link, providerLabel, providerIcon, onClose }: LinkPreviewDialogProps) {
  const [loaded, setLoaded] = useState(false);

  return (
    <Dialog
      open={Boolean(link)}
      onOpenChange={(open) => {
        if (!open) {
          setLoaded(false);
          onClose();
        }
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex h-[100svh] max-h-none w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[88svh] sm:w-[92vw] sm:max-w-6xl sm:rounded-2xl"
      >
        {link ? (
          <>
            <header className="flex items-center gap-3 border-b bg-card px-4 py-3">
              {providerIcon}
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate text-sm font-bold">{link.name}</DialogTitle>
                <DialogDescription className="truncate text-xs">
                  {providerLabel} · Chế độ xem – muốn sửa hãy mở trong Google
                </DialogDescription>
              </div>
              <Button size="sm" asChild>
                <a href={link.url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink />
                  <span className="hidden sm:inline">Mở trong Google</span>
                </a>
              </Button>
              <Button variant="ghost" size="icon" className="size-9" aria-label="Đóng" onClick={onClose}>
                <X />
              </Button>
            </header>

            <div className="relative flex-1 bg-muted">
              {!loaded ? (
                <div className="absolute inset-0 grid place-items-center">
                  <span className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />Đang tải tài liệu…
                  </span>
                </div>
              ) : null}
              <iframe
                key={link.embedUrl}
                src={link.embedUrl}
                title={link.name}
                onLoad={() => setLoaded(true)}
                className={cn('size-full border-0 bg-white transition-opacity', loaded ? 'opacity-100' : 'opacity-0')}
                allow="autoplay; fullscreen; clipboard-write"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>

            <footer className="border-t bg-card px-4 py-2 text-xs text-muted-foreground">
              Không xem được? Có thể tài khoản Google của bạn chưa được chia sẻ file này, hoặc trình duyệt chặn đăng nhập
              trong khung nhúng – bấm <b>Mở trong Google</b> hoặc nhờ người gửi link chia sẻ quyền xem.
            </footer>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
