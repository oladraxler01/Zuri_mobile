import React, { useEffect, useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useFeed } from '@/context/feed-context';
import { useSession } from '@/context/session-context';
import { getHistory, type ServerNotification } from '@/services/notification-api';
import { BottomSheet, Text } from '@/theme';
import { relativeTime, type FeedItem } from '@/utils/recommendations';

const settings = () => router.push('/settings/notifications' as Href);

/** What needs you now. What you've already read, and Zuri's older messages, are under "Older". */
export default function NotificationsScreen() {
  const { items, isRead, markRead, markAllRead, dismiss } = useFeed();
  const { user } = useSession();
  const [fromZuri, setFromZuri] = useState<ServerNotification[]>([]);
  const [older, setOlder] = useState(false);
  const [message, setMessage] = useState<ServerNotification | null>(null);

  // What Zuri's server has sent this account (GET /notifications/history).
  useEffect(() => {
    if (!user) return;
    getHistory(30)
      .then(setFromZuri)
      .catch((e) => console.warn('[notifications] history not loaded', e));
  }, [user]);

  const unread = items.filter((i) => !isRead(i.id));
  const read = items.filter((i) => isRead(i.id));
  const hasOlder = read.length + fromZuri.length > 0;
  const open = (i: FeedItem) => {
    markRead(i.id);
    router.push(i.href as Href);
  };
  const row = (i: FeedItem) => (
    <Row key={i.id} icon={i.icon} title={i.title} hint={[i.body, relativeTime(i.at)].filter(Boolean).join(' · ')} onPress={() => open(i)} accessibilityLabel={`${isRead(i.id) ? '' : 'Unread. '}${i.title}. ${i.body}`} />
  );

  if (!unread.length && !older) {
    return (
      <Layer
        focus
        leave="back"
        footer={
          <>
            {hasOlder && <TextLink center label="Older" onPress={() => setOlder(true)} />}
            <TextLink center tone="text-muted" label="Reminder settings" onPress={settings} />
          </>
        }
      >
        <Mark icon="checkmark" />
        <Statement>You’re all caught up</Statement>
      </Layer>
    );
  }

  return (
    <>
      <Layer leave="back" title="Notifications" actions={[{ icon: 'options-outline', label: 'Reminder settings', onPress: settings }]}>
        <Rows>{unread.map(row)}</Rows>
        {unread.length > 1 && <TextLink label="Mark all as read" onPress={markAllRead} />}
        {hasOlder && !older && <TextLink label="Older" onPress={() => setOlder(true)} />}
        {older && (
          <Rows>
            {read.map(row)}
            {fromZuri.map((n) => (
              <Row key={n.id} icon={n.channel === 'email' ? 'mail-outline' : 'notifications-outline'} title={n.title} hint={relativeTime(n.sent_at)} onPress={() => setMessage(n)} />
            ))}
          </Rows>
        )}
        {older && read.length > 0 && <TextLink tone="text-muted" label="Clear the ones I’ve read" onPress={() => read.forEach((i) => dismiss(i.id))} />}
      </Layer>
      <BottomSheet visible={!!message} onDismiss={() => setMessage(null)} title={message?.title ?? ''} primary={{ label: 'OK', onPress: () => setMessage(null) }}>
        <Text>{message?.body}</Text>
      </BottomSheet>
    </>
  );
}
