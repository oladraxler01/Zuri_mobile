import React, { useState } from 'react';
import { Modal, View, Text, Pressable, TextInput, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { REPORT_REASONS, reportAiAnswer, type ReportReason, type ReportSurface } from '@/services/report-api';
import { makeStyles, useTheme } from '@/theme';

/**
 * A small "Report" link under an AI answer. Opens a sheet to pick a reason and
 * add a note, then sends it to the server. The answer itself stays on screen.
 */
export function ReportAnswer({ text, surface, refId }: { text: string; surface: ReportSurface; refId?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  if (!text.trim()) return null;

  const close = () => {
    setOpen(false);
    setError('');
  };

  const send = async () => {
    if (!reason || busy) return;
    setBusy(true);
    setError('');
    try {
      await reportAiAnswer({ surface, reason, text, ref: refId, note });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t send. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Pressable
        onPress={() => (sent ? undefined : setOpen(true))}
        style={styles.link}
        accessibilityRole="button"
        accessibilityLabel={sent ? 'Answer reported' : 'Report this answer'}
        hitSlop={8}
      >
        <Ionicons name={sent ? 'checkmark' : 'flag-outline'} size={13} color={colors['text-subtle']} />
        <Text style={styles.linkText}>{sent ? 'Reported' : 'Report'}</Text>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {sent ? (
              <>
                <Text style={styles.title}>Thanks for telling us</Text>
                <Text style={styles.message}>
                  We’ll review this answer. AI can make mistakes, so check important facts against your notes.
                </Text>
                <Pressable style={styles.primary} onPress={close} accessibilityRole="button">
                  <Text style={styles.primaryText}>Done</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.title}>Report this answer</Text>
                <Text style={styles.message}>What’s the problem?</Text>
                <View style={styles.reasons}>
                  {REPORT_REASONS.map((r) => (
                    <Pressable
                      key={r.value}
                      onPress={() => setReason(r.value)}
                      style={[styles.reason, reason === r.value && styles.reasonOn]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: reason === r.value }}
                    >
                      <Text style={[styles.reasonText, reason === r.value && styles.reasonTextOn]}>{r.label}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  style={styles.input}
                  value={note}
                  onChangeText={setNote}
                  placeholder="Tell us more (optional)"
                  placeholderTextColor={colors['text-subtle']}
                  multiline
                  maxLength={1000}
                />
                {!!error && <Text style={styles.error}>{error}</Text>}
                <Pressable
                  style={[styles.primary, (!reason || busy) && styles.disabled]}
                  onPress={send}
                  disabled={!reason || busy}
                  accessibilityRole="button"
                >
                  {busy ? <ActivityIndicator color={colors['on-primary']} /> : <Text style={styles.primaryText}>Send report</Text>}
                </Pressable>
                <Pressable style={styles.cancel} onPress={close} accessibilityRole="button">
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  link: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], alignSelf: 'flex-start', marginTop: t.space[2], minHeight: 24 },
  linkText: { ...t.type.caption, color: t.colors['text-subtle'] },
  backdrop: { flex: 1, backgroundColor: t.colors.scrim, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: t.space[6], paddingBottom: t.space[8], gap: t.space[3] },
  title: { ...t.type['title-2'], color: t.colors.text },
  message: { ...t.type.callout, color: t.colors['text-muted'] },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2], marginVertical: t.space[1] },
  reason: { paddingHorizontal: t.space[4], minHeight: 40, justifyContent: 'center', borderRadius: t.radius.lg, borderWidth: 1, borderColor: t.colors.border },
  reasonOn: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  reasonText: { ...t.type.subhead, color: t.colors.text },
  reasonTextOn: { color: t.colors['on-primary'] },
  input: { ...t.type.callout,
    minHeight: 80,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-sunken'],
    padding: t.space[3],
    color: t.colors.text,
    textAlignVertical: 'top',
  },
  error: { ...t.type.footnote, color: t.colors.danger },
  primary: { height: 52, borderRadius: t.radius.md, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: t.space[1] },
  disabled: { opacity: 0.5 },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
  cancel: { height: 52, borderRadius: t.radius.full, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center' },
  cancelText: { ...t.type.subhead, color: t.colors.text },
}));
