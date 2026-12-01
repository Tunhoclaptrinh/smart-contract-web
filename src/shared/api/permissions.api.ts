import type { PermissionMatrix, PermissionScope, Role } from "@scw/contracts";
import { platform } from "./platform";

export const permissionMatrixKey = (userId?: string) =>
  ["permission-matrix", userId] as const;
export type EditableScope = PermissionScope | "none";
export interface PermissionRevision {
  id: string;
  version: number;
  createdAt: string;
  actorId: string;
  actorRole: Role;
  reason: string;
  changes: {
    role: Role;
    permissionKey: string;
    before: EditableScope;
    after: EditableScope;
  }[];
}
export const getEffectiveMatrix = () =>
  platform.get<PermissionMatrix>("/permissions/effective");
export const getAdminMatrix = () =>
  platform.get<PermissionMatrix>("/permissions/matrix");
export const getPermissionHistory = () =>
  platform.get<PermissionRevision[]>("/permissions/matrix/history");
export const updatePermission = (input: {
  role: Role;
  permissionKey: string;
  scope: EditableScope;
  reason: string;
  version: number;
}) =>
  platform.put<PermissionMatrix>(
    `/permissions/matrix/${encodeURIComponent(input.role)}/${encodeURIComponent(input.permissionKey)}`,
    { scope: input.scope, reason: input.reason, version: input.version },
  );
export const resetPermissions = (reason: string, version: number) =>
  platform.post<PermissionMatrix>("/permissions/matrix/reset", {
    reason,
    version,
  });

export function grantsFor(
  matrix: PermissionMatrix | undefined,
  role: Role,
): string[] {
  return (
    matrix?.modules.flatMap((module) =>
      module.permissions
        .filter((permission) => permission.grants[role])
        .map((permission) => permission.key),
    ) ?? []
  );
}
