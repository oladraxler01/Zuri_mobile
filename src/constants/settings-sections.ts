import type { SchoolPermission } from '@/services/access-api';
import type { IoniconName } from '@/types/lecture';

/** Sections of the institution Settings hub (/admin/settings/<key>). `available: false` = no server support yet. */
export const SETTINGS_SECTIONS: { key: string; title: string; icon: IoniconName; desc: string; available: boolean; needs?: SchoolPermission; href?: string }[] = [
  { key: 'institution', title: 'Institution details', icon: 'business-outline', desc: 'Name and structure on Zuri', available: true },
  { key: 'staff', title: 'Lecturers', icon: 'people-outline', desc: 'Staff ID checks and who teaches what', available: true, needs: 'staff.view', href: '/admin/lecturers' },
  { key: 'roles', title: 'Roles', icon: 'key-outline', desc: 'Who helps run the school, and what they can see', available: true, needs: 'people.appoint', href: '/admin/people' },
  { key: 'notifications', title: 'Notices', icon: 'notifications-outline', desc: 'Send a notice and see what was sent', available: true, needs: 'notices.view' },
  { key: 'audit', title: 'Activity log', icon: 'list-outline', desc: 'Who did what, and when', available: true, needs: 'audit.view' },
  { key: 'integrations', title: 'Integrations', icon: 'git-network-outline', desc: 'Not available yet', available: false },
];
