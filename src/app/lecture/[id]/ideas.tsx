import React from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { leaveLayer } from '@/components/layers';
import { lectureRef } from '@/components/lecture/lecture-card';
import { withLecture } from '@/components/lecture/use-lecture';
import { IdeaRunner, type Idea } from '@/components/study/idea-runner';
import { useLectureAudio } from '@/hooks/use-lecture-audio';
import { formatClock } from '@/utils/time';
import { searchTranscript } from '@/utils/transcript-search';

/** A lecture's key ideas, each on its own screen. */
export default withLecture(function LectureIdeasScreen({ lecture }) {
  const { at } = useLocalSearchParams<{ at?: string }>();
  const audio = useLectureAudio(lecture);
  const a = lecture.analysis;
  const home = `/lecture/${lecture.id}`;

  const ideas: Idea[] = a.concepts.map((c) => {
    const said = searchTranscript(a.transcript, c.title, 2);
    const gap = a.knowledgeGap?.concept.toLowerCase() === c.title.toLowerCase() ? a.knowledgeGap : undefined;
    const first = said[0];
    return {
      title: c.title,
      summary: c.summary,
      more: [gap?.explanation ?? gap?.reason, ...said.map((s) => `${formatClock(s.start)}  “${s.text}”`)].filter((x): x is string => !!x),
      hear:
        first && audio.canPlay
          ? {
              label: audio.status.playing ? 'Pause' : `Hear it in class · ${formatClock(first.start)}`,
              playing: audio.status.playing,
              onPress: () => (audio.status.playing ? audio.player.pause() : audio.seek(first.start)),
            }
          : undefined,
    };
  });
  // Something to go over that isn't one of the ideas still gets its own screen.
  if (a.knowledgeGap && !a.concepts.some((c) => c.title.toLowerCase() === a.knowledgeGap!.concept.toLowerCase())) {
    ideas.push({ title: a.knowledgeGap.concept, summary: a.knowledgeGap.reason, more: a.knowledgeGap.explanation ? [a.knowledgeGap.explanation] : undefined });
  }

  const leave = () => leaveLayer(home);
  return (
    <IdeaRunner
      ideas={ideas}
      start={Number(at) || 0}
      surface="notes"
      refId={lectureRef(lecture)}
      onLeave={leave}
      onAsk={(idea) =>
        router.push({ pathname: '/ask', params: { lectureId: lecture.id, courseId: lecture.courseId ?? '', q: `Explain ${idea.title} simply, with an example.` } } as unknown as Href)
      }
      finish={a.questions.length ? { label: 'Practise this', onPress: () => router.replace(`${home}/quiz` as Href) } : { label: 'Done', onPress: leave }}
    />
  );
});
