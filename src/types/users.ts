export interface UserPermissions {
  canView: boolean;
  canUpload: boolean;
  canEdit: boolean;
  canDelete: boolean;
  isAdmin: boolean;
}

export type PermissionKey = keyof UserPermissions;

export type UserPermissionPreset =
  | 'viewer'
  | 'uploader'
  | 'editor'
  | 'full_operator'
  | 'admin'
  | 'custom';

export interface AppUser extends UserPermissions {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CreateUserInput extends UserPermissions {
  email: string;
  fullName: string;
  password: string;
  isActive?: boolean;
}

export interface UpdateUserInput extends Partial<UserPermissions> {
  userId: string;
  fullName?: string;
  password?: string;
  isActive?: boolean;
}
