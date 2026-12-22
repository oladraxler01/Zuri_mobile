import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StatusBar } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useConversations } from '@/context/conversations-context';
import { useAcademic } from '@/context/academic-context';
import { Segmented } from '@/components/ui/chip';
import { EmptyState } from '@/components/states/state-view';
import { formatLectureDate } from '@/utils/time';
import { makeStyles, useTheme } from '@/theme';

/** Conversation history (all chats) and saved conversations (starred). */
export default function AskHistoryScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { conversations, toggleSaved, remove } = useConversations();
  const { state } = useAcademic();
  const [view, setView] = useState<'all' | 'saved'>('all');
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();
  const list = conversations
    .filter((c) => view === 'all' || c.saved)
    .filter((c) => !q || c.title.toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q)));
  const scopeLabel = (c: (typeof conversations)[number]) =>
    c.scope.materialId
      ? 'One document'
      : c.scope.projectId
        ? 'Research project'
        : `${c.scope.courseId ? state.courses.find((x) => x.id === c.scope.courseId)?.code ?? 'Course' : 'All courses'} · ${c.scope.mode === 'notes' ? 'My notes' : 'Everything'}`;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Conversations</Text>
        <Pressable onPress={() => router.replace('/ask' as Href)} hitSlop={10} accessibilityLabel="New conversation">
          <Ionicons name="create-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Segmented<'all' | 'saved'>
          options={[
            { key: 'all', label: `History · ${conversations.length}` },
            { key: 'saved', label: `Saved · ${conversations.filter((c) => c.saved).length}` },
          ]}
          value={view}
          onChange={setView}
        />
        {conversations.length > 0 && (
          <View style={styles.search}>
            <Ionicons name="search" size={16} color={colors['text-subtle']} />
            <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder="Search conversations" placeholderTextColor={colors['text-subtle']} />
          </View>
        )}

        {list.length === 0 ? (
          <EmptyState
            compact
            icon={view === 'saved' ? 'star-outline' : 'chatbubbles-outline'}
            title={view === 'saved' ? 'No saved conversations' : q ? 'No matches' : 'No conversations yet'}
            message={view === 'saved' ? 'Tap the star in a conversation to keep it here.' : 'Questions you ask Zuri are kept here so you can come back to them.'}
            primary={!q ? { label: 'Ask a question', icon: 'chatbubble-ellipses-outline', onPress: () => router.replace('/ask' as Href) } : undefined}
          />
        ) : (
          <View style={styles.card}>
            {list.map((c, i) => (
              <Pressable
                key={c.id}
                style={({ pressed }) => [styles.row, i > 0 && styles.rowBorder, pressed && { opacity: 0.8 }]}
                onPress={() => router.push({ pathname: '/ask', params: { conversationId: c.id } } as any)}
                accessibilityRole="button"
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.title} numberOfLines={2}>
                    {c.title}
                  </Text>
                  <Text style={styles.meta}>
                    {scopeLabel(c)} · {c.messages.filter((m) => m.role === 'user').length} questions · {formatLectureDate(c.updatedAt)}
                  </Text>
                </View>
                <Pressable onPress={() => toggleSaved(c.id)} hitSlop={10} accessibilityLabel={c.saved ? 'Unsave' : 'Save'}>
                  <Ionicons name={c.saved ? 'star' : 'star-outline'} size={19} color={c.saved ? colors['accent-text'] : colors['text-subtle']} />
                </Pressable>
                <Pressable onPress={() => remove(c.id)} hitSlop={10} accessibilityLabel="Delete conversation">
                  <Ionicons name="trash-outline" size={18} color={colors['text-subtle']} />
                </Pressable>
              </Pressable>
            ))}
          </View>
        )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.space[5], borderBottomWidth: 1, borderBottomColor: t.colors.border },
  topTitle: { ...t.type.subhead, color: t.colors.text },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center', gap: t.space[3] },
  search: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], height: 44, borderRadius: t.radius.lg, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors['surface-raised'], paddingHorizontal: t.space[4] },
  searchInput: { ...t.type.footnote, flex: 1, color: t.colors.text },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4] , boxShadow: t.shadows.card },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[4], paddingVertical: t.space[4] },
  rowBorder: { borderTopWidth: 1, borderTopColor: t.colors.border },
  title: { ...t.type.subhead, color: t.colors.text },
  meta: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 2 },
}));
