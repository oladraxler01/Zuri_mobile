import { type ComponentRef, useSyncExternalStore } from 'react';
import type { View } from 'react-native';
import { loadJSON, saveJSON } from '@/utils/storage';

/**
 * The guide shows a student what to press first, second and third, on the real buttons of Home.
 * Each account sees it once on a phone, and it picks up where they left it: pressing the lit
 * button does the real thing, and the next step is there when they come back.
 */
export type GuideStep = 'upload' | 'ask' | 'practise';
export const GUIDE_STEPS: { id: GuideStep; title: string; body: string }[] = [
  { id: 'upload', title: 'Put something in', body: 'Press Upload and choose one note. Everything in Zuri starts from that.' },
  { id: 'ask', title: 'Ask about it', body: 'Press Ask. Zuri answers from your own notes and shows where it found it.' },
  { id: 'practise', title: 'Test yourself', body: 'Press Practise. A few questions show you what to read again.' },
];

const KEY = 'zuri.guide.v1';
type Kept = Record<string, number>; // account → the step they are on; past the last one means done

let kept: Kept | null = null;
let who: string | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

/** Loads where this account is. Call when Home opens. */
export async function readyGuide(userId: string): Promise<void> {
  const saved = kept ?? (await loadJSON<Kept>(KEY).catch(() => undefined)) ?? {};
  kept ??= saved;
  who = userId;
  changed();
}

function setStep(at: number) {
  if (!who) return;
  kept = { ...kept, [who]: at };
  saveJSON(KEY, kept);
  changed();
}

const step = () => (who && kept ? (kept[who] ?? 0) : GUIDE_STEPS.length);
export const nextGuideStep = () => setStep(step() + 1);
export const endGuide = () => setStep(GUIDE_STEPS.length);
/** Settings → Replay the guide. */
export const replayGuide = () => setStep(0);

/** The step to show: GUIDE_STEPS.length or more when there is nothing left. */
export const useGuideStep = () =>
  useSyncExternalStore((fn) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, step);

/** How to bring the buttons into view, while Home is in front; null when it isn't. */
let home: (() => void) | null = null;
export function guideHome(reveal: (() => void) | null) {
  home = reveal;
  changed();
}
export const useGuideHome = () =>
  useSyncExternalStore((fn) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, () => home);

// ─── The buttons it can light up ───────────────────────────────────

export type Measurable = ComponentRef<typeof View>;
export interface GuideTarget {
  view: Measurable;
  press: () => void;
}
const targets = new Map<string, GuideTarget>();
/** A button says where it is while it's on screen. */
export function guideTarget(id: string, target: GuideTarget | null) {
  if (target) targets.set(id, target);
  else targets.delete(id);
}
export const findGuideTarget = (id: string) => targets.get(id);
