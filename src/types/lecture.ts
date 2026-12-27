import type { Ionicons } from '@expo/vector-icons';

export type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

/** Where a lecture is in the pipeline: record → upload → process → ready. */
/** 'waiting' = saved, not on Zuri yet; carries on by itself once there is a connection (and the recording is uploaded). */
export type LectureStatus = 'waiting' | 'uploading' | 'processing' | 'ready' | 'failed';

export interface TranscriptSegment {
  /** seconds from the start of the recording */
  start: number;
  end: number;
  text: string;
}

export interface LectureConcept {
  id: string;
  title: string;
  summary: string;
  icon: IoniconName;
}

export interface KnowledgeGap {
  concept: string;
  reason: string;
  explanation?: string;
}

export interface LectureQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Flashcard {
  question: string;
  answer: string;
}

export interface NoteSection {
  heading: string;
  points: string[];
}

export interface LectureAnalysis {
  /** 'sample' = placeholder content while the backend isn't connected */
  source: 'sample' | 'server';
  /** Topic of the lecture, e.g. "Introduction to Dynamic Programming" */
  title: string;
  summary: string;
  transcript: TranscriptSegment[];
  concepts: LectureConcept[];
  knowledgeGap?: KnowledgeGap;
  questions: LectureQuestion[];
  flashcards: Flashcard[];
  notes: NoteSection[];
  /** Set when the transcript is saved but Zuri couldn't make notes yet (why). */
  notesPending?: string;
  /** Things the lecturer asked students to do (online class notes). */
  todos?: LectureTodo[];
}

export interface LectureTodo {
  text: string;
  /** YYYY-MM-DD when the lecturer gave a date */
  dueDate?: string;
}

export interface Lecture {
  id: string;
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  /** ISO timestamp when recording finished */
  createdAt: string;
  durationSeconds: number;
  audioUri?: string;
  /** Transcript written live on the phone while recording (speech recognition). */
  liveTranscript?: TranscriptSegment[];
  /** liveTranscript was made by Zuri from the uploaded recording, not while recording. */
  transcribedByZuri?: boolean;
  /** Extra audio files when live transcription restarted mid-lecture. */
  extraAudioUris?: string[];
  /** The copy of the recording on Zuri's server. Missing = not synced yet. */
  backup?: {
    state: 'synced' | 'refused';
    /** Id on the server (needed to share it). */
    id?: string;
    /** When Zuri deletes its copy (ISO time). */
    until?: string;
    /** Why the server wouldn't take it. */
    error?: string;
  };
  /** Lecture-clock second where each audio file starts: [audioUri, ...extraAudioUris]. */
  audioPartStarts?: number[];
  status: LectureStatus;
  /** 0–1 progress of the current stage, when known */
  progress?: number;
  error?: string;
  /** Id of this upload on the Zuri server, once created */
  serverId?: string;
  /** true once the file itself is on Zuri's storage */
  uploaded?: boolean;
  analysis?: LectureAnalysis;
  /** set once the user has seen the "processing complete" screen */
  seenAt?: string;
  quizBest?: { score: number; total: number };
  /** An online class captured on the web or by the meeting bot (server class session id). */
  classSessionId?: string;
}
