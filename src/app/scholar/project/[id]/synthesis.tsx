import React, { useState } from 'react';
import { Share } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { MarkdownText } from '@/components/markdown-text';
import { ReportAnswer } from '@/components/report-answer';
import { WithProject } from '@/components/research/parts';
import { askZuri } from '@/services/ai-api';
import { Button, Text } from '@/theme';
import type { Paper, ResearchProject } from '@/types/research';
import { buildSynthesis, formatCitation, inText } from '@/utils/research';

/** The draft: the student's own evidence by theme, what's missing, and an overview Zuri can write from it. */
export default function DraftScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <WithProject id={id} needsPapers={1}>
      {(project, papers) => <Draft project={project} papers={papers} />}
    </WithProject>
  );
}

function Draft({ project, papers }: { project: ResearchProject; papers: Paper[] }) {
  const [part, setPart] = useState<'evidence' | 'missing' | 'overview' | null>(null);
  const [overview, setOverview] = useState<{ busy: boolean; text: string; error: string }>({ busy: false, text: '', error: '' });
  const home = `/scholar/project/${project.id}`;
  const { sections, gaps } = buildSynthesis(project, papers);
  const cited = papers.filter((p) => project.evidence.some((e) => e.paperId === p.id));

  const asText = () => {
    const lines = [project.title, project.question ? `Question: ${project.question}` : '', ''];
    for (const s of sections) {
      lines.push(s.theme.toUpperCase());
      if (s.supports.length) lines.push(`Evidence for (${s.supports.length}):`, ...s.supports.map(({ e, p }) => `• “${e.quote}” ${p ? inText(p) : ''}`));
      if (s.contradicts.length) lines.push(`Evidence against (${s.contradicts.length}):`, ...s.contradicts.map(({ e, p }) => `• “${e.quote}” ${p ? inText(p) : ''}`));
      if (s.background.length) lines.push('Context:', ...s.background.map(({ e, p }) => `• “${e.quote}” ${p ? inText(p) : ''}`));
      lines.push('');
    }
    if (gaps.length) lines.push(`Gaps: ${gaps.join(', ')}`, '');
    lines.push('References', ...cited.map((p) => formatCitation(p, project.citationStyle)));
    return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
  };

  /** Zuri's AI reads the evidence, theme by theme (max 5 themes), and writes an overview with citations. */
  const writeOverview = async () => {
    setPart('overview');
    setOverview({ busy: true, text: '', error: '' });
    const context = sections.slice(0, 5).map((s) => {
      const lines = [
        ...s.supports.map(({ e, p }) => `FOR: "${e.quote}" ${p ? inText(p) : ''}`),
        ...s.contradicts.map(({ e, p }) => `AGAINST: "${e.quote}" ${p ? inText(p) : ''}`),
        ...s.background.map(({ e, p }) => `CONTEXT: "${e.quote}" ${p ? inText(p) : ''}`),
      ];
      return `Theme: ${s.theme}\n${lines.join('\n')}`;
    });
    const prompt =
      `Write a short literature overview for my project "${project.title}"${project.question ? ` on the question: ${project.question}` : ''}. ` +
      'For each theme, say what the evidence suggests, where sources disagree, and how strong the evidence is, citing author-year exactly as given. ' +
      `End with the gaps${gaps.length ? ` (themes with no evidence yet: ${gaps.join(', ')})` : ''} and what to read next. ` +
      'Use only the evidence provided. Keep it under 350 words. This is a study aid; I will write the final text myself.';
    try {
      setOverview({ busy: false, text: await askZuri(prompt, context, []), error: '' });
    } catch (e) {
      setOverview({ busy: false, text: '', error: e instanceof Error ? e.message : 'Zuri’s AI couldn’t write this right now.' });
    }
  };

  const against = project.evidence.filter((e) => e.stance === 'contradicts').length;
  const back = () => setPart(null);

  if (!project.evidence.length) {
    return (
      <Layer focus leave="back" leaveTo={home} footer={<Button label="Go to your papers" onPress={() => router.push(`${home}/papers` as Href)} block />}>
        <Statement>Save some evidence first</Statement>
        <Text color="text-muted">Open a paper, then Main findings, and tap the sentences that matter.</Text>
      </Layer>
    );
  }
  if (part === 'overview') {
    return (
      <Layer
        leave="back"
        onLeave={back}
        title="Overview"
        footer={
          overview.text ? (
            <Button variant="secondary" label="Share it" onPress={() => Share.share({ message: overview.text }).catch(() => {})} block />
          ) : overview.error ? (
            <Button label="Try again" onPress={writeOverview} block />
          ) : undefined
        }
      >
        {overview.busy && <Text color="text-muted">Zuri is reading your evidence…</Text>}
        {!!overview.error && <Text color="danger">{overview.error}</Text>}
        {!!overview.text && (
          <>
            <MarkdownText text={overview.text} />
            <Text variant="footnote" color="text-muted">
              Use this to plan. Write the final text in your own words.
            </Text>
            <ReportAnswer text={overview.text} surface="other" refId={project.id} />
          </>
        )}
      </Layer>
    );
  }
  if (part === 'evidence') {
    return (
      <Layer leave="back" onLeave={back} title="What the evidence says" footer={<Button variant="secondary" label="Share the draft" onPress={() => Share.share({ message: asText() }).catch(() => {})} block />}>
        {sections.map((s) => (
          <React.Fragment key={s.theme}>
            <Text variant="title-2" accessibilityRole="header">
              {s.theme}
            </Text>
            {[
              { label: 'For', list: s.supports },
              { label: 'Against', list: s.contradicts },
              { label: 'Background', list: s.background },
            ].map(
              (g) =>
                g.list.length > 0 && (
                  <React.Fragment key={g.label}>
                    <Text variant="footnote" color="text-muted">
                      {g.label}
                    </Text>
                    {g.list.map(({ e, p }) => (
                      <Text key={e.id}>
                        “{e.quote}” <Text color="text-muted">{p ? inText(p) : ''}</Text>
                      </Text>
                    ))}
                  </React.Fragment>
                ),
            )}
          </React.Fragment>
        ))}
      </Layer>
    );
  }
  if (part === 'missing') {
    return (
      <Layer leave="back" onLeave={back} title="What’s missing">
        {!against && <Text>Nothing goes against your question yet. Look for a paper that disagrees.</Text>}
        {gaps.length > 0 && (
          <>
            <Text>Themes in your papers with no quote saved yet:</Text>
            <Rows>
              {gaps.map((g) => (
                <Row key={g} icon="alert-circle-outline" title={g} />
              ))}
            </Rows>
          </>
        )}
        {against > 0 && !gaps.length && <Text>Nothing obvious. Every theme has evidence, for and against.</Text>}
      </Layer>
    );
  }
  return (
    <Layer leave="back" leaveTo={home} title="Draft" footer={<Button label={overview.text ? 'Read the overview' : 'Write an overview with Zuri'} onPress={overview.text ? () => setPart('overview') : writeOverview} block />}>
      <Rows>
        <Row icon="book-outline" title="What the evidence says" onPress={() => setPart('evidence')} />
        <Row icon="alert-circle-outline" title="What’s missing" onPress={() => setPart('missing')} />
        <Row icon="list-outline" title="References" onPress={() => router.push(`${home}/citations` as Href)} />
      </Rows>
      {!!overview.text && <TextLink label="Write it again" onPress={writeOverview} />}
    </Layer>
  );
}
