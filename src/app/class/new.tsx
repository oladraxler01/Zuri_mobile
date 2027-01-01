import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { UniversityPicker } from '@/components/account/university-picker';
import { Layer, leaveLayer, Row, TextLink } from '@/components/layers';
import { Choices } from '@/components/ui/choices';
import { useAcademic } from '@/context/academic-context';
import { useNetwork } from '@/context/network-context';
import { newBubble } from '@/services/class-pack-api';
import { Button, Text, TextField } from '@/theme';

const LEVELS = ['', '100', '200', '300', '400', '500', '600'];

/** A name is all it takes. Who it's for comes from the profile, and can be changed or left empty. */
export default function NewBubbleScreen() {
  const { state } = useAcademic();
  const { isOnline } = useNetwork();
  const [name, setName] = useState('');
  const [school, setSchool] = useState(state.university ?? '');
  const [department, setDepartment] = useState(state.department ?? '');
  const [level, setLevel] = useState(String(parseInt(state.level ?? '', 10) || ''));
  const [at, setAt] = useState<'name' | 'who' | 'school'>('name');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const make = async () => {
    setBusy(true);
    setError('');
    try {
      const made = await newBubble({
        name: name.trim(),
        ...(school && { institution_name: school }),
        ...(department.trim() && { department: department.trim() }),
        ...(level && { level: Number(level) }),
      });
      router.replace({ pathname: '/class/[id]', params: { id: made.id } } as unknown as Href);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Try again.');
      setBusy(false);
    }
  };

  if (at === 'school') {
    const pick = (to: string) => {
      setSchool(to);
      setAt('who');
    };
    return (
      <Layer leave="back" onLeave={() => setAt('who')} title="Which university?">
        <UniversityPicker onPick={(u) => pick(u.name)} />
        {!!school && <TextLink label="Leave it empty" onPress={() => pick('')} />}
      </Layer>
    );
  }
  if (at === 'who') {
    return (
      <Layer leave="back" onLeave={() => setAt('name')} title="Who is it for?" footer={<Button label="Done" onPress={() => setAt('name')} block />}>
        <Text color="text-muted">It helps people know it’s theirs. Leave any of it empty.</Text>
        <Row icon="school-outline" title={school || 'Any university'} hint="Change" onPress={() => setAt('school')} />
        <TextField label="Department" value={department} onChangeText={setDepartment} placeholder="Any department" autoCapitalize="words" maxLength={120} />
        <Choices label="Level" options={LEVELS.map((l) => ({ key: l, label: l || 'Any' }))} value={level} onChange={setLevel} />
      </Layer>
    );
  }
  const who = [school, department.trim(), level && `${level} level`].filter(Boolean).join(', ');
  return (
    <Layer leave="back" onLeave={() => leaveLayer('/class')} title="New bubble" footer={<Button label="Make bubble" onPress={make} loading={busy} disabled={!name.trim() || !isOnline} block />}>
      <TextField label="Name" value={name} onChangeText={setName} placeholder="CSC 200 level" maxLength={80} autoFocus />
      <Row icon="people-outline" title="Who it’s for" hint={who || 'Anyone'} onPress={() => setAt('who')} />
      {!isOnline && <Text color="text-muted">You’re offline. Making a bubble needs a connection.</Text>}
      {!!error && <Text color="danger">{error}</Text>}
    </Layer>
  );
}
