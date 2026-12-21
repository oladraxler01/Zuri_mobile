import { askZuriStream } from '@/services/ai-api';
import { createVoiceAsk, isQuotaError } from '@/services/voice/ask';

jest.mock('@/services/ai-api', () => ({ askZuriStream: jest.fn() }));
const stream = askZuriStream as jest.MockedFunction<typeof askZuriStream>;

const lecture = {
  id: 'l1',
  courseId: 'c1',
  courseCode: 'CSC 201',
  title: 'Recursion',
  analysis: {
    summary: 'Recursion and base cases',
    concepts: [{ title: 'Recursion', summary: 'A function calling itself' }],
    transcript: [
      {
        start: 0,
        end: 10,
        text: 'Recursion is when a function calls itself until it reaches a base case.',
      },
    ],
  },
} as any;
const data = () => ({
  courses: [],
  timetable: [],
  assessments: [],
  lectures: [lecture],
  materials: [],
});

/** Streams `text` through onText a few words at a time, like the server. */
const streams = (text: string) => async (_q: string, _c: string[], _h: any, onText: (s: string) => void, _id?: string, _save?: any, signal?: AbortSignal) => {
  const parts = text.split(/(?<= )/);
  let soFar = '';
  for (const p of parts) {
    if (signal?.aborted) return soFar.trim();
    soFar += p;
    onText(soFar);
  }
  return text;
};

beforeEach(() => stream.mockReset());

it('asks with the student’s notes and a voice-style question', async () => {
  stream.mockImplementation(streams('Recursion is a function calling itself. It stops at a base case.'));
  const onText = jest.fn();
  const answer = await createVoiceAsk({ data })('What is recursion?', [], onText, new AbortController().signal);
  expect(answer).toBe('Recursion is a function calling itself. It stops at a base case.');
  const [question, chunks] = stream.mock.calls[0];
  expect(question).toMatch(/^What is recursion\?/);
  expect(question).toMatch(/spoken sentences/);
  expect(chunks.join(' ')).toMatch(/function calls itself/);
  expect(onText).toHaveBeenLastCalledWith('Recursion is a function calling itself. It stops at a base case.');
});

it('never passes a refusal on to be spoken: it asks again without the notes', async () => {
  stream
    .mockImplementationOnce(
      streams('I’m sorry, but the provided documents do not contain information about recursion depth. They cover base cases. More text here.')
    )
    .mockImplementationOnce(streams('Recursion depth is how many calls are waiting at once.'));
  const onText = jest.fn();
  const answer = await createVoiceAsk({ data })('What is recursion depth?', [], onText, new AbortController().signal);
  expect(answer).toBe('Recursion depth is how many calls are waiting at once.');
  expect(onText.mock.calls.every(([t]) => !/sorry/i.test(t))).toBe(true);
  expect(stream.mock.calls[1][1]).toEqual([]);
});

it('answers questions about their own day on the phone', async () => {
  const onText = jest.fn();
  await createVoiceAsk({ data })('What classes do I have today?', [], onText, new AbortController().signal);
  expect(stream).not.toHaveBeenCalled();
  expect(onText).toHaveBeenCalled();
});

it('recognises quota errors', () => {
  expect(isQuotaError(new Error('You’ve used today’s AI requests.'))).toBe(true);
  expect(isQuotaError(new Error('No connection.'))).toBe(false);
});
