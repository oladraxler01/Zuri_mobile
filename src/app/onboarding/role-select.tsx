import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { askFirst } from '@/services/ask-first';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { FEATURES } from '@/constants/features';
import { useSession, ROLE_HOME } from '@/context/session-context';
import { refreshAccess } from '@/services/access-api';
import { isLecturerRole, isSchoolAdminRole, openableRoles, roleFromServer } from '@/services/account-role';
import { listMemberships, requestLecturerRole, serverInstitutionFor } from '@/services/membership-api';
import { makeStyles, useTheme } from '@/theme';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword, type SchoolWords } from '@/utils/school-words';

type RoleType = 'student' | 'lecturer' | 'school-board' | 'parent';

interface RoleOption {
  id: RoleType;
  title: string;
  description: string;
  icon: keyof typeof Ionicons extends never ? string : any;
}

const roleOptions = (words: SchoolWords): RoleOption[] => [
  {
    id: 'student',
    title: 'Student',
    description: `Track ${words.courses}, get smart study insights, and ace your exams.`,
    icon: 'school',
  },
  {
    id: 'lecturer',
    title: capital(words.teacher),
    description: `Manage ${words.courses}, record ${words.lectures}, and monitor student engagement.`,
    icon: 'book',
  },
  {
    id: 'school-board',
    title: 'School leader or staff',
    description: words.leaders,
    icon: 'business',
  },
  {
    id: 'parent',
    title: 'Parent or guardian',
    description: `Follow your child’s ${words.courses}, deadlines and study days.`,
    icon: 'people',
  },
];

async function hasSchoolRole(userRole?: string | null): Promise<boolean> {
  const access = await refreshAccess();
  if (access) return openableRoles(access).includes('institution');
  return roleFromServer(userRole, await listMemberships()) === 'institution';
}

export default function RoleSelectScreen() {
  const { user, role } = useSession();
  // Students only: there is no role to choose. Someone still setting up goes to the step before.
  if (FEATURES.studentOnlyLaunch) return <Redirect href={(user && !role ? '/onboarding/institution' : '/') as Href} />;
  return <RoleSelectForm />;
}

function RoleSelectForm() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ universityName?: string; universityId?: string }>();
  const [fontsLoaded] = useZuriFonts();
  const { setRole, completeOnboarding, user } = useSession();

  const [selectedRole, setSelectedRole] = useState<RoleType>('student');
  const [busy, setBusy] = useState(false);
  // The school app only opens for accounts the server lists a school role for:
  // the account's own role, an admin membership, or a role the school gave.
  const [schoolAdmin, setSchoolAdmin] = useState(isSchoolAdminRole(user?.role));

  useEffect(() => {
    if (!user || isSchoolAdminRole(user.role)) return;
    let alive = true;
    hasSchoolRole(user.role)
      .then((yes) => alive && yes && setSchoolAdmin(true))
      // Offline: asked again when they choose it.
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user]);

  const roles = roleOptions(words);

  if (!fontsLoaded) {
    return <View style={styles.container} />;
  }

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/onboarding/institution' as Href);
    }
  };

  const handleGetStarted = async () => {
    if (busy) return;
    if (selectedRole === 'student') {
      setRole('student');
      router.push({
        pathname: '/onboarding/profile-setup',
        params: {
          university: params.universityName || 'Veritas University',
        },
      } as any);
      return;
    }

    if (selectedRole === 'lecturer') {
      await requestLecturerAccess();
      return;
    }
    if (selectedRole === 'parent') {
      router.push('/parent/link' as Href);
      return;
    }
    await openSchool();
  };

  // Nobody makes themselves a dean: the school's administrator gives the role, by email.
  const openSchool = async () => {
    setBusy(true);
    try {
      if (schoolAdmin || (user && (await hasSchoolRole(user.role)))) {
        completeOnboarding('institution');
        router.replace(ROLE_HOME.institution);
        return;
      }
      askFirst(
        'Your school hasn’t added you yet',
        `Ask your school’s administrator to add ${user?.email || 'your email'} in Zuri under Roles, then choose this again. If your school isn’t on Zuri, write to support@zurilearn.com.`
      );
    } catch {
      askFirst('Couldn’t check your role', 'Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const openLecturerPreview = () => {
    setRole('lecturer');
    router.push('/onboarding/lecturer-setup' as Href);
  };

  // Ask the school to confirm them as a lecturer (pending until a school admin
  // does). Only schools on Zuri's server can; elsewhere the app is a preview only.
  const requestLecturerAccess = async () => {
    const institutionId = serverInstitutionFor(params.universityName ?? '');
    if (!institutionId) return openLecturerPreview();
    setBusy(true);
    try {
      const membership = await requestLecturerRole(institutionId);
      if (isLecturerRole(membership.role)) return openLecturerPreview();
      // One membership per school: this account is already on the list as something else.
      askFirst(
        `Your school has you as a ${membership.role.replace(/_/g, ' ')}`,
        `Ask ${params.universityName} to change you to a ${words.teacher}. Until then the ${words.teacher} app is a preview.`,
        [{ text: 'Continue to preview', onPress: openLecturerPreview }]
      );
    } catch (e) {
      askFirst(
        'Couldn’t send your request',
        `${e instanceof Error ? reword(e.message, words) : 'Please try again.'} Your school can only confirm you once the request is sent.`,
        [
          { text: 'Continue to preview', style: 'cancel', onPress: openLecturerPreview },
          { text: 'Try again', onPress: requestLecturerAccess },
        ]
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>

      {/* Top App Bar */}
      <View style={styles.header}>
        <Pressable
          style={({ pressed }) => [styles.backButton, pressed && styles.backButtonPressed]}
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          hitSlop={12}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Zuri</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Group */}
        <View style={styles.headerGroup}>
          <Text style={styles.headline}>How will you use Zuri?</Text>
          <Text style={styles.subtitle}>This helps us personalize your experience.</Text>
        </View>

        {/* Role Selection Cards */}
        <View style={styles.rolesGroup}>
          {roles.map((role) => {
            const isSelected = selectedRole === role.id;
            return (
              <Pressable
                key={role.id}
                style={({ pressed }) => [
                  styles.roleCard,
                  isSelected ? styles.roleCardActive : styles.roleCardDefault,
                  pressed && styles.roleCardPressed,
                ]}
                onPress={() => setSelectedRole(role.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={role.title}
              >
                {/* Role Icon */}
                <View style={styles.roleIconWrapper}>
                  <Ionicons name={role.icon} size={22} color={colors.text} />
                </View>

                {/* Role Description */}
                <View style={styles.roleTextBox}>
                  <Text style={styles.roleTitle}>{role.title}</Text>
                  <Text style={styles.roleDesc}>{role.description}</Text>
                </View>

                {/* Checkmark Circle */}
                <View
                  style={[
                    styles.checkCircle,
                    isSelected && styles.checkCircleVisible,
                  ]}
                >
                  {isSelected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={24}
                      color={colors.text}
                    />
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Action Button */}
        <View style={styles.actionContainer}>
          <Pressable
            style={({ pressed }) => [
              styles.getStartedButton,
              pressed && styles.getStartedButtonPressed,
            ]}
            onPress={handleGetStarted}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Get Started"
            accessibilityState={{ busy, disabled: busy }}
          >
            {busy ? (
              <ActivityIndicator color={colors['on-primary']} />
            ) : (
              <Text style={styles.getStartedButtonText}>Get Started</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: {
    flex: 1,
    backgroundColor: t.colors.surface,
  },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
  },
  backButton: {
    padding: 6,
    marginLeft: -6,
    borderRadius: t.radius.md,
  },
  backButtonPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.95 }],
  },
  headerTitle: { ...t.type['title-1'], color: t.colors.text,
    },
  headerSpacer: {
    width: 32,
  },
  scrollContent: {
    paddingHorizontal: t.space[5],
    paddingTop: 24,
    paddingBottom: 36,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  headerGroup: {
    gap: 8,
    marginBottom: 28,
  },
  headline: { ...t.type['title-1'], color: t.colors.text,
  },
  subtitle: { ...t.type.body, color: t.colors['text-muted'],
  },
  rolesGroup: {
    gap: 16,
    width: '100%',
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 18,
    borderRadius: t.radius.md,
    borderWidth: 1.5,
  },
  roleCardDefault: {
    backgroundColor: t.colors['surface-sunken'],
    borderColor: t.colors.border,
  },
  roleCardActive: {
    backgroundColor: t.colors['surface-raised'],
    borderColor: t.colors.primary, boxShadow: t.shadows.card,},
  roleCardPressed: {
    transform: [{ scale: 0.985 }],
  },
  roleIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: t.radius.full,
    backgroundColor: t.colors['surface-raised'],
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  roleTextBox: {
    flex: 1,
    paddingRight: 8,
  },
  roleTitle: { ...t.type.body, color: t.colors.text,
    marginBottom: 4,
  },
  roleDesc: { ...t.type.footnote, color: t.colors['text-muted'],
  },
  checkCircle: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleVisible: {
    opacity: 1,
  },
  actionContainer: {
    paddingTop: 36,
    width: '100%',
  },
  getStartedButton: {
    width: '100%',
    height: 56,
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center', boxShadow: t.shadows.card,},
  getStartedButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  getStartedButtonText: { ...t.type.body, color: t.colors['on-primary'],
    },
}));
