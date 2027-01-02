import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useClassPacks } from '@/hooks/use-class-packs';
import { whatsInside, type ClassPack } from '@/services/class-pack-api';
import { Button, Skeleton, Text } from '@/theme';

const state = (p: ClassPack) => (p.status === 'paused' ? 'Paused' : p.status === 'declined' ? 'Closed by Zuri' : whatsInside({ courses: p.courses, files: p.files.length }) || 'Nothing in it yet');
const make = () => router.push('/class/new' as Href);

/** Every bubble a student made or added. */
export default function BubblesScreen() {
  const all = useClassPacks();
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
  if (!all.packs.length) {
    return (
      <Layer focus leave="back" leaveTo="/(tabs)" footer={<Button label="Make a bubble" onPress={make} block />}>
        <Statement>One link for your whole class</Statement>
        <Text color="text-muted">Put courses and files in a bubble and send its link. Anything you add later reaches everyone in it.</Text>
        {review}
      </Layer>
    );
  }
  return (
    <Layer leave="back" leaveTo="/(tabs)" title="Bubbles" onRefresh={all.load} footer={<Button label="New bubble" onPress={make} disabled={!all.isOnline} block />}>
      <Text color="text-muted">Courses and files you share with one link.</Text>
      <Rows>
        {all.packs.map((p) => (
          <Row
            key={p.id}
            icon={p.is_owner ? 'people-circle-outline' : 'people-outline'}
            title={p.name}
            hint={`${p.is_owner ? 'Yours' : `By ${p.owner}`} · ${state(p)}`}
            onPress={() => router.push({ pathname: '/class/[id]', params: { id: p.id } } as unknown as Href)}
          />
        ))}
      </Rows>
      {review}
    </Layer>
  );
}
