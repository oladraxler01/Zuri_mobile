/**
 * Features that are written but not ready for students. One switch each.
 *
 * classmates: "Ask classmates" (ask for notes, share yours). Also needs the server's
 * `classmates` flag (hooks/use-classmates.ts), which is never on at a secondary school.
 *
 * materialSharing: "Who can see it" on a material. Nothing on the server uses it yet.
 *
 * studentOnlyLaunch: Zuri opens for students first. While true, the lecturer, school
 * and parent apps can't be opened by any route, onboarding doesn't ask for a role, and
 * an account that is only one of those sees "Zuri is for students right now"
 * (components/student-only.tsx). Nothing is deleted: set it to false to open them all
 * again. This only hides screens; the server still has to check every role itself.
 */
export const FEATURES: { classmates: boolean; materialSharing: boolean; studentOnlyLaunch: boolean } = {
  classmates: true,
  materialSharing: false,
  studentOnlyLaunch: true,
};
