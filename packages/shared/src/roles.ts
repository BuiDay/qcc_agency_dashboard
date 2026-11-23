export enum WorkspaceRole {
  Admin = 'admin',
  Leader = 'leader',
  Content = 'content',
  Edit = 'edit',
  Design = 'design',
  Staff = 'staff',
  Client = 'client',
}

export function isWorkspaceStaffRole(role: WorkspaceRole): boolean {
  return [
    WorkspaceRole.Leader,
    WorkspaceRole.Content,
    WorkspaceRole.Edit,
    WorkspaceRole.Design,
    WorkspaceRole.Staff,
  ].includes(role);
}

export enum ProjectRole {
  Leader = 'leader',
  Member = 'member',
}
