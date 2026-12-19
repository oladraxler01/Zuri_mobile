/**
 * Features that are written but not ready for students. One switch each.
 *
 * classmates: "Ask classmates" (requests, shared notes, sharing a material with a
 * course). The server has no /classmates routes yet, so it stays off: no entry point
 * is shown and links to /classmates go Home. Before turning it on, its screens need
 * PersonSheet (report and block people), as course groups have: Google Play's
 * user-generated content policy asks for both.
 */
export const FEATURES: { classmates: boolean } = {
  classmates: false,
};
