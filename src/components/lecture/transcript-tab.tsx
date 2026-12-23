import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, type ScrollViewInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { TranscriptSegment } from '@/types/lecture';
import { formatClock } from '@/utils/time';
import { useSchoolWords } from '@/context/school-words-context';
import { useTabStyles } from './tab-styles';
import { makeStyles, useTheme } from '@/theme';

interface Props {
  transcript: TranscriptSegment[];
  currentTime: number;
  playing: boolean;
  canSeek: boolean;
  onSeek: (seconds: number) => void;
}

/** Timestamped transcript that highlights and follows the audio. */
export function TranscriptTab({ transcript, currentTime, playing, canSeek, onSeek }: Props) {
  const words = useSchoolWords();
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [follow, setFollow] = useState(true);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const positions = useRef<Record<number, number>>({});

  const activeIdx = useMemo(
    () => transcript.findIndex((s) => currentTime >= s.start && currentTime < s.end),
    [transcript, currentTime]
  );

  const q = query.trim().toLowerCase();
  const visible = q ? transcript.filter((s) => s.text.toLowerCase().includes(q)) : transcript;

  // Keep the current line in view while audio plays.
  useEffect(() => {
    if (!follow || !playing || q || activeIdx < 0) return;
    const y = positions.current[activeIdx];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - 120), animated: true });
  }, [activeIdx, follow, playing, q]);

  if (!transcript.length) {
    return (
      <View style={t.empty}>
        <Ionicons name="document-text-outline" size={28} color={colors['text-subtle']} />
        <Text style={t.emptyText}>No transcript for this {words.lecture}.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.toolbar}>
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={colors['text-subtle']} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search transcript"
            placeholderTextColor={colors['text-subtle']}
            value={query}
            onChangeText={setQuery}
          />
          {!!query && (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={16} color={colors['text-subtle']} />
            </Pressable>
          )}
        </View>
        {canSeek && (
          <Pressable
            onPress={() => setFollow((f) => !f)}
            style={[styles.follow, follow && styles.followOn]}
            accessibilityRole="switch"
            accessibilityState={{ checked: follow }}
            accessibilityLabel="Follow audio"
          >
            <Ionicons name="locate" size={14} color={follow ? colors['on-primary'] : colors.text} />
            <Text style={[styles.followText, follow && { color: colors['on-primary'] }]}>Follow</Text>
          </Pressable>
        )}
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={t.scroll}
        onScrollBeginDrag={() => setFollow(false)}
      >
        {q && (
          <Text style={styles.resultCount}>
            {visible.length} {visible.length === 1 ? 'match' : 'matches'}
          </Text>
        )}
        {visible.map((seg) => {
          const idx = transcript.indexOf(seg);
          const active = idx === activeIdx;
          return (
            <Pressable
              key={idx}
              disabled={!canSeek}
              onLayout={(e) => {
                positions.current[idx] = e.nativeEvent.layout.y;
              }}
              onPress={() => onSeek(seg.start)}
              style={({ pressed }) => [styles.line, active && styles.lineActive, pressed && { opacity: 0.8 }]}
              accessibilityRole={canSeek ? 'button' : 'text'}
              accessibilityLabel={`${formatClock(seg.start)}. ${seg.text}`}
            >
              <View style={t.timeChip}>
                <Text style={t.timeChipText}>{formatClock(seg.start)}</Text>
              </View>
              <Text style={[styles.lineText, active && styles.lineTextActive]}>{seg.text}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    paddingHorizontal: t.space[5],
    paddingTop: t.space[3],
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    height: 40,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
    paddingHorizontal: t.space[4],
  },
  searchInput: { ...t.type.footnote,
    flex: 1,
    color: t.colors.text,
  },
  follow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    height: 40,
    borderRadius: t.radius.lg,
    paddingHorizontal: t.space[3],
    backgroundColor: t.colors['surface-raised'],
   boxShadow: t.shadows.card },
  followOn: {
    backgroundColor: t.colors.primary,
    borderColor: t.colors.primary,
  },
  followText: { ...t.type.caption,
    color: t.colors.text,
  },
  resultCount: { ...t.type.caption,
    color: t.colors['text-subtle'],
    marginBottom: t.space[2],
  },
  line: {
    gap: t.space[2],
    paddingVertical: t.space[3],
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.md,
    marginHorizontal: -12,
  },
  lineActive: {
    backgroundColor: t.colors.tint,
  },
  lineText: { ...t.type.body,
    color: t.colors['text-muted'],
  },
  lineTextActive: {
    color: t.colors.text,
    fontFamily: 'Inter_500Medium',
  },
}));
