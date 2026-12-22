import type { IoniconName } from '@/types/lecture';

export interface TutorialStep {
  icon: IoniconName;
  title: string;
  body: string;
  /** The button that goes to the real screen. */
  action: string;
  href: string;
}

/** What the tutorial shows. Each step is one thing to do. */
export const TUTORIAL_STEPS: Record<'student' | 'lecturer', TutorialStep[]> = {
  student: [
    {
      icon: 'calendar-outline',
      title: 'Start with your timetable',
      body: 'Add your classes once. Home then shows what’s next, and Zuri reminds you before each class.',
      action: 'Open Plan',
      href: '/(tabs)/plan',
    },
    {
      icon: 'mic-outline',
      title: 'Record your next class',
      body: 'Tap the microphone on any tab. Zuri turns the class into clear notes, a quiz and flashcards.',
      action: 'Try recording',
      href: '/lecture-recording',
    },
    {
      icon: 'sparkles-outline',
      title: 'Ask when you’re stuck',
      body: 'Ask Zuri answers from your own notes and shows where the answer came from.',
      action: 'Ask Zuri',
      href: '/ask',
    },
    {
      icon: 'cloud-upload-outline',
      title: 'Bring the notes you have',
      body: 'Upload slides, PDFs or past questions. Practise with them, and Zuri finds your weak topics.',
      action: 'Upload notes',
      href: '/materials',
    },
  ],
  lecturer: [
    {
      icon: 'library-outline',
      title: 'Add the classes you teach',
      body: 'Each one has its own class list, class times, announcements and quizzes.',
      action: 'See your classes',
      href: '/lecturer/courses',
    },
    {
      icon: 'create-outline',
      title: 'Send something to your class',
      body: 'Under Tools you can post an announcement, set work or publish a quiz.',
      action: 'Open Tools',
      href: '/lecturer/tools',
    },
    {
      icon: 'analytics-outline',
      title: 'Find out what they missed',
      body: 'Insights shows the topics your students struggle with, so you know what to explain again.',
      action: 'Open Insights',
      href: '/lecturer/insights',
    },
  ],
};
