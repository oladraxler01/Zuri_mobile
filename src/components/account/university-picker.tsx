import React, { useState } from 'react';
import { Row, Rows } from '@/components/layers';
import { NIGERIAN_UNIVERSITIES } from '@/constants/nigerian-universities';
import { Text, TextField } from '@/theme';

/** Before searching, and at most this many after: a long list is what the box is for. */
const SHOWN = 6;
const FOUND = 20;
/** The shortest and longest name that can be typed in: "MIT", and what the server keeps. */
const MIN_NAME = 3;
const MAX_NAME = 120;

/** One tap chooses a university. Any in the world can be typed in. */
export function UniversityPicker({ onPick }: { onPick: (university: { id: string; name: string }) => void }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = q ? NIGERIAN_UNIVERSITIES.filter((u) => `${u.name} ${u.location} ${u.state}`.toLowerCase().includes(q)).slice(0, FOUND) : NIGERIAN_UNIVERSITIES.slice(0, SHOWN);
  const typed = query.trim().replace(/\s+/g, ' ');
  const known = list.some((u) => u.name.toLowerCase() === typed.toLowerCase());

  return (
    <>
      <TextField label="Search your university" value={query} onChangeText={setQuery} placeholder="Type its name" autoCorrect={false} autoCapitalize="words" maxLength={MAX_NAME} />
      <Rows>
        {list.map((u) => (
          <Row key={u.id} icon="school-outline" title={u.name} hint={u.location} onPress={() => onPick(u)} />
        ))}
        {typed.length >= MIN_NAME && !known && <Row icon="add" title={`Use “${typed}”`} hint="Not in the list? Type its full name" onPress={() => onPick({ id: 'other', name: typed })} />}
      </Rows>
      {!q && <Text color="text-muted">Zuri works at any university, in any country. If yours isn’t here, type its name.</Text>}
    </>
  );
}
