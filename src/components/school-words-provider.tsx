import React, { useEffect, useState } from 'react';
import { useNetwork } from '@/context/network-context';
import { SchoolWordsContext } from '@/context/school-words-context';
import { useSession } from '@/context/session-context';
import { schoolAccounts, useAccess } from '@/services/access-api';
import { membershipForRole } from '@/services/account-role';
import { listMemberships, type Membership } from '@/services/membership-api';
import { schoolKind, schoolWords } from '@/utils/school-words';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';

type Known = { userId: string; memberships: Pick<Membership, 'role' | 'status' | 'institution_id' | 'is_default' | 'institution_kind'>[]; /** The school whose app they open through a school role (principal, bursar…), which isn't a membership. */ runs?: string };

/**
 * Picks the wording from the signed-in account's memberships
 * (GET /users/me/memberships → institution_kind), or from their school role when
 * they run the school (GET /academic/me/access). The last answer is kept on
 * the phone, so a teacher who opens Zuri offline still sees their school's words.
 */
export function SchoolWordsProvider({ children }: { children: React.ReactNode }) {
  const { user, role } = useSession();
  const { isOnline } = useNetwork();
  const userId = user?.id;
  const access = useAccess();
  const runs = schoolAccounts(access)[0]?.institution_kind;
  const [known, setKnown] = useState<Known | null>(null);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    loadJSON<Known>(STORAGE_KEYS.schoolWords).then((saved) => {
      // An answer from the server beats the saved one, whichever comes back first.
      if (live && saved?.userId === userId) setKnown((k) => (k?.userId === userId ? k : saved));
    });
    return () => {
      live = false;
    };
  }, [userId]);

  // Asked again when the role changes: a new teacher's membership is made just before that.
  useEffect(() => {
    if (!userId || !isOnline) return;
    let live = true;
    listMemberships()
      .then((list) => {
        if (!live) return;
        const next: Known = {
          userId,
          memberships: list.map((m) => ({
            role: m.role,
            status: m.status,
            institution_id: m.institution_id,
            is_default: m.is_default,
            institution_kind: m.institution_kind,
          })),
        };
        setKnown((k) => (k?.userId === userId && k.runs ? { ...next, runs: k.runs } : next));
      })
      .catch(() => {}); // offline or server trouble: the saved answer stays
    return () => {
      live = false;
    };
  }, [userId, role, isOnline]);

  useEffect(() => {
    if (!userId || !access) return;
    setKnown((k) => ({ userId, memberships: k?.userId === userId ? k.memberships : [], runs }));
  }, [userId, access, runs]);

  useEffect(() => {
    if (known) saveJSON(STORAGE_KEYS.schoolWords, known);
  }, [known]);

  const memberships = known && known.userId === userId ? known.memberships : [];
  const byRole = role === 'institution' && known && known.userId === userId && known.runs ? { institution_kind: known.runs } : null;
  const words = schoolWords(schoolKind(byRole ?? membershipForRole(memberships, role)));
  return <SchoolWordsContext.Provider value={words}>{children}</SchoolWordsContext.Provider>;
}
