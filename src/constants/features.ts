/**
 * Features that are written but not ready for students. One switch each.
 *
 * classmates: "Ask classmates" (requests, shared notes, sharing a material with a
 * course). The server has no /classmates routes yet, so it stays off: no entry point
 * is shown and links to /classmates go Home. Before turning it on it also needs a way
 * to block people, not only report them (Google Play's user-generated content policy).
 */
export const FEATURES: { classmates: boolean } = {
  classmates: false,
};
