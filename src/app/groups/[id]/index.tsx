import React, { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { Layer } from '@/components/layers';
import { GroupFeed } from '@/components/sharing/group-feed';
import { ShareSheet } from '@/components/sharing/share-sheet';
import { useNetwork } from '@/context/network-context';
import { askFirst } from '@/services/ask-first';
import { listGroups, type GroupCardDTO } from '@/services/groups-api';
import { Button, Text } from '@/theme';
import { loadJSON } from '@/utils/storage';

/** Kept by the groups list, so the title is there at once and offline. */
const CACHE_KEY = 'zuri.groups.mine.v1';

/** One course group: what's been posted. Members are one tap away. */
export default function GroupScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { isOnline } = useNetwork();
  const [group, setGroup] = useState<GroupCardDTO | null>(null);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    loadJSON<GroupCardDTO[]>(CACHE_KEY).then((list) => {
      const mine = list?.find((g) => g.id === id);
      if (mine) setGroup((now) => now ?? mine);
    });
  }, [id]);
  useFocusEffect(
    useCallback(() => {
      if (!isOnline) return;
      listGroups()
        .then((list) => setGroup((now) => list.find((g) => g.id === id) ?? now))
        .catch(() => {}); // the posts below say so if the server can't be reached
    }, [id, isOnline]),
  );

  return (
    <>
      <Layer leave="back" leaveTo="/groups" label={group?.code} title="Posts" actions={[{ icon: 'people-outline', label: 'Members', onPress: () => router.push(`/groups/${id}/members` as Href) }]} footer={<Button label="Share something" onPress={() => setSharing(true)} block />}>
        {!isOnline && <Text color="text-muted">You’re offline. These are the last saved posts.</Text>}
        <GroupFeed courseId={id} lecturer={group?.my_role === 'lecturer'} />
      </Layer>
      <ShareSheet
        visible={sharing}
        onDismiss={() => setSharing(false)}
        courseId={id}
        onShared={(queued) => queued && askFirst('Saved to share', 'It’ll be shared when you’re back online.')}
      />
    </>
  );
}
