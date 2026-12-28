import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, Row, Rows, TextLink, type IconName } from '@/components/layers';
import { findPapers, WithProject } from '@/components/research/parts';
import { BottomSheet, Button } from '@/theme';

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const MORE: { icon: IconName; title: string; to: string }[] = [
  { icon: 'git-compare-outline', title: 'Compare papers', to: 'compare' },
  { icon: 'albums-outline', title: 'Themes', to: 'map' },
  { icon: 'list-outline', title: 'Citations', to: 'citations' },
  { icon: 'create-outline', title: 'My notes', to: 'notes' },
  { icon: 'settings-outline', title: 'Settings', to: 'settings' },
];

/** A project is three steps, in order: papers, evidence, draft. */
export default function ProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [more, setMore] = useState(false);
  const go = (to: string) => router.push(`/scholar/project/${id}/${to}` as Href);
  return (
    <WithProject id={id}>
      {(project, papers) => (
        <>
          <Layer
            leave="back"
            leaveTo="/research"
            title={project.title}
            footer={
              <>
                {papers.length ? <Button label="Ask your papers" onPress={() => go('chat')} block /> : <Button label="Find papers" onPress={() => findPapers(project)} block />}
                <TextLink center label="More" onPress={() => setMore(true)} />
              </>
            }
          >
            <Rows>
              <Row icon="document-text-outline" title="Papers" hint={count(papers.length, 'paper')} onPress={() => go('papers')} />
              <Row icon="checkmark-circle-outline" title="Evidence" hint={count(project.evidence.length, 'quote')} onPress={() => go('evidence')} />
              <Row icon="book-outline" title="Draft" onPress={() => go('synthesis')} />
            </Rows>
          </Layer>
          <BottomSheet visible={more} onDismiss={() => setMore(false)} title="This project">
            <Rows>
              {MORE.map((m) => (
                <Row
                  key={m.to}
                  icon={m.icon}
                  title={m.title}
                  onPress={() => {
                    setMore(false);
                    go(m.to);
                  }}
                />
              ))}
            </Rows>
          </BottomSheet>
        </>
      )}
    </WithProject>
  );
}
