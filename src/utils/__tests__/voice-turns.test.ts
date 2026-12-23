import { isBargeIn, takeSentences, toSpeakable, turnIsReady, voiceQuestion } from '@/utils/voice-turns';

describe('turnIsReady', () => {
  it('needs 2+ words and 1.2 s of silence', () => {
    expect(turnIsReady('What is recursion', 1200)).toBe(true);
    expect(turnIsReady('What is recursion', 900)).toBe(false);
    expect(turnIsReady('Hello', 5000)).toBe(false);
    expect(turnIsReady('', 5000)).toBe(false);
  });
});

describe('isBargeIn', () => {
  const zuri = 'Dynamic programming saves each answer so you never work it out twice.';
  it('ignores Zuri’s own words coming back through the speaker', () => {
    expect(isBargeIn('dynamic programming saves each answer', zuri)).toBe(false);
  });
  it('ignores a single stray word', () => {
    expect(isBargeIn('okay', zuri)).toBe(false);
    expect(isBargeIn('answer okay', zuri)).toBe(false);
  });
  it('spots the student cutting in', () => {
    expect(isBargeIn('wait stop', zuri)).toBe(true);
    expect(isBargeIn('programming hold on', zuri)).toBe(true);
  });
  it('counts any 2 words while Zuri is still thinking', () => {
    expect(isBargeIn('never mind', '')).toBe(true);
  });
});

describe('takeSentences', () => {
  it('keeps the unfinished sentence for later', () => {
    expect(takeSentences('One idea. Two ideas! Three')).toEqual({
      sentences: ['One idea.', 'Two ideas!'],
      rest: ' Three',
    });
  });
  it('waits at the end: more text may follow', () => {
    expect(takeSentences('It costs 2.')).toEqual({
      sentences: [],
      rest: 'It costs 2.',
    });
    expect(takeSentences('It costs 2.5 naira. Next')).toEqual({
      sentences: ['It costs 2.5 naira.'],
      rest: ' Next',
    });
  });
  it('doesn’t split at abbreviations', () => {
    expect(takeSentences('Use a table, e.g. a list. Then')).toEqual({
      sentences: ['Use a table, e.g. a list.'],
      rest: ' Then',
    });
  });
  it('flushes the rest at the end of the answer', () => {
    expect(takeSentences('Done. Last bit', true)).toEqual({
      sentences: ['Done.', 'Last bit'],
      rest: '',
    });
  });
  it('treats new lines as breaks', () => {
    expect(takeSentences('First line\nSecond').sentences).toEqual(['First line']);
  });
});

describe('toSpeakable', () => {
  it('removes markdown, links and emoji', () => {
    expect(toSpeakable('## Key idea\n- **Store** each `answer` 🎉\n- See [notes](https://x.y)')).toBe('Key idea\nStore each answer\nSee notes');
  });
  it('says symbols as words', () => {
    expect(toSpeakable('Pass mark is 40% & above')).toBe('Pass mark is 40 percent and above');
  });
});

it('asks for a short spoken answer', () => {
  const q = voiceQuestion('What is recursion?');
  expect(q.startsWith('What is recursion?')).toBe(true);
  expect(q).toMatch(/2 to 4 short spoken sentences/);
  expect(q).toMatch(/no markdown/);
});
