import React, { useState } from 'react';
import { Share } from 'react-native';
import { router, type Href } from 'expo-router';
import { Choices } from '@/components/ui/choices';
import { useAcademic } from '@/context/academic-context';
import { useMaterials } from '@/context/materials-context';
import { useNetwork } from '@/context/network-context';
import { askFirst } from '@/services/ask-first';
import { bubbleMessage, isPastPaper, newBubble, PAST_PAPERS, type ClassPack } from '@/services/class-pack-api';
import { BottomSheet, Text, TextField } from '@/theme';
import { chooseFile, guessCategory, type ChosenFile } from '@/utils/pick-material';

type Course = ClassPack['courses'][number];
type At = { file: ChosenFile; pack?: ClassPack; course?: Course };

const readable = (name: string) => name.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_]+/g, ' ').trim();

/**
 * Send a file to a bubble: tap, choose it, "Send". The phone's picker opens first and everything else is
 * filled in. Without a bubble, it makes one named after the file and gives its link.
 * Uploading and adding happen by themselves afterwards (bubble-send-sync), whatever the connection does.
 */
export function useSendFile() {
  const [at, setAt] = useState<At | null>(null);
  const pick = async (pack?: ClassPack, course?: Course) => {
    try {
      const file = await chooseFile();
      if (file) setAt({ file, pack, course });
    } catch {
      askFirst('Your files didn’t open', 'Try again.');
    }
  };
  return { pick, sheet: at && <SendSheet key={at.file.uri} {...at} onClose={() => setAt(null)} /> };
}

function SendSheet({ file, pack, course, onClose }: At & { onClose: () => void }) {
  const { state } = useAcademic();
  const { isOnline } = useNetwork();
  const { addMaterial } = useMaterials();
  const [title, setTitle] = useState(readable(file.name).slice(0, 80));
  const [courseId, setCourseId] = useState(course?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [made, setMade] = useState<ClassPack | null>(null);
  const past = isPastPaper(title) || isPastPaper(file.name);

  const upload = (to: ClassPack) => {
    const into = to.courses.find((c) => c.id === courseId);
    const mine = into && state.courses.find((c) => c.serverId && c.serverId === into.my_course_id);
    addMaterial({
      uri: file.uri,
      name: file.name,
      mimeType: file.mimeType,
      sizeBytes: file.size,
      courseId: mine?.id,
      courseCode: mine?.code,
      courseTitle: mine?.title,
      category: guessCategory(file.name),
      visibility: 'private',
      sendTo: [{ pack: to.id, course: into?.id, title: title.trim() }],
    });
  };
  const makeLink = async () => {
    setBusy(true);
    setError('');
    try {
      const fresh = await newBubble({ name: title.trim() });
      upload(fresh);
      setMade(fresh);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (made) {
    const see = () => {
      onClose();
      router.push({ pathname: '/class/[id]', params: { id: made.id } } as unknown as Href);
    };
    return (
      <BottomSheet
        visible
        onDismiss={onClose}
        title="Your link is ready"
        primary={{ label: 'Share link', onPress: () => Share.share({ message: bubbleMessage({ ...made, files: [{} as never] }) }).then(see, () => {}) }}
        secondary={{ label: 'See it', variant: 'secondary', onPress: see }}
      >
        <Text color="text-muted">{`${made.name} is on its way up. You can send the link now.`}</Text>
      </BottomSheet>
    );
  }
  return (
    <BottomSheet
      visible
      onDismiss={onClose}
      title={pack ? `Send to ${pack.name}` : 'Share one file'}
      primary={{
        label: pack ? (isOnline ? 'Send' : 'Send when online') : 'Make link',
        disabled: !title.trim() || past || (!pack && !isOnline),
        loading: busy,
        onPress: () => {
          if (!pack) return makeLink();
          upload(pack);
          onClose();
        },
      }}
    >
      <TextField label="Title" value={title} onChangeText={setTitle} maxLength={80} />
      {!!pack?.courses.length && !course && (
        <Choices label="Course (optional)" options={[...pack.courses.map((c) => ({ key: c.id, label: c.code ?? c.title })), { key: '', label: 'None' }]} value={courseId} onChange={setCourseId} />
      )}
      {past && <Text color="danger">{PAST_PAPERS}</Text>}
      {!pack && !isOnline && <Text color="text-muted">You’re offline. Making a link needs a connection.</Text>}
      {!!error && <Text color="danger">{error}</Text>}
    </BottomSheet>
  );
}
