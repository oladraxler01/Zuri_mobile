import React from 'react';
import { Pressable, Share, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSendFile } from '@/components/bubbles/send-file';
import { Layer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useClassPacks } from '@/hooks/use-class-packs';
import { bubbleMessage, whatsInside, type ClassPack } from '@/services/class-pack-api';
import { Button, makeStyles, Skeleton, Text, useTheme } from '@/theme';

const state = (p: ClassPack) => (p.status === 'paused' ? 'Paused' : p.status === 'declined' ? 'Closed by Zuri' : whatsInside({ courses: p.courses, files: p.files.length }) || 'Nothing in it yet');
const whose = (p: ClassPack) => `${p.is_owner ? 'Yours' : `By ${p.owner}`} · ${state(p)}`;
const make = () => router.push('/class/new' as Href);

/** Every bubble a student made or added, and where links are made: share one, add a file, start a new one. */
export default function BubblesScreen() {
  const all = useClassPacks();
  const send = useSendFile();
  const styles = useStyles();
  const { colors, size } = useTheme();
  const review = all.canApprove && <TextLink label="Reported bubbles" onPress={() => router.push('/class/review' as Href)} />;

  if (all.loading) {
    return (
      <Layer leave="back" leaveTo="/(tabs)" title="Bubbles">
        <Skeleton height={60} />
        <Skeleton height={60} />
      </Layer>
    );
  }
  if (!all.packs.length && (all.failed || !all.isOnline)) {
    return (
      <Layer focus leave="back" leaveTo="/(tabs)" footer={all.isOnline ? <Button label="Try again" onPress={all.load} block /> : undefined}>
        <Statement>{all.isOnline ? 'Your bubbles didn’t load' : 'You’re offline'}</Statement>
        <Text color="text-muted">{all.isOnline ? 'Check your connection and try again.' : 'Bubbles need a connection the first time.'}</Text>
      </Layer>
    );
  }
  const share = (p: ClassPack) => Share.share({ message: bubbleMessage(p) }).catch(() => {});
  const see = (p: ClassPack) => router.push({ pathname: '/class/[id]', params: { id: p.id } } as unknown as Href);
  const one = <TextLink center label="Share one file" onPress={() => send.pick()} />;
  if (!all.packs.length) {
    return (
      <>
        <Layer
          focus
          leave="back"
          leaveTo="/(tabs)"
          footer={
            <>
              <Button label="Make a bubble" onPress={make} block />
              {one}
            </>
          }
        >
          <Statement>One link for your whole class</Statement>
          <Text color="text-muted">Put courses and files in a bubble and send its link. Anything you add later reaches everyone in it.</Text>
          {review}
        </Layer>
        {send.sheet}
      </>
    );
  }
  const mine = all.packs.filter((p) => p.role === 'rep');
  const others = all.packs.filter((p) => p.role !== 'rep');
  return (
    <>
      <Layer
        leave="back"
        leaveTo="/(tabs)"
        title="Bubbles"
        onRefresh={all.load}
        footer={
          <>
            <Button label="New bubble" onPress={make} disabled={!all.isOnline} block />
            {one}
          </>
        }
      >
        <Text color="text-muted">Courses and files you share with one link.</Text>
        {mine.map((p) => (
          <View key={p.id} style={styles.mine}>
            <Pressable onPress={() => see(p)} accessibilityRole="button" accessibilityLabel={`${p.name}, ${whose(p)}`} style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
              <Ionicons name="color-filter-outline" size={size['icon-lg']} color={colors.text} />
              <View style={styles.words}>
                <Text variant="headline">{p.name}</Text>
                <Text variant="footnote" color="text-muted">
                  {whose(p)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={size['icon-sm']} color={colors['text-subtle']} />
            </Pressable>
            {p.status === 'approved' && (
              <View style={styles.actions}>
                {!p.link_off && <Button size="sm" variant="tonal" icon="share-outline" label="Share link" accessibilityLabel={`Share the link to ${p.name}`} onPress={() => share(p)} />}
                <Button size="sm" variant="secondary" icon="document-attach-outline" label="Add a file" accessibilityLabel={`Add a file to ${p.name}`} onPress={() => send.pick(p)} />
              </View>
            )}
          </View>
        ))}
        <Rows>
          {others.map((p) => (
            <Row key={p.id} icon="color-filter-outline" title={p.name} hint={`By ${p.owner} · ${state(p)}`} onPress={() => see(p)} />
          ))}
        </Rows>
        {review}
      </Layer>
      {send.sheet}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  mine: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4], paddingTop: t.space[2], paddingBottom: t.space[4], gap: t.space[2] },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['touch-target'] },
  words: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
