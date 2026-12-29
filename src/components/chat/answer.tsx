import React, { useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { BottomSheet, haptics, Text, makeStyles, useTheme } from '@/theme';
import { FileChips } from '@/components/chat/file-chips';
import type { ChatFile } from '@/services/chat-files';
import { MarkdownText } from '@/components/markdown-text';
import { PartnerWidget } from '@/components/partner-widget';
import { ReportAnswer } from '@/components/report-answer';
import type { ChatMessage } from '@/context/conversations-context';
import { answerAsText } from '@/utils/chat-history';
import type { SourceHit } from '@/utils/source-search';

/** Opens a cited source at the right spot (lecture second, material passages, paper). */
export function openSource(hit: SourceHit) {
  if (hit.kind === 'lecture') {
    router.push({ pathname: '/lecture/[id]/transcript', params: { id: hit.id, t: String(hit.seconds ?? 0) } } as any);
  } else if (hit.kind === 'paper') {
    router.push({ pathname: '/scholar/paper/[id]', params: { id: hit.id } } as any);
  } else {
    router.push({ pathname: '/material/[id]', params: { id: hit.id, tab: 'passages' } } as any);
  }
}

/** Copies, and says so for two seconds. */
function CopyLink({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = () =>
    Clipboard.setStringAsync(text).then(
      () => {
        haptics.light();
        setCopied(true);
      },
      () => {},
    );
  return <TextLink tone="text-muted" label={copied ? 'Copied' : label} onPress={copy} />;
}

/** The student's question: a bubble on the right. Tapping it offers to copy it, or to change it and ask again. */
export function QuestionBubble({ text, files, onEdit }: { text: string; files?: ChatFile[]; onEdit?: () => void }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.asked}>
      {!!files?.length && <FileChips files={files} end />}
      <Pressable style={styles.question} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel={`You asked: ${text}`} accessibilityHint="Copy or edit it" accessibilityState={{ expanded: open }}>
        <Text variant="body" color="on-primary">
          {text}
        </Text>
      </Pressable>
      {open && (
        <View style={styles.actions}>
          <CopyLink text={text} />
          {onEdit && (
            <TextLink
              tone="text-muted"
              label="Edit and ask again"
              onPress={() => {
                setOpen(false);
                onEdit();
              }}
            />
          )}
        </View>
      )}
    </View>
  );
}

/** How much of a passage the sources sheet shows before the tap that opens it. */
const QUOTE = 160;

/**
 * Zuri's answer: full width, no bubble, so it reads like a page. Where it came from,
 * and what else to do with it, each open as a sheet.
 */
export function AnswerBlock({
  msg,
  streaming = false,
  onRetry,
  followUps,
}: {
  msg: Pick<ChatMessage, 'text' | 'sources' | 'widget' | 'citations' | 'failed' | 'stopped'>;
  streaming?: boolean;
  onRetry?: () => void;
  /** What to ask next, one tap each, under the latest answer. */
  followUps?: { items: string[]; onAsk: (text: string) => void };
}) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [sheet, setSheet] = useSheet<'sources' | 'more'>();
  const close = () => setSheet(null);
  const sources = msg.sources ?? [];

  return (
    <View style={styles.answer}>
      {msg.failed && !msg.stopped ? (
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

      {!streaming && (
        <View style={styles.actions}>
          {sources.length > 0 && <TextLink label="Where this came from" onPress={() => setSheet('sources')} />}
          {msg.failed && /sign in/i.test(msg.text) && <TextLink label="Sign in" onPress={() => router.push('/onboarding/sign-in' as Href)} />}
          {onRetry && <TextLink label="Try again" onPress={onRetry} />}
          {!msg.failed && !!msg.text && <CopyLink text={answerAsText(msg.text)} />}
          {!msg.failed && <TextLink tone="text-muted" label="More" onPress={() => setSheet('more')} />}
        </View>
      )}

      {!!followUps?.items.length && (
        <View style={styles.next}>
          {followUps.items.map((q) => (
            <Pressable key={q} onPress={() => followUps.onAsk(q)} accessibilityRole="button" accessibilityLabel={`Ask: ${q}`} style={({ pressed }) => [styles.chip, pressed && styles.pressed]}>
              <Text variant="subhead">{q}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <BottomSheet visible={sheet === 'sources'} onDismiss={close} title="Where this came from" primary={{ label: 'OK', onPress: close }}>
        <Rows>
          {sources.map((s, i) => (
            <Row
              key={`${s.id}-${s.location}-${i}`}
              icon={s.kind === 'lecture' ? 'mic-outline' : s.kind === 'paper' ? 'library-outline' : 'document-text-outline'}
              title={s.text.length > QUOTE ? `“${s.text.slice(0, QUOTE).trim()}…”` : `“${s.text}”`}
              hint={[s.courseCode, s.title, s.location].filter(Boolean).join(' · ')}
              accessibilityLabel={`Source ${i + 1}: ${s.title}, ${s.location}`}
              onPress={() => {
                close();
                openSource(s);
              }}
            />
          ))}
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'more'} onDismiss={close} title="More">
        <Rows>
          <Row icon="share-outline" title="Share" accessibilityLabel="Share this answer" onPress={() => Share.share({ message: answerAsText(msg.text) }).catch(() => {})} />
        </Rows>
        <ReportAnswer text={msg.text} surface="chat" />
        <Text variant="footnote" color="text-muted">
          Zuri can make mistakes. Check important facts.
        </Text>
      </BottomSheet>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  asked: { alignItems: 'flex-end', gap: t.space[2] },
  question: {
    maxWidth: '85%',
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.lg,
    borderBottomRightRadius: t.radius.sm,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
  },
  answer: { alignSelf: 'stretch', gap: t.space[3] },
  body: { ...t.type.body, color: t.colors.text },
  failed: {
    flexDirection: 'row',
    gap: t.space[3],
    backgroundColor: t.colors['danger-container'],
    borderRadius: t.radius.md,
    padding: t.space[3],
  },
  next: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  chip: {
    minHeight: t.size['touch-target'],
    maxWidth: '100%',
    justifyContent: 'center',
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  pressed: { opacity: 0.6 },
  actions: { flexDirection: 'row', alignItems: 'center', columnGap: t.space[5], flexWrap: 'wrap' },
}));
