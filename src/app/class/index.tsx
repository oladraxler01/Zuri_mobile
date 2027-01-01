import React from 'react';
import { Share, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSendFile } from '@/components/bubbles/send-file';
import { Layer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useClassPacks } from '@/hooks/use-class-packs';
import { bubbleMessage, whatsInside, type ClassPack } from '@/services/class-pack-api';
import { Button, makeStyles, Skeleton, Text } from '@/theme';

const state = (p: ClassPack) => (p.status === 'paused' ? 'Paused' : p.status === 'declined' ? 'Closed by Zuri' : whatsInside({ courses: p.courses, files: p.files.length }) || 'Nothing in it yet');
const make = () => router.push('/class/new' as Href);

/** Every bubble a student made or added, and where links are made: share one, add a file, start a new one. */
export default function BubblesScreen() {
  const all = useClassPacks();
  const send = useSendFile();
  const styles = useStyles();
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
            <Row icon="color-filter-outline" title={p.name} hint={`${p.is_owner ? 'Yours' : `By ${p.owner}`} · ${state(p)}`} onPress={() => see(p)} />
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
  mine: { paddingBottom: t.space[3], borderBottomWidth: 1, borderBottomColor: t.colors.border },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
