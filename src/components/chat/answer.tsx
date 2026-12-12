import React, { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Text, makeStyles, useTheme } from '@/theme';
import { MarkdownText } from '@/components/markdown-text';
import { PartnerWidget } from '@/components/partner-widget';
import { ReportAnswer } from '@/components/report-answer';
import { SourceCard } from '@/components/source-card';
import type { ChatMessage } from '@/context/conversations-context';
import type { SourceHit } from '@/utils/source-search';

/** Opens a cited source at the right spot (lecture second, material passages, paper). */
export function openSource(hit: SourceHit) {
  if (hit.kind === 'lecture') {
    router.push({ pathname: '/lecture/[id]', params: { id: hit.id, tab: 'transcript', t: String(hit.seconds ?? 0) } } as any);
  } else if (hit.kind === 'paper') {
    router.push({ pathname: '/scholar/paper/[id]', params: { id: hit.id } } as any);
  } else {
    router.push({ pathname: '/material/[id]', params: { id: hit.id, tab: 'passages' } } as any);
  }
}

/** The student's question: a bubble on the right. */
export function QuestionBubble({ text }: { text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.question}>
      <Text variant="body" color="on-primary" selectable>
        {text}
      </Text>
    </View>
  );
}

/**
 * Zuri's answer (design system AnswerBubble, modern layout): full width, no bubble,
 * so long answers read like a page. Source chips under it open the exact spot;
 * "Show passages" expands the quotes. Actions: share, try again, report.
 */
export function AnswerBlock({
  msg,
  streaming = false,
  onRetry,
}: {
  msg: Pick<ChatMessage, 'text' | 'sources' | 'widget' | 'citations' | 'failed' | 'stopped'>;
  streaming?: boolean;
  onRetry?: () => void;
}) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [showPassages, setShowPassages] = useState(false);
  const sources = msg.sources ?? [];

  const share = () => {
    Share.share({ message: msg.text }).catch(() => {});
  };

  return (
    <View style={styles.answer}>
      <View style={styles.byline}>
        <View style={styles.mark}>
          <Ionicons name="sparkles" size={12} color={colors['on-tint']} />
        </View>
        <Text variant="caption" color="text-muted">
          Zuri
        </Text>
      </View>

      {msg.failed ? (
        <View style={styles.failed}>
          <Ionicons name="alert-circle-outline" size={size['icon-md']} color={colors.danger} />
          <View style={{ flex: 1 }}>
            <MarkdownText text={msg.text} style={styles.body} />
          </View>
        </View>
      ) : (
        <MarkdownText text={msg.text} style={styles.body} />
      )}

      {msg.stopped && (
        <Text variant="footnote" color="text-subtle">
          You stopped this answer.
        </Text>
      )}
      {msg.widget && <PartnerWidget widget={msg.widget} />}
      {msg.citations && (
        <Text variant="footnote" color="text-subtle">
          From your course: {msg.citations.slice(0, 3).join(' · ')}
        </Text>
      )}

      {sources.length > 0 && !streaming && (
        <View style={styles.sources}>
          <View style={styles.chips}>
            {sources.map((s, i) => (
              <Pressable
                key={`${s.id}-${s.location}-${i}`}
                onPress={() => openSource(s)}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Source ${i + 1}: ${s.title}, ${s.location}`}
                hitSlop={{ top: 6, bottom: 6 }}
              >
                <Text variant="caption" color="on-tint" style={styles.chipNum}>
                  {i + 1}
                </Text>
                <Ionicons
                  name={s.kind === 'lecture' ? 'mic-outline' : s.kind === 'paper' ? 'library-outline' : 'document-text-outline'}
                  size={size['icon-sm']}
                  color={colors['on-tint']}
                />
                <Text variant="caption" color="on-tint" numberOfLines={1} style={styles.chipText}>
                  {s.courseCode ? `${s.courseCode} · ` : ''}
                  {s.location}
                </Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            onPress={() => setShowPassages((v) => !v)}
            style={styles.toggle}
            accessibilityRole="button"
            accessibilityState={{ expanded: showPassages }}
          >
            <Text variant="caption" color="accent-text">
              {showPassages ? 'Hide passages' : `Show the ${sources.length === 1 ? 'passage' : `${sources.length} passages`} Zuri used`}
            </Text>
            <Ionicons name={showPassages ? 'chevron-up' : 'chevron-down'} size={size['icon-sm']} color={colors['accent-text']} />
          </Pressable>
          {showPassages && sources.map((s, i) => <SourceCard key={`${s.id}-${s.location}-card-${i}`} hit={s} index={i} />)}
        </View>
      )}

      {!streaming && (
        <View style={styles.actions}>
          {msg.failed && /sign in/i.test(msg.text) && (
            <Pressable
              onPress={() => router.push('/onboarding/sign-in' as Href)}
              style={styles.action}
              accessibilityRole="button"
              accessibilityLabel="Sign in"
              hitSlop={8}
            >
              <Ionicons name="log-in-outline" size={size['icon-sm']} color={colors['accent-text']} />
              <Text variant="caption" color="accent-text">
                Sign in
              </Text>
            </Pressable>
          )}
          {onRetry && (
            <Pressable onPress={onRetry} style={styles.action} accessibilityRole="button" accessibilityLabel="Try again" hitSlop={8}>
              <Ionicons name="refresh" size={size['icon-sm']} color={colors['text-muted']} />
              <Text variant="caption" color="text-muted">
                Try again
              </Text>
            </Pressable>
          )}
          {!msg.failed && (
            <Pressable onPress={share} style={styles.action} accessibilityRole="button" accessibilityLabel="Share or copy this answer" hitSlop={8}>
              <Ionicons name="share-outline" size={size['icon-sm']} color={colors['text-muted']} />
              <Text variant="caption" color="text-muted">
                Share
              </Text>
            </Pressable>
          )}
          {!msg.failed && <ReportAnswer text={msg.text} surface="chat" />}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  question: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.lg,
    borderBottomRightRadius: t.radius.sm,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
  },
  answer: { alignSelf: 'stretch', gap: t.space[3] },
  byline: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  mark: {
    width: 20,
    height: 20,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { ...t.type.body, color: t.colors.text },
  failed: {
    flexDirection: 'row',
    gap: t.space[3],
    backgroundColor: t.colors['danger-container'],
    borderRadius: t.radius.md,
    padding: t.space[3],
  },
  sources: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    maxWidth: '100%',
    minHeight: 32,
    backgroundColor: t.colors.tint,
    borderRadius: t.radius.sm,
    paddingHorizontal: t.space[2],
  },
  chipNum: { fontFamily: t.type.headline.fontFamily },
  chipText: { flexShrink: 1 },
  pressed: { opacity: 0.8 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], alignSelf: 'flex-start', minHeight: 32 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space[4], flexWrap: 'wrap' },
  action: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], minHeight: 32 },
}));
