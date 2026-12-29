import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TextLink } from '@/components/layers';
import { useConversations, type Conversation } from '@/context/conversations-context';
import { Button, makeStyles, Text, TextField, useTheme } from '@/theme';
import { groupChats, repeatedChats } from '@/utils/chat-history';

/**
 * The side panel of the chat: New chat on top, every old chat under it. It slides in over
 * the chat you're in, so looking for an old one never takes you to another screen.
 */
export function ChatPanel({
  visible,
  currentId,
  onClose,
  onNew,
  onOpen,
  onRemoved,
}: {
  visible: boolean;
  currentId?: string;
  onClose: () => void;
  onNew: () => void;
  onOpen: (chat: Conversation) => void;
  /** The chat on screen was deleted. */
  onRemoved: () => void;
}) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const panel = Math.min(360, width * 0.86);
  const [slide] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!visible) return;
    slide.setValue(0);
    let live = true;
    const open = (duration: number) => live && Animated.timing(slide, { toValue: 1, duration, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => open(reduce ? 0 : 220), () => open(220));
    return () => {
      live = false;
    };
  }, [visible, slide]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.fill}>
        <Animated.View style={[styles.shade, { opacity: slide }]}>
          <Pressable style={styles.fill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close chat history" />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          style={[styles.panel, { width: panel, transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [-panel, 0] }) }] }]}
        >
          <SafeAreaView edges={['top', 'bottom', 'left']} style={styles.fill}>
            {visible && <PanelBody currentId={currentId} onNew={onNew} onOpen={onOpen} onRemoved={onRemoved} />}
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  );
}

function PanelBody({ currentId, onNew, onOpen, onRemoved }: { currentId?: string; onNew: () => void; onOpen: (c: Conversation) => void; onRemoved: () => void }) {
  const styles = useStyles();
  const { conversations, toggleSaved, rename, remove } = useConversations();
  const [query, setQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [more, setMore] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const q = query.trim().toLowerCase();
  const list = conversations
    .filter((c) => !savedOnly || c.saved)
    .filter((c) => !q || c.title.toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q)));
  const repeats = repeatedChats(conversations).filter((c) => c.id !== currentId);
  const drop = (id: string) => {
    remove(id);
    setMore(null);
    if (id === currentId) onRemoved();
  };

  return (
    <>
      <View style={styles.top}>
        <Button label="New chat" onPress={onNew} block />
        <Text variant="headline" accessibilityRole="header">
          Chat history
        </Text>
        {conversations.length > 0 && <TextField label="Search your chats" value={query} onChangeText={setQuery} autoCorrect={false} returnKeyType="search" />}
      </View>
      <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
        {!list.length && <Text color="text-muted">{q ? 'Nothing matches that.' : savedOnly ? 'Nothing saved yet.' : 'Your chats show here.'}</Text>}
        {groupChats(list).map((g) => (
          <View key={g.label}>
            <Text variant="footnote" color="text-muted" accessibilityRole="header" style={styles.group}>
              {g.label}
            </Text>
            {g.chats.map((c) => (
              <ChatRow
                key={c.id}
                chat={c}
                current={c.id === currentId}
                open={more === c.id}
                onPress={() => onOpen(c)}
                onMore={() => setMore(more === c.id ? null : c.id)}
                onSave={() => {
                  toggleSaved(c.id);
                  setMore(null);
                }}
                onRename={(title) => {
                  rename(c.id, title);
                  setMore(null);
                }}
                onDelete={() => drop(c.id)}
              />
            ))}
          </View>
        ))}
        {(savedOnly || conversations.some((c) => c.saved)) && <TextLink label={savedOnly ? 'Show all chats' : 'Show saved only'} onPress={() => setSavedOnly(!savedOnly)} />}
        {!q && !savedOnly && repeats.length > 0 && (
          <TextLink
            tone={clearing ? 'danger' : 'text-muted'}
            label={clearing ? `Yes, delete ${repeats.length === 1 ? 'it' : `all ${repeats.length}`}. The newest of each stays` : `Clear ${repeats.length} repeated ${repeats.length === 1 ? 'chat' : 'chats'}`}
            onPress={() => {
              if (clearing) repeats.forEach((c) => remove(c.id));
              setClearing(!clearing);
            }}
          />
        )}
      </ScrollView>
    </>
  );
}

function ChatRow(p: {
  chat: Conversation;
  current: boolean;
  open: boolean;
  onPress: () => void;
  onMore: () => void;
  onSave: () => void;
  onRename: (title: string) => void;
  onDelete: () => void;
}) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [step, setStep] = useState<'' | 'rename' | 'delete'>('');
  const [title, setTitle] = useState(p.chat.title);
  useEffect(() => {
    if (!p.open) setStep('');
  }, [p.open]);
  return (
    <View style={[styles.row, p.current && styles.current]}>
      <View style={styles.line}>
        <Pressable onPress={p.onPress} accessibilityRole="button" accessibilityLabel={p.chat.title} accessibilityState={{ selected: p.current }} style={({ pressed }) => [styles.name, pressed && styles.pressed]}>
          {p.chat.saved && <Ionicons name="star" size={size['icon-sm']} color={colors['accent-text']} />}
          <Text numberOfLines={1} style={styles.fill}>
            {p.chat.title}
          </Text>
        </Pressable>
        <Pressable onPress={p.onMore} accessibilityRole="button" accessibilityLabel={`More for ${p.chat.title}`} accessibilityState={{ expanded: p.open }} style={styles.more}>
          <Ionicons name={p.open ? 'close' : 'ellipsis-horizontal'} size={size['icon-md']} color={colors['text-muted']} />
        </Pressable>
      </View>
      {p.open && step === 'rename' && (
        <View style={styles.rename}>
          <TextField label="Name" value={title} onChangeText={setTitle} maxLength={120} autoFocus />
          <Button size="sm" label="Save name" disabled={!title.trim()} onPress={() => p.onRename(title.trim())} />
        </View>
      )}
      {p.open && step !== 'rename' && (
        <View style={styles.actions}>
          <TextLink label={p.chat.saved ? 'Unsave' : 'Save'} onPress={p.onSave} />
          <TextLink label="Rename" onPress={() => setStep('rename')} />
          <TextLink tone="danger" label={step === 'delete' ? 'Yes, delete' : 'Delete'} onPress={() => (step === 'delete' ? p.onDelete() : setStep('delete'))} />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  shade: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: t.colors.scrim },
  panel: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: t.colors.surface, boxShadow: t.shadows.raised },
  top: { gap: t.space[4], paddingHorizontal: t.space[4], paddingTop: t.space[4], paddingBottom: t.space[2] },
  list: { paddingHorizontal: t.space[4], paddingBottom: t.space[6], gap: t.space[2] },
  group: { paddingTop: t.space[3], paddingBottom: t.space[1] },
  row: { borderRadius: t.radius.md, marginHorizontal: -t.space[2], paddingHorizontal: t.space[2] },
  current: { backgroundColor: t.colors['surface-sunken'] },
  line: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size['touch-target'] },
  more: { width: t.size['touch-target'], height: t.size['touch-target'], alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  actions: { flexDirection: 'row', gap: t.space[5] },
  rename: { gap: t.space[2], paddingBottom: t.space[3] },
}));
