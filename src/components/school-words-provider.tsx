import React, { useEffect, useState } from 'react';
import { useNetwork } from '@/context/network-context';
import { SchoolWordsContext } from '@/context/school-words-context';
import { useSession } from '@/context/session-context';
import { membershipForRole } from '@/services/account-role';
import { listMemberships, type Membership } from '@/services/membership-api';
import { schoolKind, schoolWords } from '@/utils/school-words';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';

type Known = { userId: string; memberships: Pick<Membership, 'role' | 'status' | 'institution_id' | 'is_default' | 'institution_kind'>[] };

/**
 * Picks the wording from the signed-in account's memberships
 * (GET /users/me/memberships → institution_kind). The last answer is kept on
 * the phone, so a teacher who opens Zuri offline still sees their school's words.
 */
export function SchoolWordsProvider({ children }: { children: React.ReactNode }) {
  const { user, role } = useSession();
  const { isOnline } = useNetwork();
  const userId = user?.id;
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
        setKnown(next);
        saveJSON(STORAGE_KEYS.schoolWords, next);
      })
      .catch(() => {}); // offline or server trouble: the saved answer stays
    return () => {
      live = false;
    };
  }, [userId, role, isOnline]);

  const memberships = known && known.userId === userId ? known.memberships : [];
  const words = schoolWords(schoolKind(membershipForRole(memberships, role)));
  return <SchoolWordsContext.Provider value={words}>{children}</SchoolWordsContext.Provider>;
}
