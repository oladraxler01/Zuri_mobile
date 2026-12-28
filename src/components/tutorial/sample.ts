/**
 * The made-up class the student tutorial is played on. Nothing is recorded, sent or saved.
 * `ideas[i]` comes from `heard[i]`, which is what tapping an idea shows.
 */
export const SAMPLE = {
  heard: ['A search tree keeps smaller values on the left.', 'So each comparison throws away half of the tree.'],
  ideas: ['Smaller values go on the left', 'Each step throws away half the tree'],
  questions: ['Why is searching a tree fast?', 'Which side do small numbers go?'],
  answers: ['Because every comparison rules out half of what’s left, so you get there in a few steps.', 'The left. Anything smaller than the number you’re at is on its left side.'],
  /** `questions[i]` is answered from `heard[from[i]]`. */
  from: [1, 0],
  reminder: { title: 'Data Structures in 15 minutes', body: 'Room B12. Tap to get ready.' },
  ready: ['Last class: search trees', 'Due Friday: problem set 3'],
};

export type SceneKey = 'record' | 'notes' | 'ask' | 'practise' | 'remind' | 'turn';

export interface SceneWords {
  key: SceneKey;
  title: string;
  /** What to do. */
  body: string;
  /** What just happened, once it's done. */
  after?: string;
}

export const SCENES: SceneWords[] = [
  { key: 'record', title: 'Record a lecture', body: 'Tap the microphone. This is a sample, so nothing real is recorded.' },
  { key: 'notes', title: 'Get your notes', body: 'Tap an idea to see where it came from.', after: 'Every idea leads back to what your lecturer said.' },
  { key: 'ask', title: 'Ask anything', body: 'Tap a question.', after: 'Zuri answers from your own lectures, and shows you which one.' },
  { key: 'practise', title: 'Then practise', body: 'Find 6. Start at 8 and tap the way you’d go.', after: 'Found in two steps. Zuri makes practice like this from your notes.' },
  { key: 'remind', title: 'Class reminders', body: 'A nudge before each class. Tap it when it lands.', after: 'Add your timetable whenever you like, and Zuri does this for every class.' },
  { key: 'turn', title: 'Your turn', body: 'Record one real lecture and your own notes start here.' },
];
