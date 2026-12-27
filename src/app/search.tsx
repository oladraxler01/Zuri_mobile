import React, { useEffect, useMemo, useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { globalSearch, type ResultKind } from '@/utils/global-search';
import { loadJSON, saveJSON } from '@/utils/storage';
import { Text, TextField } from '@/theme';

const RECENT_KEY = 'lexi.recent-searches.v1';
/** Results shown before "Show more". */
const FIRST = 8;
const KIND: Record<ResultKind, string> = { course: 'Course', deadline: 'Deadline', topic: 'Topic', lecture: 'Lecture', material: 'Material', quote: 'Said in class or written' };

/** Global search across courses, deadlines, topics, lectures, materials and their contents. */
export default function GlobalSearchScreen() {
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { assessments } = usePlanner();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [limit, setLimit] = useState(FIRST);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    loadJSON<string[]>(RECENT_KEY).then((r) => r && setRecent(r));
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 200);
    return () => clearTimeout(t);
  }, [query]);

  const results = useMemo(
    () => globalSearch(debounced, { courses: state.courses, lectures, materials, assessments }),
    [debounced, state.courses, lectures, materials, assessments]
  );
  const remember = (q: string) => {
    const t = q.trim();
    if (t.length < 2) return;
    const next = [t, ...recent.filter((r) => r.toLowerCase() !== t.toLowerCase())].slice(0, 8);
    setRecent(next);
    saveJSON(RECENT_KEY, next);
  };

  const open = (href: string) => {
    remember(query);
    router.push(href as Href);
  };

  const typed = debounced.trim();

  return (
    <Layer leave="close">
      <TextField
        label="Search your notes and lectures"
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          setLimit(FIRST);
        }}
        onSubmitEditing={() => remember(query)}
        placeholder="A topic, a course, words you heard"
        autoFocus
        returnKeyType="search"
      />
      {typed.length < 2 ? (
        recent.length > 0 && (
          <>
            <Rows>
              {recent.slice(0, 5).map((r) => (
                <Row key={r} icon="time-outline" title={r} onPress={() => setQuery(r)} />
              ))}
            </Rows>
            <TextLink
              tone="text-muted"
              label="Clear these"
              onPress={() => {
                setRecent([]);
                saveJSON(RECENT_KEY, []);
              }}
            />
          </>
        )
      ) : results.length === 0 ? (
        <>
          <Text>{`Nothing matches “${typed}”.`}</Text>
          <TextLink label="Ask Zuri instead" onPress={() => router.push({ pathname: '/ask', params: { q: typed } } as unknown as Href)} />
        </>
      ) : (
        <>
          <Rows>
            {results.slice(0, limit).map((r) => (
              <Row key={r.id} icon={r.icon} title={r.kind === 'quote' ? `“${r.title}”` : r.title} hint={`${KIND[r.kind]} · ${r.subtitle}`} onPress={() => open(r.href)} />
            ))}
          </Rows>
          {results.length > limit && <TextLink label={`Show ${results.length - limit} more`} onPress={() => setLimit(results.length)} />}
        </>
      )}
    </Layer>
  );
}
