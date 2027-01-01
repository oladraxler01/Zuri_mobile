/** Kinds of link this version can open: a bubble (/c), something a classmate sent (/s), an invite (/i). */
const KINDS = ['c', 's', 'i'];
const LINK = /(?:https?:\/\/app\.zurilearn\.com\/|leximobile:\/{2,3})([a-z])\/([a-z0-9_-]+)/gi;

export type FoundLink = { href: string } | { problem: string };

/** Finds a Zuri link anywhere in what was pasted: on its own, or inside a whole WhatsApp message. */
export function findZuriLink(text: string): FoundLink {
  const links = [...text.matchAll(LINK)].map(([, kind, code]) => ({ kind: kind.toLowerCase(), code }));
  const known = links.find((l) => KINDS.includes(l.kind));
  if (known) return { href: `/${known.kind}/${known.code}` };
  if (links.length) return { problem: 'Update Zuri to open this link.' };
  return { problem: text.trim() ? 'That’s not a Zuri link.' : 'Copy the link first, then tap Paste.' };
}
