import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FEATURES } from '@/constants/features';
import { useAcademic } from '@/context/academic-context';
import { useMaterials } from '@/context/materials-context';
import { Chip } from '@/components/ui/chip';
import { StateView } from '@/components/states/state-view';
import { fileIcon, formatSize } from '@/components/materials/material-card';
import { MATERIAL_CATEGORIES, type MaterialCategory, type MaterialVisibility } from '@/types/material';
import { isTextFile } from '@/services/material-api';
import { isBackendConfigured } from '@/services/lecture-api';
import { useSchoolWords } from '@/context/school-words-context';
import { makeStyles, useTheme } from '@/theme';

/** Upload details: course, type and who can see it. */
export default function NewMaterialScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const p = useLocalSearchParams<{ uri: string; name: string; mimeType?: string; size?: string; courseId?: string }>();
  const { state } = useAcademic();
  const { addMaterial } = useMaterials();
  const words = useSchoolWords();

  const guessCategory = (): MaterialCategory => {
    const n = (p.name ?? '').toLowerCase();
    if (/past|pq|exam|question/.test(n)) return 'past-questions';
    if (/slide|ppt|lecture/.test(n) || /\.pptx?$/.test(n)) return 'slides';
    if (/note/.test(n)) return 'notes';
    return 'notes';
  };

  const [courseId, setCourseId] = useState(p.courseId || state.courses[0]?.id || '');
  const [category, setCategory] = useState<MaterialCategory>(guessCategory());
  const [visibility, setVisibility] = useState<MaterialVisibility>('private');

  if (!p.uri) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center' }]}>
        <StateView icon="document-outline" title="No file selected" primary={{ label: 'Go back', onPress: () => router.back() }} />
      </SafeAreaView>
    );
  }

  const course = state.courses.find((c) => c.id === courseId);
  const textFile = isTextFile(p.name ?? '', p.mimeType);

  const save = () => {
    const id = addMaterial({
      uri: p.uri,
      name: p.name ?? 'Document',
      mimeType: p.mimeType || undefined,
      sizeBytes: p.size ? Number(p.size) || undefined : undefined,
      courseId: course?.id,
      courseCode: course?.code,
      courseTitle: course?.title,
      category,
      visibility,
    });
    router.replace(`/material/${id}` as Href);
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Cancel">
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Upload material</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.file}>
          <View style={styles.fileIcon}>
            <Ionicons name={fileIcon({ name: p.name ?? '', mimeType: p.mimeType })} size={26} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.fileName} numberOfLines={2}>
              {p.name}
            </Text>
            <Text style={styles.fileMeta}>{formatSize(Number(p.size))}</Text>
          </View>
        </View>

        <Text style={styles.label}>{words.course.toUpperCase()}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {state.courses.map((c) => (
            <Chip key={c.id} label={c.code} on={courseId === c.id} onPress={() => setCourseId(c.id)} />
          ))}
        </ScrollView>

        <Text style={styles.label}>TYPE</Text>
        <View style={styles.wrap}>
          {MATERIAL_CATEGORIES.map((c) => (
            <Chip key={c.key} label={c.label} on={category === c.key} onPress={() => setCategory(c.key)} />
          ))}
        </View>

        {/* Every material is private until students can share with classmates. */}
        {FEATURES.classmates && (
          <>
            <Text style={styles.label}>WHO CAN SEE IT</Text>
            <View style={{ gap: 10 }}>
              <VisibilityOption
                icon="lock-closed-outline"
                title="Only me"
                desc="Kept private to your account."
                on={visibility === 'private'}
                onPress={() => setVisibility('private')}
              />
              <VisibilityOption
                icon="people-outline"
                title={`My ${course?.code ?? words.course} classmates`}
                desc={`Classmates on Zuri in this ${words.course} can view it once sharing is live.`}
                on={visibility === 'course'}
                onPress={() => setVisibility('course')}
              />
            </View>
          </>
        )}

        {!isBackendConfigured && (
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={colors['accent-text']} />
            <Text style={styles.noteText}>
              {textFile
                ? 'This text file will be read on your phone for a basic summary and key passages.'
                : 'The document server isn’t connected yet, so this file will get sample study results. The file itself is saved and can be opened anytime.'}
            </Text>
          </View>
        )}

        <Pressable style={({ pressed }) => [styles.primary, pressed && { opacity: 0.88 }]} onPress={save}>
          <Ionicons name="cloud-upload-outline" size={18} color={colors['on-primary']} />
          <Text style={styles.primaryText}>Upload & process</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function VisibilityOption({
  icon,
  title,
  desc,
  on,
  onPress,
}: {
  icon: any;
  title: string;
  desc: string;
  on: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.option, on && styles.optionOn]}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.optionDesc}>{desc}</Text>
      </View>
      <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? colors.text : colors['text-subtle']} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
  },
  topTitle: { ...t.type['title-2'], color: t.colors.text, flex: 1, marginLeft: t.space[3] },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center' },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[4],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[4],
   boxShadow: t.shadows.card },
  fileIcon: { width: 52, height: 60, borderRadius: t.radius.md, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center' },
  fileName: { ...t.type.subhead, color: t.colors.text },
  fileMeta: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: 2 },
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginTop: t.space[6], marginBottom: t.space[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border,
    padding: t.space[4], boxShadow: t.shadows.card
  },
  optionOn: { borderColor: t.colors.primary },
  optionTitle: { ...t.type.subhead, color: t.colors.text },
  optionDesc: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 2 },
  note: { flexDirection: 'row', gap: t.space[3], backgroundColor: t.colors.tint, borderRadius: t.radius.md, padding: t.space[3], marginTop: t.space[5] },
  noteText: { ...t.type.footnote, flex: 1, color: t.colors['on-tint'] },
  primary: {
    height: 54,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
    marginTop: t.space[6],
  },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
}));
