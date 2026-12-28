import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Row, Statement } from '@/components/layers';
import { useResearch } from '@/context/research-context';
import { Button, Text } from '@/theme';
import type { Paper, ResearchProject } from '@/types/research';

export const openPaper = (id: string, projectId?: string) =>
  router.push({ pathname: '/scholar/paper/[id]', params: { id, ...(projectId ? { projectId } : {}) } } as unknown as Href);

export const findPapers = (project: ResearchProject) =>
  router.push({ pathname: '/scholar/search', params: { q: project.keywords.join(' ') || project.question || project.title, projectId: project.id } } as unknown as Href);

export function byline(p: Paper) {
  const a = p.authors.length > 3 ? `${p.authors.slice(0, 3).join(', ')} et al.` : p.authors.join(', ');
  return [a || 'Unknown author', p.venue, p.year].filter(Boolean).join(' · ');
}

/** A paper in a list: its title and year. Everything else is on its own page. */
export function PaperRow({ paper, projectId, trailing }: { paper: Paper; projectId?: string; trailing?: React.ReactNode }) {
  return (
    <Row
      icon="document-text-outline"
      title={paper.title}
      hint={paper.year ? String(paper.year) : undefined}
      onPress={() => openPaper(paper.id, projectId)}
      trailing={trailing}
      accessibilityLabel={`${paper.title}. ${byline(paper)}`}
    />
  );
}

/** Gives a project's screens the project, or says it's gone. `needsPapers`: nothing to show until it has some. */
export function WithProject({ id, needsPapers = 0, children }: { id: string; needsPapers?: number; children: (project: ResearchProject, papers: Paper[]) => React.ReactNode }) {
  const research = useResearch();
  const project = research.projects.find((p) => p.id === id);
  if (!project) {
    return (
      <Layer focus leave="back" leaveTo="/research" footer={<Button label="Go to Research" onPress={() => router.replace('/research' as Href)} block />}>
        <Statement>This project was deleted</Statement>
      </Layer>
    );
  }
  const papers = research.projectPapers(project.id);
  if (papers.length < needsPapers) {
    return (
      <Layer focus leave="back" onLeave={() => leaveLayer(`/scholar/project/${id}`)} footer={<Button label="Find papers" onPress={() => findPapers(project)} block />}>
        <Statement>{needsPapers > 1 ? 'Add two papers first' : 'Add a paper first'}</Statement>
        <Text color="text-muted">{needsPapers > 1 ? 'This works by looking across them.' : 'Everything here starts from what you’ve read.'}</Text>
      </Layer>
    );
  }
  return <>{children(project, papers)}</>;
}
