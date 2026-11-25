'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { WorkspaceRole } from '@qcc/shared';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthApiError, login } from '../api/auth-api';
import { useAuth } from '../auth-provider';

type FieldErrors = {
  email?: string;
  password?: string;
};

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/** Trang đầu sau đăng nhập: Admin → Tổng quan, còn lại → Việc của tôi */
function homePath(role?: WorkspaceRole | null) {
  return role === WorkspaceRole.Admin ? '/dashboard' : '/my-tasks';
}

export function LoginForm() {
  const router = useRouter();
  const { setSession, status, member } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (status === 'authenticated') {
      router.replace(homePath(member?.role));
    }
  }, [router, status, member?.role]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim();
    const nextErrors: FieldErrors = {};

    if (!normalizedEmail) {
      nextErrors.email = 'Vui lòng nhập email.';
    } else if (!isValidEmail(normalizedEmail)) {
      nextErrors.email = 'Vui lòng nhập email hợp lệ.';
    }
    if (!password) nextErrors.password = 'Vui lòng nhập mật khẩu.';

    setErrors(nextErrors);
    setSubmitError('');
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      const session = await login(normalizedEmail, password);
      setSession(session);
      setPassword('');
      router.replace(homePath(session.member?.role));
    } catch (error) {
      setPassword('');
      if (!(error instanceof AuthApiError)) throw error;

      if (error.status === 401) {
        setSubmitError(
          'Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.',
        );
      } else if (error.status === 0) {
        setSubmitError('Chưa thể kết nối. Vui lòng thử lại sau.');
      } else if (error.status >= 500) {
        setSubmitError('Hệ thống đang gặp sự cố. Vui lòng thử lại sau.');
      } else {
        setSubmitError('Chưa thể đăng nhập. Vui lòng kiểm tra lại thông tin.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  function clearFieldError(field: keyof FieldErrors) {
    setErrors((current) => ({ ...current, [field]: undefined }));
    setSubmitError('');
  }

  return (
    <main className="grid min-h-svh bg-background lg:grid-cols-[1fr_minmax(0,32rem)]">
      {/* Giới thiệu (máy tính) */}
      <section aria-label="Giới thiệu" className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 size-96 rounded-full bg-highlight/20 blur-3xl" />
        <Brand light />
        <div className="relative max-w-md space-y-5">
          <h2 className="page-title text-4xl leading-tight">
            Mọi việc của agency, <br />một bảng duy nhất.
          </h2>
          <ul className="space-y-3 text-sm text-primary-foreground/85">
            {[
              'Giao việc, tiếp nhận và nộp duyệt rõ ràng – không còn hỏi qua Zalo.',
              'Theo dõi task chờ khách duyệt bao nhiêu ngày, ai đang quá tải.',
              'Nghiệm thu theo đợt, báo cáo lưu lại tự động.',
            ].map((item) => (
              <li key={item} className="flex gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-highlight" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-primary-foreground/60">QCC Agency · Workspace nội bộ</p>
      </section>

      {/* Form đăng nhập */}
      <section aria-labelledby="login-title" className="flex flex-col justify-center bg-card px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm space-y-8">
          <div className="lg:hidden"><Brand /></div>
          <div className="space-y-1.5">
            <p className="eyebrow">Chào mừng trở lại</p>
            <h1 id="login-title" className="page-title text-4xl">Đăng nhập<span className="text-primary">.</span></h1>
            <p className="text-sm text-muted-foreground">Dùng tài khoản do Admin của agency cấp.</p>
          </div>

          {submitError ? (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2.5 text-sm text-danger">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              {submitError}
            </div>
          ) : null}

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="ten@congty.com"
                className="h-10"
                value={email}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'email-error' : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  clearFieldError('email');
                }}
              />
              {errors.email ? <p id="email-error" className="text-xs text-danger">{errors.email}</p> : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Mật khẩu</Label>
              <div className="relative">
                <Input
                  id="password"
                  autoComplete="current-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Nhập mật khẩu"
                  className="h-10 pr-10"
                  value={password}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'password-error' : undefined}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    clearFieldError('password');
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute top-1/2 right-1 size-8 -translate-y-1/2 text-muted-foreground"
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff /> : <Eye />}
                </Button>
              </div>
              {errors.password ? <p id="password-error" className="text-xs text-danger">{errors.password}</p> : null}
            </div>
            <Button type="submit" className="h-10 w-full" disabled={isSubmitting}>
              {isSubmitting ? <><Loader2 className="animate-spin" />Đang đăng nhập…</> : 'Đăng nhập'}
            </Button>
          </form>
          <p className="text-center text-xs text-muted-foreground">Quên mật khẩu? Liên hệ Admin của agency để đặt lại.</p>
        </div>
      </section>
    </main>
  );
}

function Brand({ light }: { light?: boolean }) {
  return (
    <div className="relative flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-highlight text-base font-extrabold text-highlight-foreground">Q</span>
      <span className={light ? 'text-[15px] tracking-[0.12em] text-white' : 'text-[15px] tracking-[0.12em]'}>
        <b className="font-extrabold">QCC</b> <span className="font-medium">AGENCY</span>
      </span>
    </div>
  );
}
