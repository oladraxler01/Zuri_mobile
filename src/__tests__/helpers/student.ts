/** What a student's phone holds: a normal amount, or far too much with the longest and oddest names. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Lecture } from '@/types/lecture';
import type { Material } from '@/types/material';
import type { Assessment } from '@/types/planner';
import type { Paper, ResearchProject } from '@/types/research';
import { STORAGE_KEYS } from '@/utils/storage';
import { disk } from './files';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const;
const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

export async function fillPhone(user: string, amount: number, name: (what: string, i: number) => string) {
  const many = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
  const questions = many(5, (i) => ({ id: `q${i}`, question: name('question', i), options: ['a', 'b', 'c'], correctIndex: 0, explanation: name('why', i) }));
  const concepts = many(4, (i) => ({ id: `k${i}`, title: name('idea', i), summary: name('summary', i), icon: 'bulb-outline' as const }));
  const courses = many(Math.min(amount, 40), (i) => ({ id: `c${i}`, serverId: `srv-c${i}`, code: `CSC ${300 + i}`, title: name('course', i), units: 3, catalogue: true, onAcademic: true, pendingSync: false }));
  const timetable = many(Math.min(amount, 60), (i) => ({ id: `s${i}`, serverId: `srv-s${i}`, courseId: `c${i % courses.length}`, courseCode: `CSC ${300 + (i % courses.length)}`, day: DAYS[i % 5], startTime: `${String(8 + (i % 4)).padStart(2, '0')}:00 AM`, endTime: '12:30 PM', venue: name('hall', i), pendingSync: false }));
  const lectures: Lecture[] = many(amount, (i) => ({
    id: `l${i}`,
    courseId: `c${i % courses.length}`,
    courseCode: `CSC ${300 + (i % courses.length)}`,
    courseTitle: name('course', i),
    createdAt: at(-i),
    durationSeconds: 3600,
    status: (['ready', 'waiting', 'failed', 'ready'] as const)[i % 4],
    ...(i % 4 === 2 ? { error: 'No' } : {}),
    liveTranscript: [{ start: 0, end: 60, text: name('words', i) }],
    analysis: i % 4 === 1 ? undefined : { source: 'server', title: name('lecture', i), summary: name('summary', i), transcript: [{ start: 0, end: 60, text: name('words', i) }], concepts, questions, flashcards: [{ question: 'f', answer: 'b' }], notes: [{ heading: 'Key points', points: [name('point', i)] }] },
  }));
  const materials: Material[] = many(amount, (i) => ({
    id: `m${i}`, serverId: `srv-m${i}`, uploaded: true, courseId: `c${i % courses.length}`, courseCode: `CSC ${300 + (i % courses.length)}`,
    name: `${name('file', i)}.pdf`, mimeType: 'application/pdf', uri: `file:///doc/materials/m${i}.pdf`, addedAt: at(-i), category: 'notes', visibility: 'private', status: 'ready',
    analysis: { source: 'server', title: name('file', i), summary: name('summary', i), concepts, questions, passages: [{ id: 'p', location: 'Page 1', text: name('passage', i) }] },
  }));
  const assessments: Assessment[] = many(amount, (i) => ({ id: `a${i}`, kind: (['assignment', 'test', 'exam', 'project'] as const)[i % 4], courseId: `c${i % courses.length}`, courseCode: `CSC ${300 + (i % courses.length)}`, title: name('deadline', i), dueAt: at((i % 60) - 5), status: 'todo', steps: [{ id: 'x', text: name('step', i), done: false }], createdAt: at(-9) }));
  const chats = many(amount, (i) => ({ id: `chat${i}`, title: name('chat', i), scope: {}, messages: [{ id: 'u', role: 'user', text: name('ask', i), at: at(-1) }, { id: 'z', role: 'assistant', text: name('answer', i), at: at(-1) }], createdAt: at(-i), updatedAt: at(-i), saved: false }));
  const events = many(amount * 3, (i) => ({ id: `e${i}`, at: at(-(i % 40)), type: 'quiz_answer', courseId: `c${i % courses.length}`, courseCode: 'CSC 300', concept: name('idea', i % 4), correct: i % 2 === 0, minutes: 5 }));
  const papers: Paper[] = many(Math.min(amount, 60), (i) => ({ id: `W${i}`, title: name('paper', i), authors: [name('author', i)], year: 2020, citedBy: 3, referencesCount: 4, topics: ['t'], abstract: name('abstract', i) }));
  const project: ResearchProject = { id: 'p0', title: name('project', 0), question: name('question', 0), keywords: ['k'], sourceIds: papers.map((p) => p.id), evidence: [], notes: [], themes: [], citationStyle: 'apa', createdAt: at(-3), updatedAt: at(-1), archived: false } as unknown as ResearchProject;

  await AsyncStorage.setItem('lexi.owner.v1', user);
  const put = (key: string, value: unknown) => disk.set(`file:///doc/store/${key}.json`, JSON.stringify(value));
  put(STORAGE_KEYS.academic, { studentName: name('name', 0), courses, timetable, goals: [], semester: 'First Semester', level: '300L', department: 'Computer Science', university: 'UNILAG', preferences: {} });
  put(STORAGE_KEYS.lectures, lectures);
  put(STORAGE_KEYS.materials, materials);
  put(STORAGE_KEYS.planner, { assessments, calendar: [] });
  put('lexi.conversations.v1', chats);
  put('lexi.progress.v1', events);
  put('lexi.research.v1', { papers: Object.fromEntries(papers.map((p) => [p.id, p])), saved: papers.map((p) => p.id), projects: [project] });
}
