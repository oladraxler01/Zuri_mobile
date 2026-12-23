import { VoiceConversation, type AskFn, type RecognizerEvents } from '@/services/voice/conversation';

/** A pretend microphone, voice and AI, driven by the test. */
function setup(ask?: AskFn, extra: { blocker?: () => string | null; quota?: () => string | null } = {}) {
  let events: RecognizerEvents | null = null;
  const recognizer = {
    start: jest.fn(),
    abort: jest.fn(() => setTimeout(() => events?.onEnd(), 0)),
    subscribe: jest.fn((e: RecognizerEvents) => {
      events = e;
      return () => (events = null);
    }),
  };
  const spoken: string[] = [];
  const queue: (() => void)[] = [];
  const speaker = {
    speak: jest.fn((text: string, done: () => void) => {
      spoken.push(text);
      queue.push(done);
    }),
    stop: jest.fn(() => queue.splice(0).forEach((d) => d())),
  };
  const finishSpeaking = () => queue.splice(0).forEach((d) => d());
  const convo = new VoiceConversation({
    recognizer,
    speaker,
    ask:
      ask ??
      (async (_q, _h, onText) => (
        onText('Recursion is a function calling itself. It needs a base case.'),
        'Recursion is a function calling itself. It needs a base case.'
      )),
    blocker: extra.blocker,
    quotaMessage: extra.quota,
    isQuotaError: (e) => e instanceof Error && /quota/.test(e.message),
  });
  const hear = (text: string, isFinal = false) => events!.onResult(text, isFinal);
  return {
    convo,
    recognizer,
    speaker,
    spoken,
    hear,
    finishSpeaking,
    events: () => events,
  };
}

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('VoiceConversation', () => {
  it('sends the turn after 1.2 s of silence, speaks the answer, then listens again', async () => {
    const t = setup();
    t.convo.start();
    expect(t.convo.snapshot.state).toBe('listening');
    expect(t.recognizer.start).toHaveBeenCalledTimes(1);

    t.hear('What is');
    jest.advanceTimersByTime(800);
    t.hear('What is recursion');
    jest.advanceTimersByTime(1100);
    expect(t.convo.snapshot.state).toBe('listening'); // still within the pause
    jest.advanceTimersByTime(200);
    await flush();

    expect(t.convo.snapshot.question).toBe('What is recursion');
    expect(t.spoken).toEqual(['Recursion is a function calling itself.', 'It needs a base case.']);
    expect(t.convo.snapshot.state).toBe('speaking');

    t.finishSpeaking();
    expect(t.convo.snapshot.state).toBe('listening');
    expect(t.convo.snapshot.turns).toEqual([
      { role: 'user', content: 'What is recursion' },
      {
        role: 'zuri',
        content: 'Recursion is a function calling itself. It needs a base case.',
      },
    ]);
  });

  it('doesn’t send a single word', async () => {
    const ask = jest.fn();
    const t = setup(ask);
    t.convo.start();
    t.hear('Hello', true);
    jest.advanceTimersByTime(3000);
    await flush();
    expect(ask).not.toHaveBeenCalled();
    expect(t.convo.snapshot.state).toBe('listening');
  });

  it('starts speaking before the whole answer has arrived', async () => {
    let push: (s: string) => void = () => {};
    let finish: (s: string) => void = () => {};
    const t = setup((_q, _h, onText) => {
      push = onText;
      return new Promise((r) => (finish = r));
    });
    t.convo.start();
    t.hear('Explain stacks please', true);
    jest.advanceTimersByTime(1200);
    await flush();
    expect(t.convo.snapshot.state).toBe('thinking');
    push('A stack is last in, first out. Like a pile');
    expect(t.spoken).toEqual(['A stack is last in, first out.']);
    expect(t.convo.snapshot.state).toBe('speaking');
    push('A stack is last in, first out. Like a pile of plates.');
    finish('A stack is last in, first out. Like a pile of plates.');
    await flush();
    expect(t.spoken).toEqual(['A stack is last in, first out.', 'Like a pile of plates.']);
  });

  it('stops talking when the student cuts in, but not for its own echo', async () => {
    let finish: (s: string) => void = () => {};
    const abortSeen = jest.fn();
    const t = setup((_q, _h, onText, signal) => {
      signal.addEventListener('abort', abortSeen);
      onText('Queues are first in, first out. ');
      return new Promise((r) => (finish = r));
    });
    t.convo.start();
    t.hear('Tell me about queues', true);
    jest.advanceTimersByTime(1200);
    await flush();
    jest.advanceTimersByTime(300); // the fresh listening session starts
    expect(t.convo.snapshot.state).toBe('speaking');

    t.hear('queues are first in'); // Zuri's own voice picked up
    expect(t.convo.snapshot.state).toBe('speaking');

    t.hear('queues are first in wait hold on');
    expect(t.convo.snapshot.state).toBe('listening');
    expect(t.speaker.stop).toHaveBeenCalled();
    expect(abortSeen).toHaveBeenCalled();
    finish('late answer');
    await flush();
    expect(t.convo.snapshot.state).toBe('listening'); // the old answer is ignored
  });

  it('tapping the ring stops Zuri', async () => {
    const t = setup();
    t.convo.start();
    t.hear('What is recursion', true);
    jest.advanceTimersByTime(1200);
    await flush();
    t.convo.tap();
    expect(t.speaker.stop).toHaveBeenCalled();
    expect(t.convo.snapshot.state).toBe('listening');
  });

  it('says the quota message and ends when today’s AI requests are used up', async () => {
    const ask = jest.fn();
    const t = setup(ask, { quota: () => 'You’ve used today’s AI requests.' });
    t.convo.start();
    t.hear('What is recursion', true);
    jest.advanceTimersByTime(1200);
    await flush();
    expect(ask).not.toHaveBeenCalled();
    expect(t.spoken).toEqual(['You’ve used today’s AI requests.']);
    t.finishSpeaking();
    expect(t.convo.snapshot.state).toBe('error');
    expect(t.convo.snapshot.message).toBe('You’ve used today’s AI requests.');
  });

  it('ends the same way when the server says the quota ran out', async () => {
    const t = setup(async () => {
      throw new Error('daily AI quota exceeded');
    });
    t.convo.start();
    t.hear('What is recursion', true);
    jest.advanceTimersByTime(1200);
    await flush();
    t.finishSpeaking();
    expect(t.convo.snapshot.state).toBe('error');
    expect(t.convo.snapshot.message).toMatch(/quota/);
  });

  it('says sorry and keeps listening when the AI fails', async () => {
    const t = setup(async () => {
      throw new Error('No connection.');
    });
    t.convo.start();
    t.hear('What is recursion', true);
    jest.advanceTimersByTime(1200);
    await flush();
    expect(t.spoken[0]).toMatch(/Sorry/);
    expect(t.convo.snapshot.message).toBe('No connection.');
    t.finishSpeaking();
    expect(t.convo.snapshot.state).toBe('listening');
  });

  it('won’t start while a lecture is being recorded', () => {
    const t = setup(undefined, { blocker: () => 'The microphone is busy.' });
    t.convo.start();
    expect(t.convo.snapshot.state).toBe('error');
    expect(t.recognizer.start).not.toHaveBeenCalled();
  });

  it('a missing permission stops voice with a plain message', () => {
    const t = setup();
    t.convo.start();
    t.events()!.onError('not-allowed');
    expect(t.convo.snapshot.state).toBe('error');
    expect(t.convo.snapshot.message).toMatch(/microphone/);
  });

  it('mute stops listening; unmute listens again', () => {
    const t = setup();
    t.convo.start();
    t.convo.setMuted(true);
    expect(t.recognizer.abort).toHaveBeenCalled();
    jest.advanceTimersByTime(2000);
    expect(t.recognizer.start).toHaveBeenCalledTimes(1);
    t.convo.setMuted(false);
    expect(t.recognizer.start).toHaveBeenCalledTimes(2);
  });

  it('keeps listening after the phone ends recognition on a pause', () => {
    const t = setup();
    t.convo.start();
    t.events()!.onEnd();
    jest.advanceTimersByTime(300);
    expect(t.recognizer.start).toHaveBeenCalledTimes(2);
  });

  it('stop() ends everything', async () => {
    const t = setup();
    t.convo.start();
    t.convo.stop();
    expect(t.convo.snapshot.state).toBe('idle');
    expect(t.events()).toBeNull();
    t.convo.pause('away'); // nothing running: no message
    expect(t.convo.snapshot.message).toBe('');
  });
});
