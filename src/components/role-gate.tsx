import React from 'react';
import { Redirect } from 'expo-router';
import type { Href } from 'expo-router';
import { useSession, type UserRole } from '@/context/session-context';
import { isLockedRole } from '@/services/account-role';

/**
 * Keeps each role inside its own app. If the signed-in role doesn't match,
 * send the user back to the root, which routes them to the right place.
 * While only students can use Zuri, the other apps are closed to everyone.
 */
export function RoleGate({ role, children }: { role: UserRole; children: React.ReactNode }) {
  const session = useSession();
  if (isLockedRole(role) || session.role !== role) {
    return <Redirect href={'/' as Href} />;
  }
  return <>{children}</>;
}
