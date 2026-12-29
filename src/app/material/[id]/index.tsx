import React, { useState } from 'react';
import { ActivityIndicator, Linking, Platform } from 'react-native';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { ListenButton } from '@/components/materials/listen-button';
import { categoryLabel, formatSize } from '@/components/materials/material-card';
import { MaterialGone } from '@/components/materials/with-material';
import { ReportAnswer } from '@/components/report-answer';
import { ShareSheet } from '@/components/sharing/share-sheet';
import { Choices } from '@/components/ui/choices';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { FEATURES } from '@/constants/features';
import { useAcademic } from '@/context/academic-context';
import { useMaterials } from '@/context/materials-context';
import { useSchoolWords } from '@/context/school-words-context';
import { summariseMaterial } from '@/services/ai-api';
import { useOpened } from '@/services/home-memory';
import { BottomSheet, Button, Text, TextField, useTheme } from '@/theme';
import { MATERIAL_CATEGORIES, type Material } from '@/types/material';
import { capital } from '@/utils/school-words';
import { formatLectureDate } from '@/utils/time';

/** Older links name a tab: each one is its own layer now. */
const TAB_LAYER: Record<string, string> = { concepts: 'ideas', questions: 'practise', passages: 'quotes' };

/** One file: what's in it, practising it, and asking about it. */
export default function MaterialScreen() {
  const { colors } = useTheme();
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { getMaterial, loaded, updateMaterial, retryMaterial, deleteMaterial } = useMaterials();
  const m = getMaterial(id);
  const [sheet, setSheet] = useSheet<'more' | 'summary' | 'details' | 'share' | 'delete'>();
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const close = () => setSheet(null);
  const leave = () => leaveLayer('/materials');
  useOpened('material', m?.id);

  if (!loaded) return <Layer leave="back" />;
  if (!m) return <MaterialGone />;
  const a = m.analysis;
  if (tab && TAB_LAYER[tab] && a) return <Redirect href={`/material/${m.id}/${TAB_LAYER[tab]}` as Href} />;

  const confirm = (
    <ConfirmSheet
      visible={sheet === 'delete'}
      title="Delete this file?"
      message="The file and its study notes go from this phone."
      confirmLabel="Delete"
      cancelLabel="Keep it"
      destructive
      onCancel={close}
      onConfirm={() => {
        close();
        leave();
        deleteMaterial(m.id);
      }}
    />
  );

  const openFile = async () => {
    setProblem('');
    if (!m.uri) return setProblem('This file was uploaded from another device, so it isn’t on this one. Its notes and practice still work.');
    try {
      if (Platform.OS === 'web') return void (await Linking.openURL(m.uri));
      const file = new File(m.uri);
      if (await file.canPreview({ mimeType: m.mimeType })) await file.preview({ title: m.name, mimeType: m.mimeType });
      else if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(m.uri, { mimeType: m.mimeType, dialogTitle: m.name });
      else setProblem('No app on this phone can open this kind of file.');
    } catch {
      setProblem('This file couldn’t be opened. It may have been removed from the phone.');
    }
  };

  if (m.status === 'failed') {
    return (
      <>
        <Layer
          focus
          leave="close"
          onLeave={leave}
          label={m.courseCode}
          footer={
            <>
              <Button label="Try again" onPress={() => retryMaterial(m.id)} block />
              <Button variant="secondary" label="Choose another file" onPress={() => router.replace({ pathname: '/material/new', params: { courseId: m.courseId ?? '' } } as unknown as Href)} block />
              <TextLink center tone="danger" label="Delete" onPress={() => setSheet('delete')} />
            </>
          }
        >
          <Mark icon="alert" tone="problem" />
          <Statement>Zuri couldn’t read this</Statement>
          <Text color="text-muted">
            {m.error ?? 'Something went wrong.'} The file is still saved.
          </Text>
          <TextLink label="Open the file" onPress={openFile} />
          {!!problem && <Text color="danger">{problem}</Text>}
        </Layer>
        {confirm}
      </>
    );
  }
  if (m.status !== 'ready' || !a) {
    const waiting = m.status === 'waiting';
    return (
      <Layer focus leave="close" onLeave={leave} label={m.courseCode} footer={<Button label="Done" onPress={leave} block />}>
        <Mark icon={waiting ? 'cloud-offline-outline' : 'document-text-outline'} />
        <Statement>{waiting ? 'Saved on your phone' : m.status === 'uploading' ? `Uploading, ${Math.round((m.progress ?? 0) * 100)}%` : 'Reading your file'}</Statement>
        <Text color="text-muted">
          {waiting ? 'It’s saved on your phone. Zuri reads it as soon as it can.' : 'You can leave. It’ll be in Materials when it’s ready.'}
        </Text>
      </Layer>
    );
  }

  const summarise = async () => {
    setBusy(true);
    setProblem('');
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
      setProblem(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const open = (layer: string) => router.push(`/material/${m.id}/${layer}` as Href);
  const shareable = !!m.serverId && m.uploaded !== false;
  const ideas = a.concepts.length;

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/materials"
        label={m.courseCode}
        title={a.title || m.name}
        footer={
          <>
            <Button label="Ask about this file" onPress={() => router.push({ pathname: '/ask', params: { materialId: m.id } } as unknown as Href)} block />
            <TextLink center label="More" onPress={() => setSheet('more')} />
          </>
        }
      >
        <Text variant="footnote" color="text-muted">
          {[categoryLabel(m.category), formatSize(m.sizeBytes), formatLectureDate(m.addedAt)].filter(Boolean).join(' · ')}
        </Text>
        {a.source !== 'server' && (
          <Text color="warning">
            {a.source === 'local' ? 'Worked out on your phone from the file’s own words, so it’s basic.' : 'These are example results. The server that reads files isn’t connected in this build.'}
          </Text>
        )}
        <Rows>
          {ideas > 0 && <Row icon="flash-outline" title="Key ideas" hint={`${ideas} ${ideas === 1 ? 'idea' : 'ideas'}`} onPress={() => open('ideas')} />}
          <Row icon="checkmark-circle-outline" title="Practise" onPress={() => open('practise')} />
          {a.passages.length > 0 && <Row icon="book-outline" title="Useful quotes" onPress={() => open('quotes')} />}
          <Row icon="document-text-outline" title="Open the file" onPress={openFile} />
        </Rows>
        {a.summary ? (
          <TextLink label="What’s it about?" onPress={() => setSheet('summary')} />
        ) : busy ? (
          <ActivityIndicator color={colors.text} accessibilityLabel="Zuri is reading it" />
        ) : (
          !!m.serverId && <TextLink label="Get the short version and key ideas" onPress={summarise} />
        )}
        {!!problem && <Text color="danger">{problem}</Text>}
      </Layer>

      <BottomSheet visible={sheet === 'summary'} onDismiss={close} title="In short" primary={{ label: 'OK', onPress: close }}>
        {a.source === 'server' && (
          <ListenButton materialId={m.id} serverId={m.serverId} savedUri={a.summaryAudioUri} onSaved={(uri) => updateMaterial(m.id, { analysis: { ...a, summaryAudioUri: uri } })} />
        )}
        <Text>{a.summary}</Text>
        <ReportAnswer text={a.summary} surface="summary" refId={m.serverId} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'more'} onDismiss={close} title="This file">
        <Rows>
          <Row
            icon={m.pinned ? 'bookmark' : 'bookmark-outline'}
            title={m.pinned ? 'Unpin' : 'Pin to the top'}
            onPress={() => {
              updateMaterial(m.id, { pinned: !m.pinned });
              close();
            }}
          />
          <Row icon="create-outline" title="Rename or move" onPress={() => setSheet('details')} />
          {shareable && <Row icon="people-outline" title="Share on Zuri" onPress={() => setSheet('share')} />}
          {Platform.OS !== 'web' && !!m.uri && (
            <Row
              icon="share-outline"
              title="Send the file"
              onPress={async () => {
                close();
                if (await Sharing.isAvailableAsync()) Sharing.shareAsync(m.uri, { mimeType: m.mimeType, dialogTitle: m.name }).catch(() => {});
              }}
            />
          )}
          <Row icon="trash-outline" title="Delete" onPress={() => setSheet('delete')} />
        </Rows>
      </BottomSheet>
      {sheet === 'details' && <DetailsSheet m={m} onClose={close} />}
      <ShareSheet visible={sheet === 'share'} onDismiss={close} source={{ type: 'material', material: m }} />
      {confirm}
    </>
  );
}

function DetailsSheet({ m, onClose }: { m: Material; onClose: () => void }) {
  const words = useSchoolWords();
  const { state } = useAcademic();
  const { updateMaterial, renameMaterial } = useMaterials();
  const current = m.analysis?.title ?? m.name;
  const [title, setTitle] = useState(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const done = async () => {
    const next = title.trim();
    if (!next || next === current) return onClose();
    setBusy(true);
    setError('');
    try {
      await renameMaterial(m.id, next);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t rename it. Try again.');
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible onDismiss={onClose} title="Rename or move" primary={{ label: 'Done', onPress: done, loading: busy }}>
      <TextField label="Name" value={title} onChangeText={setTitle} maxLength={255} error={error || undefined} />
      <Choices
        label={capital(words.course)}
        options={state.courses.map((c) => ({ key: c.id, label: c.code }))}
        value={m.courseId ?? ''}
        onChange={(id) => updateMaterial(m.id, { courseId: id, courseCode: state.courses.find((c) => c.id === id)?.code })}
      />
      <Choices label="Type" options={MATERIAL_CATEGORIES} value={m.category} onChange={(category) => updateMaterial(m.id, { category })} />
      {FEATURES.materialSharing && (
        <Choices
          label="Who can see it"
          options={[
            { key: 'private', label: 'Only me' },
            { key: 'course', label: `${capital(words.course)} classmates` },
          ]}
          value={m.visibility}
          onChange={(visibility) => updateMaterial(m.id, { visibility })}
        />
      )}
    </BottomSheet>
  );
}
