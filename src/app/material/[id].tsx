import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView,Platform, Linking, ActivityIndicator, TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { ShareSheet } from '@/components/sharing/share-sheet';
import { Ionicons } from '@expo/vector-icons';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { FEATURES } from '@/constants/features';
import { useMaterials } from '@/context/materials-context';
import { useAcademic } from '@/context/academic-context';
import { categoryLabel, fileIcon, formatSize } from '@/components/materials/material-card';
import { PracticeTab } from '@/components/materials/practice-tab';
import { Chip, Segmented } from '@/components/ui/chip';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { StateView } from '@/components/states/state-view';
import { useProgress } from '@/context/progress-context';
import { conceptForQuestion } from '@/utils/mastery';
import { MATERIAL_CATEGORIES, type Material } from '@/types/material';
import { formatLectureDate } from '@/utils/time';
import { summariseMaterial } from '@/services/ai-api';
import { ReportAnswer } from '@/components/report-answer';
import { ListenButton } from '@/components/materials/listen-button';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';
import { radius, space, makeStyles, useTheme } from '@/theme';

type Tab = 'summary' | 'concepts' | 'questions' | 'passages';

export default function MaterialScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const { getMaterial, loaded, updateMaterial, retryMaterial, deleteMaterial, renameMaterial } = useMaterials();
  const { state } = useAcademic();
  const m = getMaterial(params.id);
  const [tab, setTab] = useState<Tab>(
    ['summary', 'concepts', 'questions', 'passages'].includes(params.tab ?? '') ? (params.tab as Tab) : 'summary'
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [openError, setOpenError] = useState('');
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const progress = useProgress();

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/materials' as Href));

  if (!loaded) return <View style={styles.container} />;
  if (!m) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center' }]}>
        <StateView icon="trash-outline" title="Not found" message="This material was deleted." primary={{ label: 'Go back', onPress: goBack }} />
      </SafeAreaView>
    );
  }

  const openDocument = async () => {
    setOpenError('');
    if (!m.uri) {
      setOpenError('This file was uploaded from another device, so it isn’t stored on this phone. Its summary and practice still work.');
      return;
    }
    try {
      if (Platform.OS === 'web') {
        await Linking.openURL(m.uri);
        return;
      }
      const file = new File(m.uri);
      if (await file.canPreview({ mimeType: m.mimeType })) {
        await file.preview({ title: m.name, mimeType: m.mimeType });
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(m.uri, { mimeType: m.mimeType, dialogTitle: m.name });
      } else {
        setOpenError('No app on this phone can open this file type.');
      }
    } catch {
      setOpenError('This file couldn’t be opened. It may have been removed from the phone.');
    }
  };

  const share = async () => {
    if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
      Sharing.shareAsync(m.uri, { mimeType: m.mimeType, dialogTitle: m.name }).catch(() => {});
    }
  };

  const a = m.analysis;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={goBack} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.topActions}>
          <Pressable
            onPress={() => updateMaterial(m.id, { pinned: !m.pinned })}
            hitSlop={10}
            accessibilityLabel={m.pinned ? 'Unpin' : 'Pin to top'}
          >
            <Ionicons name={m.pinned ? 'bookmark' : 'bookmark-outline'} size={21} color={m.pinned ? colors['accent-text'] : colors['text-muted']} />
          </Pressable>
          {!!m.serverId && m.uploaded !== false && (
            <Pressable onPress={() => setSharing(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Share this file">
              <Ionicons name="share-outline" size={20} color={colors['text-muted']} />
            </Pressable>
          )}
          <Pressable onPress={() => setConfirmDelete(true)} hitSlop={10} accessibilityLabel="Delete material">
            <Ionicons name="trash-outline" size={20} color={colors['text-muted']} />
          </Pressable>
        </View>
      </View>

      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.bigIcon}>
            <Ionicons name={fileIcon(m)} size={28} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>
              {m.courseCode ? `${m.courseCode} · ` : ''}
              {categoryLabel(m.category).toUpperCase()}
            </Text>
            <Text style={styles.title}>{a?.title ?? m.name}</Text>
            <Text style={styles.meta} numberOfLines={1}>
              {[m.name, formatSize(m.sizeBytes), formatLectureDate(m.addedAt)].filter(Boolean).join(' · ')}
            </Text>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable style={({ pressed }) => [styles.action, styles.actionPrimary, pressed && styles.pressed]} onPress={openDocument}>
            <Ionicons name="open-outline" size={18} color={colors['on-primary']} />
            <Text style={[styles.actionText, { color: colors['on-primary'] }]}>Open</Text>
          </Pressable>
          {Platform.OS !== 'web' && (
            <Pressable style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={share}>
              <Ionicons name="share-outline" size={18} color={colors.text} />
              <Text style={styles.actionText}>Share</Text>
            </Pressable>
          )}
          {m.status === 'ready' && (
            <Pressable
              style={({ pressed }) => [styles.action, pressed && styles.pressed]}
              onPress={() => router.push({ pathname: '/ask', params: { materialId: m.id } } as any)}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.text} />
              <Text style={styles.actionText}>Ask</Text>
            </Pressable>
          )}
        </View>
        {!!openError && <Text style={styles.error}>{openError}</Text>}

        {/* Status */}
        {m.status !== 'ready' || !a ? (
          <StatusBlock m={m} onRetry={() => retryMaterial(m.id)} />
        ) : (
          <>
            {a.source !== 'server' && (
              <View style={styles.banner}>
                <Ionicons name="information-circle-outline" size={18} color={colors['accent-text']} />
                <Text style={styles.bannerText}>
                  {a.source === 'local'
                    ? 'Basic analysis done on your phone from the file’s own text. Fuller results arrive when the document server is connected.'
                    : 'Sample results. The document server isn’t connected yet, so this shows example content. Tap Open to read your actual file.'}
                </Text>
              </View>
            )}

            <Segmented<Tab>
              options={[
                { key: 'summary', label: 'Summary' },
                { key: 'concepts', label: `Concepts${a.concepts.length ? ` ${a.concepts.length}` : ''}` },
                { key: 'questions', label: 'Practice' },
                { key: 'passages', label: 'Passages' },
              ]}
              value={tab}
              onChange={setTab}
            />

            <View style={{ marginTop: 16 }}>
              {tab === 'summary' && (
                <>
                  {a.summary ? (
                    <>
                      {a.source === 'server' && (
                        <ListenButton
                          materialId={m.id}
                          serverId={m.serverId}
                          savedUri={a.summaryAudioUri}
                          onSaved={(uri) => updateMaterial(m.id, { analysis: { ...a, summaryAudioUri: uri } })}
                        />
                      )}
                      <Text style={styles.body}>{a.summary}</Text>
                      <ReportAnswer text={a.summary} surface="summary" refId={m.serverId} />
                    </>
                  ) : summaryBusy ? (
                    <View style={{ alignItems: 'center', paddingVertical: 24, gap: 10 }}>
                      <ActivityIndicator color={colors.text} />
                      <Text style={styles.cardBody}>Zuri is summarising this document…</Text>
                    </View>
                  ) : (
                    <StateView
                      compact
                      icon="document-text-outline"
                      title="No summary on this phone yet"
                      message={summaryError || 'Zuri can summarise this document and list its key terms.'}
                      primary={
                        m.serverId
                          ? {
                              label: summaryError ? 'Try again' : 'Create summary',
                              onPress: async () => {
                                setSummaryBusy(true);
                                setSummaryError('');
                                try {
                                  const ai = await summariseMaterial(m.serverId!);
                                  const takeaways = (ai.key_takeaways ?? []).filter(Boolean);
                                  updateMaterial(m.id, {
                                    analysis: {
                                      ...a,
                                      summary: [ai.summary, ...takeaways.map((k) => `• ${k}`)].filter(Boolean).join('\n\n'),
                                      concepts: (ai.vocab_terms ?? [])
                                        .filter((v) => v?.term)
                                        .slice(0, 8)
                                        .map((v, i) => ({ id: `c${i}`, title: v.term, summary: v.definition ?? '', icon: 'bulb-outline' })),
                                    },
                                  });
                                } catch (e) {
                                  setSummaryError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
                                } finally {
                                  setSummaryBusy(false);
                                }
                              },
                            }
                          : undefined
                      }
                    />
                  )}
                  <Settings
                    m={m}
                    courses={state.courses}
                    onChange={(patch) => updateMaterial(m.id, patch)}
                    onRename={(title) => renameMaterial(m.id, title)}
                  />
                </>
              )}

              {tab === 'concepts' &&
                (a.concepts.length ? (
                  <View style={{ gap: 10 }}>
                    {a.concepts.map((c, i) => (
                      <View key={c.id} style={styles.card}>
                        <Text style={styles.cardTitle}>
                          {i + 1}. {c.title}
                        </Text>
                        {!!c.summary && <Text style={styles.cardBody}>{c.summary}</Text>}
                      </View>
                    ))}
                    <ReportAnswer
                      text={a.concepts.map((c) => [c.title, c.summary].filter(Boolean).join(': ')).join('\n')}
                      surface="summary"
                      refId={m.serverId}
                    />
                  </View>
                ) : (
                  <StateView compact icon="bulb-outline" title="No concepts found" message="Add headings (# Heading) to text files to have them listed here." />
                ))}

              {tab === 'questions' && (
                <View style={{ marginHorizontal: -20 }}>
                  <PracticeTab
                    analysis={a}
                    serverId={m.serverId}
                    onSave={(patch) => updateMaterial(m.id, { analysis: { ...a, ...patch } })}
                    onAnswer={(q, correct) =>
                      progress.log({
                        type: 'quiz-answer',
                        courseId: m.courseId,
                        courseCode: m.courseCode,
                        concept: conceptForQuestion(q, a.concepts),
                        correct,
                        sourceId: m.id,
                        sourceKind: 'material',
                      })
                    }
                    onCard={(card, knew) =>
                      progress.log({
                        type: 'flashcard',
                        courseId: m.courseId,
                        courseCode: m.courseCode,
                        concept: conceptForQuestion(
                          { id: '', question: card.front, options: [card.back], correctIndex: 0, explanation: '' },
                          a.concepts
                        ),
                        correct: knew,
                        sourceId: m.id,
                        sourceKind: 'material',
                      })
                    }
                  />
                </View>
              )}

              {tab === 'passages' &&
                (a.passages.length ? (
                  <View style={{ gap: 10 }}>
                    {a.passages.map((p) => (
                      <View key={p.id} style={styles.card}>
                        <Text style={styles.passageLoc}>{p.location}</Text>
                        <Text style={styles.cardBody}>{p.text}</Text>
                        <Text style={styles.cite}>
                          {a.title}, {p.location}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <StateView compact icon="reader-outline" title="No passages" message="No readable passages were found in this file." />
                ))}
            </View>
          </>
        )}
      </KeyboardAwareScrollView>

      <ConfirmSheet
        visible={confirmDelete}
        title="Delete this material?"
        message="The file and its study notes will be removed from this phone."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          const id = m.id;
          goBack();
          deleteMaterial(id);
        }}
      />
      <ShareSheet visible={sharing} onDismiss={() => setSharing(false)} source={{ type: 'material', material: m }} />
    </SafeAreaView>
  );
}

function StatusBlock({ m, onRetry }: { m: Material; onRetry: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (m.status === 'failed') {
    return (
      <StateView
        compact
        tone="error"
        icon="alert-circle-outline"
        title="Couldn’t process this file"
        message={`${m.error ?? 'Something went wrong.'} The file is still saved and can be opened.`}
        primary={{ label: 'Try again', icon: 'refresh', onPress: onRetry }}
      />
    );
  }
  if (m.status === 'waiting') {
    return (
      <StateView
        compact
        icon="cloud-offline-outline"
        title="Waiting for internet"
        message="Saved on your phone. It will be processed automatically when you’re back online."
      />
    );
  }
  const pct = Math.round((m.progress ?? 0) * 100);
  return (
    <View style={styles.progressCard}>
      <ActivityIndicator color={colors['accent-text']} />
      <View style={{ flex: 1 }}>
        <Text style={styles.cardTitle}>{m.status === 'uploading' ? `Uploading · ${pct}%` : 'Reading the document…'}</Text>
        <Text style={styles.cardBody}>Building a summary, key concepts, questions and passages.</Text>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${m.status === 'uploading' ? pct : 100}%` }]} />
        </View>
      </View>
    </View>
  );
}

function Settings({
  m,
  courses,
  onChange,
  onRename,
}: {
  m: Material;
  courses: { id: string; code: string }[];
  onChange: (patch: Partial<Material>) => void;
  onRename: (title: string) => Promise<void>;
}) {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const current = m.analysis?.title ?? m.name;
  const [title, setTitle] = useState(current);
  const [renaming, setRenaming] = useState(false);
  const [renameMsg, setRenameMsg] = useState('');
  const changed = title.trim() !== '' && title.trim() !== current;

  const saveTitle = async () => {
    if (!changed || renaming) return;
    setRenaming(true);
    setRenameMsg('');
    try {
      await onRename(title.trim());
      setRenameMsg('Saved.');
    } catch (e) {
      setRenameMsg(e instanceof Error ? e.message : 'Couldn’t rename it. Please try again.');
    } finally {
      setRenaming(false);
    }
  };

  return (
    <View style={styles.settings}>
      <Text style={styles.label}>NAME</Text>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <TextInput
          style={styles.titleInput}
          value={title}
          onChangeText={(v) => {
            setTitle(v);
            setRenameMsg('');
          }}
          onSubmitEditing={saveTitle}
          returnKeyType="done"
          maxLength={255}
          placeholder="Name this document"
          placeholderTextColor={colors['text-subtle']}
        />
        {changed && (
          <Pressable style={styles.titleSave} onPress={saveTitle} disabled={renaming} accessibilityLabel="Save the new name">
            {renaming ? <ActivityIndicator size="small" color={colors['on-primary']} /> : <Text style={styles.titleSaveText}>Save</Text>}
          </Pressable>
        )}
      </View>
      {!!renameMsg && <Text style={styles.hint}>{renameMsg}</Text>}
      <Text style={styles.label}>TYPE</Text>
      <View style={styles.wrap}>
        {MATERIAL_CATEGORIES.map((c) => (
          <Chip key={c.key} label={c.label} on={m.category === c.key} onPress={() => onChange({ category: c.key })} />
        ))}
      </View>
      <Text style={styles.label}>{words.course.toUpperCase()}</Text>
      <View style={styles.wrap}>
        {courses.map((c) => (
          <Chip key={c.id} label={c.code} on={m.courseId === c.id} onPress={() => onChange({ courseId: c.id, courseCode: c.code })} />
        ))}
      </View>
      {FEATURES.classmates && (
        <>
          <Text style={styles.label}>WHO CAN SEE IT</Text>
          <View style={styles.wrap}>
            <Chip label="Only me" icon="lock-closed-outline" on={m.visibility === 'private'} onPress={() => onChange({ visibility: 'private' })} />
            <Chip label={`${capital(words.course)} classmates`} icon="people-outline" on={m.visibility === 'course'} onPress={() => onChange({ visibility: 'course' })} />
          </View>
          <Text style={styles.hint}>Sharing with classmates takes effect once accounts are connected to your {words.school}.</Text>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  titleInput: { ...t.type.footnote,
    flex: 1,
    height: 44,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
    paddingHorizontal: t.space[3],
    color: t.colors.text,
  },
  titleSave: { height: 44, paddingHorizontal: t.space[4], borderRadius: t.radius.md, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center' },
  titleSaveText: { ...t.type.caption, color: t.colors['on-primary'] },
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.space[5] },
  topActions: { flexDirection: 'row', gap: t.space[5] },
  scroll: { padding: t.space[5], paddingTop: t.space[1], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center' },
  header: { flexDirection: 'row', gap: t.space[4], alignItems: 'flex-start' },
  bigIcon: { width: 56, height: 66, borderRadius: t.radius.md, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center' },
  eyebrow: { ...t.type.eyebrow, color: t.colors['accent-text'] },
  title: { ...t.type['title-1'], color: t.colors.text, marginTop: 2 },
  meta: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: t.space[1] },
  actions: { flexDirection: 'row', gap: t.space[3], marginTop: t.space[5], marginBottom: t.space[2] },
  action: {
    flex: 1,
    height: 46,
    borderRadius: t.radius.lg,
    backgroundColor: t.colors['surface-raised'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
   boxShadow: t.shadows.card },
  actionPrimary: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  actionText: { ...t.type.subhead, color: t.colors.text },
  pressed: { opacity: 0.88 },
  error: { ...t.type.caption, color: t.colors.danger, marginTop: t.space[2] },
  banner: { flexDirection: 'row', gap: t.space[3], backgroundColor: t.colors.tint, borderRadius: t.radius.md, padding: t.space[3], marginVertical: t.space[4] },
  bannerText: { ...t.type.footnote, flex: 1, color: t.colors['on-tint'] },
  body: { ...t.type.callout, color: t.colors['text-muted'] },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4], gap: t.space[1] , boxShadow: t.shadows.card },
  cardTitle: { ...t.type.subhead, color: t.colors.text },
  cardBody: { ...t.type.footnote, color: t.colors['text-muted'] },
  passageLoc: { ...t.type.eyebrow, color: t.colors['accent-text'] },
  cite: { ...t.type.caption, color: t.colors['text-subtle'], fontStyle: 'italic', marginTop: t.space[1] },
  progressCard: {
    flexDirection: 'row',
    gap: t.space[4],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[4],
    marginTop: t.space[4],
   boxShadow: t.shadows.card },
  track: { height: 4, borderRadius: 2, backgroundColor: t.colors['surface-sunken'], overflow: 'hidden', marginTop: t.space[3] },
  fill: { height: '100%', backgroundColor: t.colors.accent },
  settings: { marginTop: t.space[6], paddingTop: t.space[2], borderTopWidth: 1, borderTopColor: t.colors.border },
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginTop: t.space[4], marginBottom: t.space[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  hint: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: t.space[2] },
}));
