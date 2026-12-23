/**
 * Zuri's own words for its friendly notifications. Rules for adding one:
 * - thoughts are Zuri's own lines, never "quotes" put in a real person's mouth;
 * - facts must be true and easy to check;
 * - calm and kind: never guilt, never ALL CAPS.
 */
export const THOUGHTS = [
  'Ten honest minutes beat two hours of pretending to read.',
  'You don’t have to feel ready. You only have to open the first page.',
  'Confusion is where learning starts. Stay with it a little longer.',
  'Small and daily beats big and someday.',
  'Being wrong in practice is how you get to be right in the exam.',
  'The topic you keep avoiding is probably the one worth ten minutes today.',
  'Rest is part of the plan, not a break from it.',
  'If you can explain it simply, you own it.',
  'Nobody sees the quiet sessions. The results show them anyway.',
  'Start with the easy question. Momentum does the rest.',
  'You have already understood harder things than this.',
  'Ask the question. Half the class is wondering too.',
  'Finish one thing before you open the next.',
  'Future you is reading today’s notes. Be kind to them.',
];

export const FACTS = [
  'Testing yourself helps you remember more than reading your notes again.',
  'Studying a topic on three short days sticks better than one long day.',
  'Sleep helps your brain keep what you studied that day.',
  'The word “algorithm” comes from the name of the mathematician al-Khwarizmi.',
  'An octopus has three hearts.',
  'A day on Venus is longer than its year.',
  'Botanically, a banana is a berry and a strawberry isn’t.',
  'In 1947, engineers taped a real moth into a computer’s logbook as an “actual case of bug being found”.',
  'Ada Lovelace published a step-by-step program for a computing machine in 1843.',
  'There are more ways to order a pack of cards than there are atoms on Earth.',
  'The mathematician Brahmagupta wrote down rules for calculating with zero in the year 628.',
  'At one exact temperature and pressure, water can be ice, liquid and vapour at the same time.',
  'Sharks were in the oceans before there were trees on land.',
  'Explaining a topic out loud shows you the gaps that reading hides.',
];

export const CHALLENGES = [
  'Explain today’s hardest topic to a friend in three sentences.',
  'Put your phone face down for 25 minutes and finish one thing.',
  'Answer five questions without looking at your notes.',
  'Write down everything you remember from your last class, then check it.',
  'Find one topic you’ve been avoiding and give it ten minutes.',
  'Make one flashcard your future self will thank you for.',
  'Beat yesterday: study five minutes longer than you did.',
];

/** The same line all day, a different one tomorrow. */
export function lineFor(lines: string[], day: Date): string {
  const n = Math.floor(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86_400_000);
  return lines[((n % lines.length) + lines.length) % lines.length];
}
