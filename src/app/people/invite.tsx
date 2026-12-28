import React, { useCallback, useEffect, useState } from 'react';
import { Share } from 'react-native';
import { Layer, Statement } from '@/components/layers';
import { inviteMessage, myInvites, newInvite } from '@/services/people-api';
import { Button, Text } from '@/theme';

/** The invite code, large enough to read out loud. */
export default function InviteCodeScreen() {
  const [code, setCode] = useState('');
  const [failed, setFailed] = useState(false);
  const load = useCallback(
    () =>
      myInvites()
        .then(async (list) => setCode((list[0] ?? (await newInvite())).code))
        .catch(() => setFailed(true)),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);
  const retry = () => {
    setFailed(false);
    load();
  };
  return (
    <Layer
      tone="forest"
      focus
      leave="close"
      leaveTo="/people"
      footer={failed ? <Button label="Try again" onPress={retry} block /> : <Button label="Share it" disabled={!code} onPress={() => Share.share({ message: inviteMessage(code) }).catch(() => {})} block />}
    >
      <Statement>{failed ? 'That didn’t load' : code ? code.replace(/(.{4})(?=.)/g, '$1 ') : 'Making your code…'}</Statement>
      {!failed && <Text color="text-muted">Anyone who enters this can add you.</Text>}
    </Layer>
  );
}
