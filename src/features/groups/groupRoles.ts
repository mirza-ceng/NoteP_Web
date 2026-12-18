import type { GroupMemberResponse, GroupResponse, GroupRole } from '@/types/api';

export const GROUP_ROLE_LABELS: Record<GroupRole, string> = {
  OWNER: 'Kurucu',
  ADMIN: 'Yönetici',
  MEMBER: 'Üye',
  VIEWER: 'İzleyici',
};

export const GROUP_ROLE_BADGE_TONE: Record<GroupRole, 'quink' | 'marker' | 'neutral'> = {
  OWNER: 'quink',
  ADMIN: 'marker',
  MEMBER: 'neutral',
  VIEWER: 'neutral',
};

export function getMyGroupRole(
  group: Pick<GroupResponse, 'members' | 'ownerId'> | undefined,
  currentUserId: number,
): GroupRole | undefined {
  if (!group) return undefined;
  const member = group.members?.find((m) => m.id === currentUserId);
  if (member?.role) return member.role;
  if (group.ownerId != null && group.ownerId === currentUserId) return 'OWNER';
  return undefined;
}

export function canShareToGroup(role: GroupRole | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MEMBER';
}

export function canCreateInvite(role: GroupRole | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN' || role === 'MEMBER';
}

export function canManageInvites(role: GroupRole | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export function canModeratePages(role: GroupRole | undefined): boolean {
  return role === 'OWNER' || role === 'ADMIN';
}

export function canKickMember(
  myRole: GroupRole | undefined,
  target: Pick<GroupMemberResponse, 'id' | 'role'>,
  currentUserId: number,
): boolean {
  if (target.id === currentUserId) return false;
  if (myRole === 'OWNER') return target.role !== 'OWNER';
  if (myRole === 'ADMIN') return target.role === 'MEMBER' || target.role === 'VIEWER';
  return false;
}

export function canChangeMemberRole(
  myRole: GroupRole | undefined,
  target: Pick<GroupMemberResponse, 'id' | 'role'>,
  currentUserId: number,
): boolean {
  return myRole === 'OWNER' && target.id !== currentUserId && target.role !== 'OWNER';
}

export function canTransferOwnership(
  myRole: GroupRole | undefined,
  target: Pick<GroupMemberResponse, 'id'>,
  currentUserId: number,
): boolean {
  return myRole === 'OWNER' && target.id !== currentUserId;
}

export function buildInviteUrl(
  token: string,
  baseUrl: string = import.meta.env.BASE_URL ?? '/',
  origin: string = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '',
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  return `${origin}${normalizedBase}/groups/join?token=${encodeURIComponent(token)}`;
}
