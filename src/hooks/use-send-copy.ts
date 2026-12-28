import { useRef } from 'react';
import { Share } from 'react-native';
import { useAcademic } from '@/context/academic-context';
import { useNetwork } from '@/context/network-context';
import { usePlanner } from '@/context/planner-context';
import { askFirst } from '@/services/ask-first';
import { copyMessage, copyOf, makeCopy } from '@/services/copy-link-api';
import { useFlag } from '@/services/feature-flags';

/** Send what the student set up to classmates as one link. `null` where it's off (never at a secondary school). */
export function useSendCopy() {
  const on = useFlag('class_packs');
  const { state } = useAcademic();
  const { assessments } = usePlanner();
  const { isOnline } = useNetwork();
  const busy = useRef(false);
  if (!on) return null;

  const send = async (title: string, courseIds: string[], deadlineIds: string[]) => {
    if (busy.current) return;
    if (!isOnline) return askFirst('You’re offline', 'Making a link needs a connection.');
    busy.current = true;
    try {
      const body = copyOf(title, state.courses.filter((c) => courseIds.includes(c.id)), state.timetable, assessments.filter((a) => deadlineIds.includes(a.id)));
      if (!body.courses.length && !body.deadlines.length) return askFirst('Nothing to send yet', 'Deadlines that have passed aren’t sent.');
      const { code } = await makeCopy(body);
      await Share.share({ message: copyMessage(body, code) }).catch(() => {});
    } catch (e) {
      askFirst('That didn’t work', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      busy.current = false;
    }
  };
  const of = (courseId: string) => assessments.filter((a) => a.courseId === courseId).map((a) => a.id);
  return {
    /** One course with its class times and deadlines. */
    course: (id: string, code: string) => send(code, [id], of(id)),
    /** A course's deadlines only. */
    deadlines: (id: string, code: string) => send(`${code} deadlines`, [], of(id)),
    deadline: (id: string, title: string) => send(title, [], [id]),
    /** Every course, class time and deadline. */
    everything: () => send('My courses and timetable', state.courses.map((c) => c.id), assessments.map((a) => a.id)),
  };
}
