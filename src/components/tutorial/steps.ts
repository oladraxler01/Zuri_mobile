import type { IoniconName } from '@/types/lecture';

export interface TutorialStep {
  icon: IoniconName;
  title: string;
  body: string;
  /** The button that goes to the real screen. */
  action: string;
  href: string;
}

/** What the lecturer tutorial shows. Students get app/tutorial instead. */
export const TUTORIAL_STEPS: Record<'lecturer', TutorialStep[]> = {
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
