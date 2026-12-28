/**
 * Features that are written but not ready for students. One switch each.
 *
 * classmates: "Ask classmates" (requests, shared notes, sharing a material with a
 * course). The server has no /classmates routes yet, so it stays off: no entry point
 * is shown and links to /classmates go Home. Before turning it on, its screens need
 * PersonSheet (report and block people), as course groups have: Google Play's
 * user-generated content policy asks for both.
 *
 * studentOnlyLaunch: Zuri opens for students first. While true, the lecturer, school
 * and parent apps can't be opened by any route, onboarding doesn't ask for a role, and
 * an account that is only one of those sees "Zuri is for students right now"
 * (components/student-only.tsx). Nothing is deleted: set it to false to open them all
 * again. This only hides screens; the server still has to check every role itself.
 */
export const FEATURES: { classmates: boolean; studentOnlyLaunch: boolean } = {
  classmates: false,
  studentOnlyLaunch: true,
};
