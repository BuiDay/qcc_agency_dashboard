'use client';

import { WorkspaceRole } from '@qcc/shared';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth/auth-provider';
import {
  createMember,
  listMembers,
  MembersApiError,
  updateMember,
  WorkspaceMember,
} from '@/features/members/api/members-api';

/** Lỗi API nhân sự → câu tiếng Việt (email trùng trả CONFLICT) */
export function memberError(error: unknown): string {
  if (!(error instanceof MembersApiError)) return 'Đã xảy ra lỗi. Vui lòng thử lại.';
  if (error.status === 0) return 'Không thể kết nối máy chủ. Vui lòng thử lại.';
  if (error.status === 401) return 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.';
  if (error.status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
  if (error.message === 'CONFLICT' || error.status === 409) return 'Email này đã được sử dụng.';
  if (error.status === 400) return 'Thông tin chưa hợp lệ. Mật khẩu cần ít nhất 12 ký tự.';
  return 'Không thể tải hoặc cập nhật nhân sự. Vui lòng thử lại.';
}

export interface MemberInput {
  name: string;
  email: string;
  password: string;
  role: WorkspaceRole;
}

/** Nhân sự workspace – chỉ Admin dùng được (API chặn role khác) */
export function useMembers() {
  const { member, user } = useAuth();
  const isAdmin = member?.role === WorkspaceRole.Admin;
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setMembers(await listMembers());
    } catch (loadError) {
      setError(memberError(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  /** Trả về '' nếu thành công, ngược lại là thông báo lỗi để hiện trong form */
  async function run(action: () => Promise<void>, success: string): Promise<string> {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      await load();
      return '';
    } catch (actionError) {
      return memberError(actionError);
    } finally {
      setBusy(false);
    }
  }

  return {
    members, loading, error, busy, isAdmin, currentUserId: user?.id, load,
    create: (input: MemberInput) =>
      run(() => createMember({ ...input, name: input.name.trim(), email: input.email.trim().toLowerCase() }), 'Đã tạo tài khoản'),
    update: (target: WorkspaceMember, input: MemberInput) =>
      run(
        () =>
          updateMember(target.id, {
            name: input.name.trim(),
            email: input.email.trim().toLowerCase(),
            // Không tự đổi vai trò của chính mình
            ...(target.userId === user?.id ? {} : { role: input.role }),
            ...(input.password ? { password: input.password } : {}),
          }),
        'Đã cập nhật nhân sự',
      ),
    setActive: (target: WorkspaceMember, active: boolean) =>
      run(() => updateMember(target.id, { active }), active ? 'Đã kích hoạt lại tài khoản' : 'Đã tạm ngưng tài khoản'),
  };
}
