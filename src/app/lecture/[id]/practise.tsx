import React from 'react';
import { withLecture } from '@/components/lecture/use-lecture';
import { MenuLayer, type MenuItem } from '@/components/menu-layer';

/** Two ways to practise one lecture. */
export default withLecture(function LecturePractiseScreen({ lecture }) {
  const { questions, flashcards } = lecture.analysis;
  const best = lecture.quizBest;
  const home = `/lecture/${lecture.id}`;
  const items: MenuItem[] = [];
  if (questions.length)
    items.push({
      icon: 'checkmark-circle-outline',
      title: 'Quick quiz',
      hint: `${questions.length} ${questions.length === 1 ? 'question' : 'questions'}${best ? `, your best is ${best.score} of ${best.total}` : ''}`,
      href: `${home}/quiz`,
    });
  if (flashcards.length) items.push({ icon: 'albums-outline', title: 'Flashcards', hint: `${flashcards.length} ${flashcards.length === 1 ? 'card' : 'cards'}`, href: `${home}/cards` });
  return <MenuLayer leaveTo={home} label={lecture.courseCode} title="Practise" items={items} />;
});
