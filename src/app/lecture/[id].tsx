import React, { useMemo, useEffect, useRef, useState } from 'react';
import { View, Text, Pressable,ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { useLectures } from '@/context/lectures-context';
import { formatDuration, formatLectureDate } from '@/utils/time';
import { lectureRef, lectureTitle } from '@/components/lecture/lecture-card';
import { ProcessingView, FailedView, CompleteView, WaitingView } from '@/components/lecture/processing-view';
import { OverviewTab } from '@/components/lecture/overview-tab';
import { TranscriptTab } from '@/components/lecture/transcript-tab';
import { NotesTab } from '@/components/lecture/notes-tab';
import { QuizTab } from '@/components/lecture/quiz-tab';
import { AudioPlayerBar } from '@/components/lecture/audio-player-bar';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { useProgress } from '@/context/progress-context';
import { useSession } from '@/context/session-context';
import { ClassTab } from '@/components/lecture/class-tab';
import { conceptForQuestion } from '@/utils/mastery';
import { useAcademic } from '@/context/academic-context';
import { CoursePickerSheet } from '@/components/lecture/course-picker-sheet';
import { ShareSheet, shareOptions } from '@/components/sharing/share-sheet';
import { RecordingSyncRow } from '@/components/recording-sync';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'transcript', label: 'Transcript' },
  { key: 'notes', label: 'Notes' },
  { key: 'questions', label: 'Questions' },
] as const;
type TabKey = (typeof TABS)[number]['key'] | 'class';

export default function LectureScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; tab?: string; t?: string }>();
  const [fontsLoaded] = useZuriFonts();
  const { getLecture, loaded, updateLecture, retryProcessing, deleteLecture } = useLectures();
  const lecture = getLecture(params.id);

  const { role } = useSession();
  const isLecturer = role === 'lecturer';
  const tabs: { key: TabKey; label: string }[] = isLecturer ? [...TABS, { key: 'class', label: 'Class' }] : [...TABS];
  const initialTab = tabs.some((t) => t.key === params.tab) ? (params.tab as TabKey) : 'overview';
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickCourse, setPickCourse] = useState(false);
  const [sharing, setSharing] = useState(false);
  const { state: academic } = useAcademic();
  const progress = useProgress();

  // Live-transcribed lectures can be several audio files (one per listening session).
  // They play one after another; part starts map lecture time to the right file.
  const parts = useMemo(
    () => [lecture?.audioUri, ...(lecture?.extraAudioUris ?? [])].filter((u): u is string => !!u),
    [lecture?.audioUri, lecture?.extraAudioUris]
  );
  const partStarts = lecture?.audioPartStarts?.length === parts.length ? lecture.audioPartStarts : null;
  const [partIdx, setPartIdx] = useState(0);
  const pendingSeek = useRef<{ t: number; play: boolean } | null>(null);
  const player = useAudioPlayer(parts[0] ? { uri: parts[0] } : null);
  const status = useAudioPlayerStatus(player);
  const canSeek = parts.length > 0 && status.isLoaded;

  const loadPart = (idx: number, seekTo = 0, play = false) => {
    if (idx === partIdx) {
      player.seekTo(seekTo);
      if (play) player.play();
      return;
    }
    pendingSeek.current = { t: seekTo, play };
    setPartIdx(idx);
    try {
      player.replace({ uri: parts[idx] });
    } catch (e) {
      console.warn('[lecture] could not load audio part', e);
    }
  };

  // After switching file: seek and play once it's loaded.
  useEffect(() => {
    if (!status.isLoaded || !pendingSeek.current) return;
    const { t, play } = pendingSeek.current;
    pendingSeek.current = null;
    if (t > 0) player.seekTo(t);
    if (play) player.play();
  }, [status.isLoaded, partIdx]);

  // One part finished: carry on with the next.
  useEffect(() => {
    if (status.didJustFinish && partIdx < parts.length - 1) loadPart(partIdx + 1, 0, true);
  }, [status.didJustFinish]);

  /** Lecture-clock seconds → which file and where in it. */
  const locate = (seconds: number) => {
    if (!partStarts) return { idx: partIdx, at: seconds };
    let idx = 0;
    for (let i = 0; i < partStarts.length; i++) if (partStarts[i] <= seconds) idx = i;
    return { idx, at: Math.max(0, seconds - partStarts[idx]) };
  };

  // Opened from a cited source: jump to that moment once the audio is ready.
  const jumped = useRef(false);
  useEffect(() => {
    if (!canSeek || jumped.current || !params.t) return;
    jumped.current = true;
    const { idx, at } = locate(Number(params.t) || 0);
    loadPart(idx, at);
  }, [canSeek, params.t]);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)' as Href);
  };

  const seek = (seconds: number) => {
    if (!canSeek) return;
    const { idx, at } = locate(seconds);
    loadPart(idx, at, true);
    setTab('transcript');
  };

  if (!fontsLoaded || !loaded) {
    return <View style={styles.container} />;
  }

  if (!lecture) {
    return (
      <SafeAreaView style={[styles.container, styles.center]}>
        <Ionicons name="trash-outline" size={30} color={colors['text-subtle']} />
        <Text style={styles.missingText}>This {words.lecture} is no longer on your phone.</Text>
        <Pressable onPress={goBack} style={styles.missingBtn}>
          <Text style={styles.missingBtnText}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const ready = lecture.status === 'ready' && lecture.analysis;
  // Quick recordings start without a course (or its course was removed since).
  const sorted = !!lecture.courseId && (isLecturer || academic.courses.some((c) => c.id === lecture.courseId));
  const showComplete = ready && !lecture.seenAt;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>

      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable onPress={goBack} hitSlop={10} accessibilityRole="button" accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Pressable
          onPress={() => !isLecturer && setPickCourse(true)}
          disabled={isLecturer}
          hitSlop={10}
          style={styles.topCourseBtn}
          accessibilityRole="button"
          accessibilityLabel={`${capital(words.course)}: ${sorted ? lecture.courseCode : 'not chosen'}. Change ${words.course}`}
        >
          <Text style={styles.topCourse}>{sorted ? lecture.courseCode : 'UNSORTED'}</Text>
          {!isLecturer && <Ionicons name="chevron-down" size={16} color={colors['text-muted']} />}
        </Pressable>
        <View style={styles.topActions}>
          {shareOptions({ type: 'lecture', lecture }).length > 0 && (
            <Pressable onPress={() => setSharing(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Share recording, notes, flashcards or quiz">
              <Ionicons name="share-outline" size={20} color={colors['text-muted']} />
            </Pressable>
          )}
          <Pressable
            onPress={() => setConfirmDelete(true)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${words.lecture}`}
          >
            <Ionicons name="trash-outline" size={20} color={colors['text-muted']} />
          </Pressable>
        </View>
      </View>

      {!sorted && !isLecturer && (
        <View style={styles.sortCard}>
          <Ionicons name="folder-open-outline" size={18} color={colors['text-muted']} />
          <Text style={styles.sortText}>Not in a {words.course} yet. Put it in one so it shows with the rest of that {words.course}.</Text>
          <Pressable onPress={() => setPickCourse(true)} hitSlop={8} accessibilityRole="button" style={styles.sortBtn}>
            <Text style={styles.sortBtnText}>Choose {words.course}</Text>
          </Pressable>
        </View>
      )}

      <RecordingSyncRow lecture={lecture} />

      {lecture.status === 'waiting' ? (
        <WaitingView lecture={lecture} />
      ) : lecture.classSessionId && lecture.status === 'processing' ? (
        <View style={styles.onlineWait}>
          <ActivityIndicator size="large" color={colors.text} />
          <Text style={styles.onlineWaitTitle}>Making your class notes…</Text>
          <Text style={styles.onlineWaitText}>
            Zuri is turning this online class into a summary, key points, to-dos and practice questions. It usually takes a
            few minutes. You can leave this screen; it&apos;ll be ready in your {words.lectures}.
          </Text>
        </View>
      ) : lecture.status === 'uploading' || lecture.status === 'processing' ? (
        <ProcessingView lecture={lecture} />
      ) : lecture.status === 'failed' || !lecture.analysis ? (
        <FailedView
          lecture={lecture}
          onRetry={() => retryProcessing(lecture.id)}
          onDelete={() => setConfirmDelete(true)}
        />
      ) : showComplete ? (
        <CompleteView lecture={lecture} onOpen={() => updateLecture(lecture.id, { seenAt: new Date().toISOString() })} />
      ) : (
        <>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={2}>
              {lectureTitle(lecture, words)}
            </Text>
            <Text style={styles.meta}>
              {formatLectureDate(lecture.createdAt)} · {formatDuration(lecture.durationSeconds)} · {lecture.courseTitle}
            </Text>
          </View>

          {!!lecture.analysis?.notesPending && (
            <View style={styles.pendingCard}>
              <Ionicons name="time-outline" size={18} color={colors['accent-text']} />
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.pendingText}>{reword(lecture.analysis.notesPending, words)}</Text>
                <Pressable onPress={() => retryProcessing(lecture.id)} accessibilityRole="button" hitSlop={8}>
                  <Text style={styles.pendingAction}>Make notes again</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Tabs */}
          <View style={styles.tabs} accessibilityRole="tablist">
            {tabs.map((t) => (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tab, tab === t.key && styles.tabOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t.key }}
              >
                <Text style={[styles.tabText, tab === t.key && styles.tabTextOn]}>{t.label}</Text>
              </Pressable>
            ))}
          </View>

          <View style={{ flex: 1 }}>
            {tab === 'overview' && (
              <OverviewTab
                lecture={lecture}
                canSeek={canSeek}
                onSeek={seek}
                onOpenQuiz={() => setTab('questions')}
                onCard={(card, knew) =>
                  progress.log({
                    type: 'flashcard',
                    courseId: lecture.courseId,
                    courseCode: lecture.courseCode,
                    concept: conceptForQuestion(
                      { id: '', question: card.question, options: [card.answer], correctIndex: 0, explanation: '' },
                      lecture.analysis!.concepts
                    ),
                    correct: knew,
                    sourceId: lecture.id,
                    sourceKind: 'lecture',
                  })
                }
              />
            )}
            {tab === 'transcript' && (
              <TranscriptTab
                transcript={lecture.analysis.transcript}
                currentTime={status.currentTime}
                playing={status.playing}
                canSeek={canSeek}
                onSeek={seek}
              />
            )}
            {tab === 'notes' && <NotesTab notes={lecture.analysis.notes} refId={lectureRef(lecture)} />}
            {tab === 'class' && isLecturer && (
              <ClassTab lecture={lecture} courseId={lecture.courseId} />
            )}
            {tab === 'questions' && (
              <QuizTab
                questions={lecture.analysis.questions}
                refId={lectureRef(lecture)}
                onAnswer={(q, correct) =>
                  progress.log({
                    type: 'quiz-answer',
                    courseId: lecture.courseId,
                    courseCode: lecture.courseCode,
                    concept: conceptForQuestion(q, lecture.analysis!.concepts),
                    correct,
                    sourceId: lecture.id,
                    sourceKind: 'lecture',
                  })
                }
                best={lecture.quizBest}
                onFinish={(score, total) => {
                  if (!lecture.quizBest || score > lecture.quizBest.score) {
                    updateLecture(lecture.id, { quizBest: { score, total } });
                  }
                }}
              />
            )}
          </View>

          {canSeek && (
            <AudioPlayerBar
              player={player}
              status={status}
              fallbackDuration={parts.length > 1 ? 0 : lecture.durationSeconds}
              part={parts.length > 1 ? { index: partIdx, count: parts.length, go: (i) => loadPart(i, 0, true) } : undefined}
            />
          )}
        </>
      )}

      <ShareSheet visible={sharing} onDismiss={() => setSharing(false)} source={{ type: 'lecture', lecture }} />
      <CoursePickerSheet
        visible={pickCourse}
        courses={academic.courses}
        currentId={sorted ? lecture.courseId : undefined}
        onPick={(c) => {
          updateLecture(lecture.id, { courseId: c.id, courseCode: c.code, courseTitle: c.title });
          setPickCourse(false);
        }}
        onAddCourse={() => {
          setPickCourse(false);
          router.push('/(tabs)/explore' as Href);
        }}
        onClose={() => setPickCourse(false)}
      />
      <ConfirmSheet
        visible={confirmDelete}
        title={`Delete this ${words.lecture}?`}
        message="The recording, transcript and notes will be removed from this phone and from Zuri. People you shared the recording with lose access to it. This can't be undone."
        confirmLabel={`Delete ${words.lecture}`}
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          player.pause();
          const id = lecture.id;
          goBack();
          deleteLecture(id);
        }}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  onlineWait: { padding: t.space[8], alignItems: 'center', gap: t.space[3] },
  onlineWaitTitle: { ...t.type['title-2'], color: t.colors.text, textAlign: 'center' },
  onlineWaitText: { ...t.type.footnote, color: t.colors['text-subtle'], textAlign: 'center' },
  pendingCard: { flexDirection: 'row', gap: t.space[3], marginHorizontal: t.space[5], marginBottom: t.space[3], padding: t.space[4], borderRadius: t.radius.md, backgroundColor: t.colors.tint },
  pendingText: { ...t.type.footnote, color: t.colors.text },
  pendingAction: { ...t.type.subhead, color: t.colors.text, textDecorationLine: 'underline' },
  container: {
    flex: 1,
    backgroundColor: t.colors.surface,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
    padding: t.space[6],
  },
  missingText: { ...t.type.callout,
    color: t.colors['text-muted'],
    textAlign: 'center',
  },
  missingBtn: {
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.md,
    paddingHorizontal: t.space[5],
    paddingVertical: t.space[3],
  },
  missingBtnText: {
    fontFamily: 'Inter_600SemiBold',
    color: t.colors.text,
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: t.space[5] },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
  },
  topCourseBtn: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], minHeight: 44 },
  sortCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    marginHorizontal: t.space[5],
    marginBottom: t.space[2],
    padding: t.space[3],
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-sunken'],
  },
  sortText: { ...t.type.footnote, flex: 1, color: t.colors.text },
  sortBtn: { minHeight: 36, justifyContent: 'center' },
  sortBtnText: { ...t.type.caption, color: t.colors.text, textDecorationLine: 'underline' },
  topCourse: { ...t.type.subhead,
    color: t.colors.text,
  },
  header: {
    paddingHorizontal: t.space[5],
    paddingTop: t.space[5],
    paddingBottom: t.space[3],
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  title: { ...t.type['title-1'],
    color: t.colors.text,
  },
  meta: { ...t.type.footnote,
    color: t.colors['text-subtle'],
    marginTop: t.space[2],
  },
  tabs: {
    flexDirection: 'row',
    gap: t.space[2],
    paddingHorizontal: t.space[5],
    paddingBottom: t.space[3],
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
  },
  tab: {
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    borderRadius: t.radius.full,
  },
  tabOn: {
    backgroundColor: t.colors.primary,
  },
  tabText: { ...t.type.caption,
    color: t.colors['text-muted'],
  },
  tabTextOn: {
    color: t.colors['on-primary'],
  },
}));
