import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useFeed } from '@/context/feed-context';
import { EmptyState } from '@/components/states/state-view';
import { relativeTime, type FeedItem } from '@/utils/recommendations';
import { useSession } from '@/context/session-context';
import { getHistory, type ServerNotification } from '@/services/notification-api';
import { makeStyles, useTheme } from '@/theme';

const GROUPS: { title: string; kinds: FeedItem['kind'][] }[] = [
  { title: 'NEEDS ATTENTION', kinds: ['class-soon', 'deadline', 'exam', 'lecture-waiting'] },
  { title: 'RECOMMENDED FOR YOU', kinds: ['gap', 'study-today'] },
  { title: 'UPDATES', kinds: ['lecture-ready', 'material-ready'] },
];

/** Notification centre: everything that needs you, built from your own data. */
export default function NotificationCenterScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { items, isRead, markRead, markAllRead, dismiss, unread } = useFeed();
  const { user } = useSession();
  // Notifications Zuri's server has sent this account (GET /notifications/history).
  const [fromZuri, setFromZuri] = useState<ServerNotification[]>([]);
  useEffect(() => {
    if (!user) return;
    getHistory(30)
      .then(setFromZuri)
      .catch((e) => console.warn('[notifications] history not loaded', e));
  }, [user]);

  const open = (i: FeedItem) => {
    markRead(i.id);
    router.push(i.href as Href);
  };

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href))} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Notifications</Text>
        <Pressable onPress={markAllRead} disabled={!unread} hitSlop={10}>
          <Text style={[styles.markAll, !unread && { opacity: 0.4 }]}>Mark all read</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {fromZuri.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            <Text style={styles.group}>From Zuri</Text>
            <View style={styles.card}>
              {fromZuri.map((n, idx) => (
                <View key={n.id} style={[styles.row, idx > 0 && styles.rowBorder]}>
                  <View style={styles.icon}>
                    <Ionicons name={n.channel === 'email' ? 'mail-outline' : 'notifications-outline'} size={18} color={colors.text} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.title} numberOfLines={2}>
                      {n.title}
                    </Text>
                    <Text style={styles.body} numberOfLines={3}>
                      {n.body}
                    </Text>
                    <Text style={styles.time}>{relativeTime(n.sent_at)}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}
        {items.length === 0 && fromZuri.length === 0 ? (
          <EmptyState
            icon="notifications-outline"
            title="You’re all caught up"
            message="Upcoming classes, deadlines, lecture notes and study suggestions will show up here."
          />
        ) : (
          GROUPS.map((g) => {
            const list = items.filter((i) => g.kinds.includes(i.kind));
            if (!list.length) return null;
            return (
              <View key={g.title} style={{ marginBottom: 20 }}>
                <Text style={styles.group}>{g.title}</Text>
                <View style={styles.card}>
                  {list.map((i, idx) => {
                    const read = isRead(i.id);
                    return (
                      <Pressable
                        key={i.id}
                        style={({ pressed }) => [styles.row, idx > 0 && styles.rowBorder, pressed && { opacity: 0.8 }]}
                        onPress={() => open(i)}
                        accessibilityRole="button"
                        accessibilityLabel={`${read ? '' : 'Unread. '}${i.title}. ${i.body}`}
                      >
                        <View style={[styles.icon, !read && styles.iconUnread]}>
                          <Ionicons name={i.icon} size={18} color={colors.text} />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={styles.titleRow}>
                            <Text style={[styles.title, !read && styles.titleUnread]} numberOfLines={2}>
                              {i.title}
                            </Text>
                            {!read && <View style={styles.dot} />}
                          </View>
                          <Text style={styles.body} numberOfLines={2}>
                            {i.body}
                          </Text>
                          <Text style={styles.time}>{relativeTime(i.at)}</Text>
                        </View>
                        <Pressable onPress={() => dismiss(i.id)} hitSlop={10} accessibilityLabel="Dismiss">
                          <Ionicons name="close" size={16} color={colors['text-subtle']} />
                        </Pressable>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          })
        )}
        <Pressable style={styles.settings} onPress={() => router.push('/settings/notifications' as Href)}>
          <Ionicons name="options-outline" size={16} color={colors['text-muted']} />
          <Text style={styles.settingsText}>Notification settings</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.space[5], borderBottomWidth: 1, borderBottomColor: t.colors.border },
  topTitle: { ...t.type.subhead, color: t.colors.text },
  markAll: { ...t.type.caption, color: t.colors['accent-text'] },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center' },
  group: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginBottom: t.space[2] },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4] , boxShadow: t.shadows.card },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[3], paddingVertical: t.space[4] },
  rowBorder: { borderTopWidth: 1, borderTopColor: t.colors.border },
  icon: { width: 36, height: 36, borderRadius: t.radius.md, backgroundColor: t.colors['surface-sunken'], alignItems: 'center', justifyContent: 'center' },
  iconUnread: { backgroundColor: t.colors.tint },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  title: { ...t.type.subhead, flex: 1, color: t.colors['text-muted'] },
  titleUnread: { fontFamily: 'Inter_600SemiBold', color: t.colors.text },
  dot: { width: 8, height: 8, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  body: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: 2 },
  time: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: t.space[1] },
  settings: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[2], paddingVertical: t.space[3] },
  settingsText: { ...t.type.caption, color: t.colors['text-muted'] },
}));
