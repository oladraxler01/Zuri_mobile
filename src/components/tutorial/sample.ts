import type { IconName } from '@/components/layers';

/**
 * The student tutorial: four full screens, done rather than read. It uses this
 * made-up class, so nothing is recorded and nothing is saved.
 */
export const SAMPLE = {
  heard: '“So each comparison throws away half of the tree.”',
  idea: 'Each step throws away half the tree.',
  question: 'Why is search in a tree fast?',
  answer: 'Because each comparison rules out half of what’s left.',
  source: 'From your notes: “each comparison throws away half of the tree”',
};

export interface TutorialPage {
  icon: IconName;
  title: string;
  body: string;
  action: string;
}

export const STUDENT_TUTORIAL: TutorialPage[] = [
  { icon: 'mic-outline', title: 'Record a class', body: 'We’ll use a short sample, so nothing real is recorded.', action: 'Try it' },
  { icon: 'document-text-outline', title: 'See what Zuri heard', body: 'The sample is now a key idea you can study.', action: 'Next' },
  { icon: 'sparkles-outline', title: 'Ask when you’re stuck', body: 'Zuri answers from your own notes and shows where the answer came from.', action: 'Ask a sample question' },
  { icon: 'checkmark', title: 'You’re ready', body: 'Next, add your timetable so Zuri knows your classes.', action: 'Add timetable' },
];
