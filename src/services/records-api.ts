import { apiRequest } from '@/services/api-client';

/**
 * A class's results and school fees (backend migration 073,
 * docs/api/SCHOOL_RECORDS.md). Secondary schools only. Zuri moves no money:
 * fees are what the school set and what it recorded as paid. Amounts are in
 * the currency's smallest unit (kobo).
 */

const enc = encodeURIComponent;

export const TERMS = [1, 2, 3] as const;
export const termName = (t: number) => ['First term', 'Second term', 'Third term'][t - 1] ?? `Term ${t}`;
/** The school year running now, "2026/2027": it starts in September. */
export function sessionNow(now = new Date()): string {
  const y = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${y}/${y + 1}`;
}
/** The term most schools are in now. */
export const termNow = (now = new Date()): number => (now.getMonth() >= 8 ? 1 : now.getMonth() <= 3 ? 2 : 3);

// ─── Results ──────────────────────────────────────────────────────

export type Scores = (number | null)[];
export interface Grade {
  grade: string;
  from: number;
  word: string;
}
export interface ResultSheet {
  class: { id: string; name: string; session: string };
  term: number;
  components: { name: string; max: number }[];
  grades: Grade[];
  published_at: string | null;
  subjects: { lecturer_course_id: string; code: string; title: string; can_edit: boolean }[];
  students: { user_id: string; name: string | null; admission_number: string | null; scores: Record<string, Scores>; teacher_note?: string | null; head_note?: string | null }[];
  can: { publish: boolean; teacher_note: boolean; head_note: boolean };
}
export interface ReportCard {
  id: string;
  school: string | null;
  class_name: string;
  session: string;
  term: number;
  components: { name: string; max: number }[];
  subjects: { code: string; title: string; scores: Scores; total: number | null; grade: string | null; word: string | null; class_average: number | null }[];
  average: number | null;
  teacher_note: string | null;
  head_note: string | null;
}
export interface MarkingClass {
  id: string;
  name: string;
  session: string;
  class_teacher: boolean;
  subjects: string[];
}
export interface SchoolClass {
  id: string;
  name: string;
  class_teacher: { name: string | null } | null;
  student_count: number;
  subject_count: number;
}

const sheet = (classId: string, term: number) => `/academic/school/classes/${enc(classId)}/results/${term}`;
export const getMarkingClasses = async () => (await apiRequest<{ classes?: MarkingClass[] }>('/academic/lecturer/results/classes')).classes ?? [];
export const getSchoolClasses = async (institutionId: string, session: string) =>
  (await apiRequest<{ classes?: SchoolClass[] }>('/academic/school/classes', { query: { institution_id: institutionId, session } })).classes ?? [];
export const getSheet = (classId: string, term: number) => apiRequest<ResultSheet>(sheet(classId, term));
export const saveScores = (classId: string, term: number, course: string, scores: Record<string, Scores>) =>
  apiRequest(`${sheet(classId, term)}/scores`, { method: 'PUT', body: { lecturer_course_id: course, scores } });
export const saveNote = (classId: string, term: number, studentId: string, note: { teacher_note?: string; head_note?: string }) =>
  apiRequest(`${sheet(classId, term)}/notes/${enc(studentId)}`, { method: 'PUT', body: note });
export const publishResults = (classId: string, term: number, anyway: boolean) => apiRequest(`${sheet(classId, term)}/publish`, { method: 'POST', body: { anyway } });
export const unpublishResults = (classId: string, term: number) => apiRequest(`${sheet(classId, term)}/unpublish`, { method: 'POST' });
export const getMyResults = async () => (await apiRequest<{ results?: ReportCard[] }>('/academic/results/mine')).results ?? [];
export const getChildResults = async (linkId: string) => (await apiRequest<{ results?: ReportCard[] }>(`/academic/guardians/children/${enc(linkId)}/results`)).results ?? [];

/** The total once every part is in, else null: half a mark isn't a mark. */
export const totalOf = (scores: Scores | undefined): number | null =>
  scores?.length && scores.every((s) => s !== null) ? Math.round((scores as number[]).reduce((n, s) => n + s, 0) * 10) / 10 : null;
export const gradeOf = (grades: Grade[], total: number | null): Grade | null => (total === null ? null : (grades.find((g) => Math.floor(total + 0.5) >= g.from) ?? null));
/** What someone typed for a score: a number in range, null for empty, or 'bad'. */
export function readScore(text: string, max: number): number | null | 'bad' {
  const s = text.trim().replace(',', '.');
  if (!s) return null;
  if (!/^\d{1,3}(\.\d)?$/.test(s)) return 'bad';
  return Number(s) <= max ? Number(s) : 'bad';
}

// ─── Fees ─────────────────────────────────────────────────────────

export interface Payment {
  id: string;
  receipt_no: number;
  session: string;
  term: number;
  kind: 'payment' | 'discount';
  amount: number;
  method: string | null;
  reference: string | null;
  paid_on: string;
  voided: boolean;
  void_reason: string | null;
}
export interface Bill {
  currency: string;
  how_to_pay: string | null;
  left: number;
  terms: { session: string; term: number; items: { name: string; amount: number }[]; total: number; paid: number; left: number }[];
  payments: Payment[];
}
export interface Owing {
  user_id: string;
  name: string | null;
  admission_number: string | null;
  class_name: string;
  total: number;
  paid: number;
  left: number;
}
export interface FeeStudents {
  currency: string;
  students: Owing[];
  total: number;
  paid: number;
  owing: number;
}

export const METHODS: Record<string, string> = { transfer: 'Bank transfer', cash: 'Cash', card: 'Card', cheque: 'Cheque', other: 'Other' };
export const getChildFees = (linkId: string) => apiRequest<Bill>(`/academic/guardians/children/${enc(linkId)}/fees`);
export const getFeeStudents = (institutionId: string, session: string, term: number) =>
  apiRequest<FeeStudents>('/academic/school/fees/students', { query: { institution_id: institutionId, session, term: String(term) } });
export const getStudentBill = (institutionId: string, studentId: string) =>
  apiRequest<Bill & { name: string | null }>(`/academic/school/fees/students/${enc(studentId)}`, { query: { institution_id: institutionId } });
export const recordPayment = (institutionId: string, studentId: string, p: { session: string; term: number; amount: number; method: string; reference?: string; client_key: string }) =>
  apiRequest(`/academic/school/fees/students/${enc(studentId)}/payments`, { method: 'POST', body: { ...p, kind: 'payment', institution_id: institutionId } });

const SYMBOL: Record<string, string> = { NGN: '₦', USD: '$', GBP: '£', EUR: '€', GHS: 'GH₵', KES: 'KSh ' };
/** 5000000 kobo → "₦50,000". Written by hand: not every phone's engine has every currency. */
export function money(amount: number, currency: string): string {
  const [whole, part] = (Math.abs(amount) / 100).toFixed(2).split('.');
  return `${amount < 0 ? '-' : ''}${SYMBOL[currency] ?? `${currency} `}${whole.replace(/\B(?=(\d{3})+$)/g, ',')}${part === '00' ? '' : `.${part}`}`;
}
/** "50,000" → the smallest unit; null when it isn't an amount above zero. */
export function readMoney(text: string): number | null {
  const s = text.replace(/[,\s₦$£€]/g, '');
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(s)) return null;
  const n = Math.round(Number(s) * 100);
  return n > 0 ? n : null;
}
