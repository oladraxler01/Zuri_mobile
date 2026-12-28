import React from 'react';
import { Linking } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { byline } from '@/components/research/parts';
import { CiteSheet } from '@/components/research/cite-sheet';
import { useResearch } from '@/context/research-context';
import { usePaper } from '@/hooks/use-paper';
import { BottomSheet, Button, Text } from '@/theme';
import { sentences } from '@/utils/research';

const FIRST = 2;

/** What a paper says in two sentences, and two things to do: read it, or save it. */
export default function PaperScreen() {
  const { id, projectId } = useLocalSearchParams<{ id: string; projectId?: string }>();
  const research = useResearch();
  const { paper, failed, retry } = usePaper(id);
  const [sheet, setSheet] = useSheet<'save' | 'more' | 'about' | 'cite'>();
  const close = () => setSheet(null);
  const leave = () => leaveLayer('/research');

  if (!paper) {
    return (
      <Layer focus leave="back" onLeave={leave} footer={failed ? <Button label="Try again" onPress={retry} block /> : undefined}>
        {failed && <Mark icon="alert-outline" tone="problem" />}
        <Statement>{failed ? 'That didn’t load' : 'Opening the paper…'}</Statement>
      </Layer>
    );
  }

  const says = sentences(paper.abstract);
  const link = paper.oaUrl ?? paper.url;
  const saved = research.isSaved(paper.id);
  const projects = research.projects.filter((p) => !p.archived);
  const inside = projects.some((p) => p.sourceIds.includes(paper.id));
  const go = (to: 'findings' | 'related') => {
    close();
    router.push({ pathname: `/scholar/paper/[id]/${to}`, params: { id, ...(projectId ? { projectId } : {}) } } as unknown as Href);
  };

  return (
    <>
      <Layer
        leave="back"
        onLeave={leave}
        label={paper.year ? String(paper.year) : undefined}
        title={paper.title}
        footer={
          <>
            {link && <Button label={paper.oaUrl ? 'Read it' : 'See it at the publisher'} onPress={() => Linking.openURL(link).catch(() => {})} block />}
            <Button variant="secondary" label={inside || saved ? 'Saved' : 'Save to a project'} onPress={() => setSheet('save')} block />
            <TextLink center label="More" onPress={() => setSheet('more')} />
          </>
        }
      >
        {says.length ? <Text>{says.slice(0, FIRST).join(' ')}</Text> : <Text color="text-muted">No summary is available. Open it to read more.</Text>}
        {says.length > FIRST && <TextLink label="Main findings" onPress={() => go('findings')} />}
        {!paper.oaUrl && !!paper.url && <Text variant="footnote" color="text-muted">The full text may not be free.</Text>}
      </Layer>
      <BottomSheet visible={sheet === 'save'} onDismiss={close} title="Save to" primary={{ label: 'Done', onPress: close }}>
        <Rows>
          {projects.map((p) => {
            const has = p.sourceIds.includes(paper.id);
            return (
              <Row
                key={p.id}
                icon={has ? 'checkmark-circle' : 'ellipse-outline'}
                title={p.title}
                trailing={<></>}
                accessibilityLabel={`${p.title}${has ? ', saved here' : ''}`}
                onPress={() => (has ? research.removeSource(p.id, paper.id) : research.addSource(p.id, paper))}
              />
            );
          })}
          <Row icon={saved ? 'bookmark' : 'bookmark-outline'} title="Just save it" trailing={<></>} accessibilityLabel={saved ? 'Saved without a project' : 'Save without a project'} onPress={() => research.toggleSaved(paper)} />
          <Row
            icon="add"
            title="New project"
            onPress={() => {
              close();
              router.push('/scholar/project/new' as Href);
            }}
          />
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'more'} onDismiss={close} title="This paper">
        <Rows>
          {says.length > 0 && <Row icon="book-outline" title="Main findings" onPress={() => go('findings')} />}
          <Row icon="people-outline" title="Authors and journal" onPress={() => setSheet('about')} />
          <Row icon="list-outline" title="Cite it" onPress={() => setSheet('cite')} />
          <Row icon="search-outline" title="Similar papers" onPress={() => go('related')} />
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'about'} onDismiss={close} title="Authors and journal" primary={{ label: 'OK', onPress: close }}>
        <Text>{byline(paper)}</Text>
        <Text color="text-muted">{`Cited by ${paper.citedBy.toLocaleString()} papers. It cites ${paper.referencesCount}.`}</Text>
        {!!paper.doi && (
          <Text color="text-muted" selectable>
            {`DOI ${paper.doi.replace(/^https?:\/\/doi.org\//, '')}`}
          </Text>
        )}
      </BottomSheet>
      <CiteSheet paper={paper} visible={sheet === 'cite'} onDismiss={close} />
    </>
  );
}
