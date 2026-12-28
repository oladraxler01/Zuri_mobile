import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useResearch } from '@/context/research-context';
import { Button, Text, TextField } from '@/theme';

const SHOWN = 3;

/** One search box and your latest projects. */
export default function ResearchScreen() {
  const { projects, saved } = useResearch();
  const [query, setQuery] = useState('');
  const active = projects.filter((p) => !p.archived);
  const any = projects.length > 0 || saved.length > 0;
  const start = () => router.push('/scholar/project/new' as Href);
  const search = () => query.trim() && router.push({ pathname: '/scholar/search', params: { q: query.trim() } } as unknown as Href);

  return (
    <Layer
      leave="close"
      leaveTo="/(tabs)/you"
      title="Research"
      actions={active.length ? [{ icon: 'add', label: 'New project', onPress: start }] : undefined}
      footer={query.trim() ? <Button label="Search papers" onPress={search} block /> : undefined}
    >
      <TextField label="Search papers" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" placeholder="A topic, a title or an author" />
      {active.length ? (
        <Rows>
          {active.slice(0, SHOWN).map((p) => (
            <Row key={p.id} icon="book-outline" title={p.title} onPress={() => router.push(`/scholar/project/${p.id}` as Href)} />
          ))}
        </Rows>
      ) : (
        <>
          <Text color="text-muted">Find a paper first. Zuri will help you turn it into a project.</Text>
          <TextLink label="Start a project" onPress={start} />
        </>
      )}
      {any && <TextLink label="All papers and projects" onPress={() => router.push('/scholar/library' as Href)} />}
    </Layer>
  );
}
