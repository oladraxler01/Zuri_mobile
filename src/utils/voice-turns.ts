/**
 * The rules of a spoken conversation with Zuri (Talk to Zuri), kept free of
 * React and native modules so they can be tested on their own.
 */

/** Silence after the student's last word before their turn counts as finished. */
export const END_OF_TURN_MS = 1200;
/** Words needed before a turn is sent, or before the student can cut Zuri off. */
export const MIN_WORDS = 2;

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export const countWords = (text: string) => words(text).length;

/** The student has said enough for their silence to end the turn. */
export function turnIsReady(text: string, silentForMs: number): boolean {
  return silentForMs >= END_OF_TURN_MS && countWords(text) >= MIN_WORDS;
}

/**
 * Whether what the microphone heard while Zuri was talking is the student
 * cutting in, rather than Zuri's own voice coming back through the speaker:
 * at least MIN_WORDS words that Zuri hasn't said.
 */
export function isBargeIn(heard: string, zuriSaid: string): boolean {
  const said = new Set(words(zuriSaid));
  return words(heard).filter((w) => !said.has(w)).length >= MIN_WORDS;
}

/**
 * Splits streamed text into whole sentences that can be spoken now and the
 * unfinished rest. With `flush`, the rest is returned as a last sentence.
 * Decimals ("2.5") and common abbreviations ("e.g.", "Dr.") don't end a sentence.
 */
export function takeSentences(buffer: string, flush = false): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  let start = 0;
  const re = /[.!?]+(?=\s|$)|\n+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(buffer))) {
    const end = m.index + m[0].length;
    // Not at the very end unless flushing: more text may still be on its way (e.g. "2." then "5").
    if (end >= buffer.length && !flush) break;
    const piece = buffer.slice(start, end);
    if (/\b(e\.g|i\.e|etc|vs|dr|mr|mrs|ms|prof|no|fig|eq)\.$/i.test(piece.trim())) continue;
    const s = piece.trim();
    if (s) sentences.push(s);
    start = end;
  }
  const rest = buffer.slice(start);
  if (flush && rest.trim()) return { sentences: [...sentences, rest.trim()], rest: '' };
  return { sentences, rest };
}

/** Turns a written answer into words that sound right read aloud: no markdown, links, symbols or emoji. */
export function toSpeakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*•+]\s+/gm, '')
    .replace(/^\s*\|?[-:\s|]+\|[-:\s|]*$/gm, '')
    .replace(/\|/g, ', ')
    .replace(/(\*\*|__|\*|_|~~)(\S[^*_~]*?)\1/g, '$2')
    .replace(/[*_~#]/g, '')
    .replace(/\$\$?([^$]*)\$\$?/g, '$1')
    .replace(/\p{Extended_Pictographic}\uFE0F?/gu, '')
    .replace(/\s*&\s*/g, ' and ')
    .replace(/(\d)\s*%/g, '$1 percent')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();
}

/**
 * Asks the AI for an answer that works when read aloud. The server will soon
 * take `answer_style: "voice"` for this; until then the request says it.
 */
export function voiceQuestion(question: string): string {
  return (
    `${question}\n\n` +
    '(I’m asking by voice and your answer will be read aloud. Answer in 2 to 4 short spoken sentences unless I ask for more. ' +
    'Plain words only: no markdown, lists, tables, code or emoji. Say numbers, symbols and formulas the way you’d say them out loud.)'
  );
}
