import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  CalendarDays,
  ChartColumn,
  ChevronRight,
  Download,
  ShieldCheck,
} from 'lucide-react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Palette } from '@/constants/theme';

export default function ProfileScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();

  return (
    <ImageBackground
      source={require('../../../assets/images/paper-grain.png')}
      resizeMode="repeat"
      imageStyle={styles.paperTexture}
      style={styles.screen}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.duration(260)}
            style={styles.header}
          >
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={styles.backButton}
            >
              <ArrowLeft color={Palette.ink} size={20} strokeWidth={2} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={styles.eyebrow}>YOUR SPACE</Text>
              <Text style={styles.title}>My profile</Text>
            </View>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>O</Text>
            </View>
          </Animated.View>

          <Pressable
            onPress={() => router.push('/settings/salary')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.salaryCard, pressed && styles.pressed]}
          >
            <View style={styles.salaryIcon}>
              <CalendarDays color={Palette.leafDeep} size={19} strokeWidth={2} />
            </View>
            <View style={styles.salaryCopy}>
              <Text style={styles.salaryTitle}>Salary settings</Text>
              <Text style={styles.salarySubtitle}>
                Set salary amount, bank account, and your monthly payday
              </Text>
            </View>
            <ChevronRight color={Palette.muted} size={19} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings/investments')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.salaryCard, pressed && styles.pressed]}
          >
            <View style={styles.backupIcon}>
              <ChartColumn color={Palette.leafDeep} size={19} strokeWidth={2} />
            </View>
            <View style={styles.salaryCopy}>
              <Text style={styles.salaryTitle}>Investments</Text>
              <Text style={styles.salarySubtitle}>
                Track current value and scheduled contributions
              </Text>
            </View>
            <ChevronRight color={Palette.muted} size={19} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings/insurance')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.salaryCard, pressed && styles.pressed]}
          >
            <View style={styles.salaryIcon}>
              <ShieldCheck color={Palette.leafDeep} size={19} strokeWidth={2} />
            </View>
            <View style={styles.salaryCopy}>
              <Text style={styles.salaryTitle}>Insurance</Text>
              <Text style={styles.salarySubtitle}>
                Track premiums, payment frequency, and next due dates
              </Text>
            </View>
            <ChevronRight color={Palette.muted} size={19} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings/backup')}
            accessibilityRole="button"
            style={({ pressed }) => [styles.salaryCard, pressed && styles.pressed]}
          >
            <View style={styles.backupIcon}>
              <Download color={Palette.leafDeep} size={19} strokeWidth={2} />
            </View>
            <View style={styles.salaryCopy}>
              <Text style={styles.salaryTitle}>Backup & export</Text>
              <Text style={styles.salarySubtitle}>
                Save a backup, restore your data, or export transactions
              </Text>
            </View>
            <ChevronRight color={Palette.muted} size={19} />
          </Pressable>

          <Text style={styles.footer}>PRIVATE BY DESIGN · SAVED ON THIS DEVICE</Text>
        </View>
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Palette.paper,
  },
  paperTexture: {
    opacity: 0.65,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 42,
  },
  container: {
    width: '100%',
    maxWidth: 760,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 32,
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: Palette.paperCard,
    borderWidth: 1,
    borderColor: Palette.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
  },
  eyebrow: {
    color: Palette.leaf,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.6,
    marginBottom: 4,
  },
  title: {
    color: Palette.ink,
    fontSize: 27,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Palette.cherryLight,
    borderWidth: 1,
    borderColor: '#F1BFD1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: Palette.cherryDeep,
    fontSize: 16,
    fontWeight: '700',
  },
  salaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Palette.paperCard,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Palette.line,
    padding: 16,
    marginBottom: 16,
  },
  pressed: {
    opacity: 0.78,
  },
  salaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#E8EFE1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  salaryCopy: {
    flex: 1,
  },
  backupIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: Palette.leafLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  salaryTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  salarySubtitle: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  footer: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 30,
  },
});
