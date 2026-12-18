import type { IoniconName } from '@/types/lecture';

/** Sections of the institution Settings hub (/admin/settings/<key>). `available: false` = no server support yet. */
export const SETTINGS_SECTIONS: { key: string; title: string; icon: IoniconName; desc: string; available: boolean }[] = [
  { key: 'institution', title: 'Institution details', icon: 'business-outline', desc: 'Name and structure on Zuri', available: true },
  { key: 'staff', title: 'Lecturers', icon: 'people-outline', desc: 'Staff ID checks and who teaches what', available: true },
  { key: 'roles', title: 'Roles & permissions', icon: 'key-outline', desc: 'Not available yet', available: false },
  { key: 'notifications', title: 'Notices to students and staff', icon: 'notifications-outline', desc: 'Not available yet', available: false },
  { key: 'audit', title: 'Audit logs', icon: 'list-outline', desc: 'Not available yet', available: false },
  { key: 'integrations', title: 'Integrations', icon: 'git-network-outline', desc: 'Not available yet', available: false },
];
