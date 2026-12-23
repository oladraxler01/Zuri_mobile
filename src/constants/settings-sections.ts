import type { IoniconName } from '@/types/lecture';
import { capital, type SchoolWords } from '@/utils/school-words';

/** Sections of the institution Settings hub (/admin/settings/<key>). `available: false` = no server support yet. */
export const settingsSections = (words: SchoolWords): { key: string; title: string; icon: IoniconName; desc: string; available: boolean }[] => [
  { key: 'institution', title: `${capital(words.institution)} details`, icon: 'business-outline', desc: 'Name and structure on Zuri', available: true },
  { key: 'staff', title: capital(words.teachers), icon: 'people-outline', desc: 'Staff ID checks and who teaches what', available: true },
  { key: 'roles', title: 'Roles & permissions', icon: 'key-outline', desc: 'Not available yet', available: false },
  { key: 'notifications', title: 'Notices to students and staff', icon: 'notifications-outline', desc: 'Send a notice and see what was sent', available: true },
  { key: 'audit', title: 'Audit log', icon: 'list-outline', desc: 'Who did what, and when', available: true },
  { key: 'integrations', title: 'Integrations', icon: 'git-network-outline', desc: 'Not available yet', available: false },
];
