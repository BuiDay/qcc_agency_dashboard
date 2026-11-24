export enum WorkspaceRole {
  Admin = 'admin',
  Leader = 'leader',
  Designer = 'designer',
  Editor = 'editor',
  ContentWriter = 'content_writer',
  Client = 'client',
}

/** Vai trò làm việc trong dự án (không phải Admin/Client). Quyền leader thật vẫn xét theo từng dự án. */
export const WORKSPACE_STAFF_ROLES: readonly WorkspaceRole[] = [
  WorkspaceRole.Leader,
  WorkspaceRole.Designer,
  WorkspaceRole.Editor,
  WorkspaceRole.ContentWriter,
];

export function isWorkspaceStaffRole(role: WorkspaceRole): boolean {
  return WORKSPACE_STAFF_ROLES.includes(role);
}

export enum ProjectRole {
  Leader = 'leader',
  Member = 'member',
}
