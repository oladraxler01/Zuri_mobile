import { framedQuestion, freshIfRepeated, isAboutSchedule, looksLikeRefusal, researchSources } from '@/utils/unified-chat';
import type { Paper, ResearchProject } from '@/types/research';

const paper = {
  id: 'p1',
  title: 'Spaced repetition and long-term memory',
  authors: ['Ada Smith'],
  year: 2020,
  abstract: 'Spaced repetition improves long-term memory retention in students compared with massed practice.',
} as unknown as Paper;

const project = (over: Partial<ResearchProject>): ResearchProject =>
  ({
    id: 'r1',
    title: 'Memory',
    question: 'Does spacing help?',
    keywords: [],
    sourceIds: ['p1'],
    evidence: [],
    notes: [],
    themes: [],
    citationStyle: 'apa',
    createdAt: '',
    updatedAt: '',
    archived: false,
    ...over,
  }) as ResearchProject;

describe('researchSources', () => {
  it('turns project passages into paper sources', () => {
    const hits = researchSources('spaced repetition memory', [project({})], () => [paper], { limit: 2 });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]).toMatchObject({ kind: 'paper', id: 'p1', title: paper.title });
    expect(hits[0].location).toContain('Smith');
  });

  it('skips archived projects unless one is asked for by id', () => {
    const archived = project({ archived: true });
    expect(researchSources('spaced repetition', [archived], () => [paper], { limit: 2 })).toHaveLength(0);
    expect(researchSources('spaced repetition', [archived], () => [paper], { projectId: 'r1', limit: 2 }).length).toBeGreaterThan(0);
  });
});

describe('framedQuestion', () => {
  it('passes Everything questions through', () => {
    expect(framedQuestion('What is recursion?', { mode: 'everything', hasSources: true })).toBe('What is recursion?');
  });

  it('passes My notes questions through (the passages sent decide the answer)', () => {
    expect(framedQuestion('What is recursion?', { mode: 'notes', hasSources: true })).toBe('What is recursion?');
  });

  it('asks for citations in a research project', () => {
    expect(framedQuestion('Does it work?', { mode: 'notes', project: project({}), hasSources: true })).toMatch(/author-year/);
  });
});

describe('looksLikeRefusal', () => {
  it.each([
    'I am sorry, but the provided document context does not contain information about the first president of Nigeria.',
    'I cannot answer your question about the first president of Nigeria using the provided document.',
    'This is not mentioned in the provided notes.',
    "The given sources don't cover photosynthesis.",
    'I am sorry, but I cannot answer your question about photosynthesis. My purpose is to help you with your academic schedule and courses based on the provided documents. I do not have access to information outside of the documents you\'ve shared. [Document 1]',
  ])('spots: %s', (a) => expect(looksLikeRefusal(a)).toBe(true));

  it.each([
    'Dynamic programming stores answers to overlapping subproblems [Document 1].',
    'The first president of Nigeria was Nnamdi Azikiwe.',
    'Photosynthesis is how plants turn light, water and carbon dioxide into glucose and oxygen. Your notes don\'t mention it, but here is the idea.',
    'You have 3 classes today: CSC 401 at 10 AM, CSC 481 at 2 PM [Document 1].',
  ])('passes real answers: %s', (a) => expect(looksLikeRefusal(a)).toBe(false));
});

describe('isAboutSchedule', () => {
  it('spots schedule questions', () => {
    expect(isAboutSchedule('Do I have a test this week?')).toBe(true);
    expect(isAboutSchedule('What classes do I have tomorrow?')).toBe(true);
  });
  it('leaves study questions alone', () => {
    expect(isAboutSchedule('Explain recursion with an example')).toBe(false);
  });
});

describe('freshIfRepeated', () => {
  it('asks for a fresh answer to a repeated question', () => {
    expect(freshIfRepeated('What is DP?', ['what is dp'])).toMatch(/explain it differently/);
  });
  it('leaves new questions alone', () => {
    expect(freshIfRepeated('What is DP?', ['What is BFS?'])).toBe('What is DP?');
  });
});
