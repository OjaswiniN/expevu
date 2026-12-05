import { useState } from 'react';
import { useRouter } from 'expo-router';
import { ArrowLeft, Download, FileText, Upload } from 'lucide-react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  ImageBackground,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Palette } from '@/constants/theme';
import {
  loadLocalDataSnapshot,
  replaceAllLocalData,
} from '@/lib/account-storage';
import {
  createLocalBackup,
  createTransactionsCsv,
  MAX_BACKUP_SIZE_BYTES,
  parseLocalBackup,
  type LocalBackup,
} from '@/lib/local-backup';
import { withSalaryProcessingPaused } from '@/lib/salary-schedule';

type Action = 'backup' | 'csv' | 'pick' | 'restore' | null;

function getFileDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function saveExportFile(
  contents: string,
  filename: string,
  mimeType: string,
  dialogTitle: string
) {
  if (Platform.OS === 'web') {
    if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
      throw new Error('File downloads are not available in this browser.');
    }

    const url = URL.createObjectURL(new Blob([contents], { type: mimeType }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const directory = FileSystem.cacheDirectory;
  if (!directory) throw new Error('The device file cache is unavailable.');

  const uri = `${directory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, contents, { encoding: 'utf8' });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('File sharing is not available on this device.');
  }
  await Sharing.shareAsync(uri, { mimeType, dialogTitle });
}

async function readPickedFile(asset: DocumentPicker.DocumentPickerAsset) {
  if (asset.size !== undefined && asset.size > MAX_BACKUP_SIZE_BYTES) {
    throw new Error('This backup is too large to import.');
  }

  if (Platform.OS === 'web') {
    if (asset.file) return asset.file.text();
    if (asset.base64) {
      const binary = atob(asset.base64);
      const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
    throw new Error('The selected file could not be read in this browser.');
  }

  return FileSystem.readAsStringAsync(asset.uri, { encoding: 'utf8' });
}

function formatExportDate(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export default function BackupSettingsScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [action, setAction] = useState<Action>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [pendingBackup, setPendingBackup] = useState<LocalBackup | null>(null);

  const startAction = async (
    nextAction: Exclude<Action, null>,
    task: () => Promise<void>
  ) => {
    if (action) return;
    setAction(nextAction);
    setError('');
    setStatus('');
    try {
      await task();
    } catch (actionError) {
      console.error(`Could not complete ${nextAction} action:`, actionError);
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setAction(null);
    }
  };

  const exportBackup = () =>
    startAction('backup', async () => {
      const snapshot = await withSalaryProcessingPaused(loadLocalDataSnapshot);
      const contents = JSON.stringify(createLocalBackup(snapshot), null, 2);
      await saveExportFile(
        contents,
        `myexpense-backup-${getFileDate()}.json`,
        'application/json',
        'Save MyExpense backup'
      );
      setStatus('Your backup file is ready. Keep it somewhere private and secure.');
    });

  const exportCsv = () =>
    startAction('csv', async () => {
      const snapshot = await withSalaryProcessingPaused(loadLocalDataSnapshot);
      await saveExportFile(
        createTransactionsCsv(snapshot),
        `myexpense-transactions-${getFileDate()}.csv`,
        'text/csv',
        'Export MyExpense transactions'
      );
      setStatus('Your transactions CSV is ready.');
    });

  const selectBackup = () =>
    startAction('pick', async () => {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/json',
        copyToCacheDirectory: true,
        multiple: false,
        base64: false,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error('No backup file was selected.');
      const backup = parseLocalBackup(await readPickedFile(asset));
      setPendingBackup(backup);
      setStatus('Backup validated. Review the details before replacing your data.');
    });

  const confirmRestore = () => {
    if (!pendingBackup) return;
    const backup = pendingBackup;
    startAction('restore', async () => {
      await withSalaryProcessingPaused(() => replaceAllLocalData(backup));
      setPendingBackup(null);
      setStatus(
        `Restored ${backup.accounts.length} accounts, ${backup.transactions.length} transactions, ${backup.salaryPlans.length} salary plans, ${backup.investments.length} investments, ${backup.insurancePolicies.length} insurance policies, and ${backup.investmentActivities.length} investment activities.`
      );
    });
  };

  const busyLabel =
    action === 'backup'
      ? 'Creating backup…'
      : action === 'csv'
        ? 'Preparing CSV…'
        : action === 'pick'
          ? 'Opening files…'
          : action === 'restore'
            ? 'Restoring data…'
            : '';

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
              <Text style={styles.eyebrow}>YOUR DATA</Text>
              <Text style={styles.title}>Backup & export</Text>
            </View>
          </Animated.View>

          <View style={styles.privacyNote}>
            <Text style={styles.privacyTitle}>Your records stay on this device</Text>
            <Text style={styles.privacyText}>
              Backups include account balances, transactions, salary settings, and investment
              records. The file is not encrypted, so store it somewhere private.
            </Text>
          </View>

          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.delay(50).duration(280)}
            style={styles.card}
          >
            <View style={styles.cardHeading}>
              <View style={styles.iconBox}>
                <Download color={Palette.leafDeep} size={19} strokeWidth={2} />
              </View>
              <View style={styles.cardCopy}>
                <Text style={styles.cardTitle}>Full data backup</Text>
                <Text style={styles.cardSubtitle}>
                  Create a restorable JSON copy of accounts, transactions, salary plans, and
                  investments.
                </Text>
              </View>
            </View>
            <Pressable
              onPress={exportBackup}
              disabled={action !== null}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.primaryButton,
                (pressed || action !== null) && styles.buttonMuted,
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {action === 'backup' ? 'Creating backup…' : 'Create JSON backup'}
              </Text>
            </Pressable>
          </Animated.View>

          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.delay(100).duration(280)}
            style={styles.card}
          >
            <View style={styles.cardHeading}>
              <View style={[styles.iconBox, styles.csvIcon]}>
                <FileText color={Palette.cherryDeep} size={19} strokeWidth={2} />
              </View>
              <View style={styles.cardCopy}>
                <Text style={styles.cardTitle}>Transaction spreadsheet</Text>
                <Text style={styles.cardSubtitle}>
                  Export active transactions as a CSV for spreadsheet apps.
                </Text>
              </View>
            </View>
            <Pressable
              onPress={exportCsv}
              disabled={action !== null}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryButton,
                (pressed || action !== null) && styles.buttonMuted,
              ]}
            >
              <Text style={styles.secondaryButtonText}>
                {action === 'csv' ? 'Preparing CSV…' : 'Export transactions CSV'}
              </Text>
            </Pressable>
          </Animated.View>

          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.delay(150).duration(280)}
            style={styles.card}
          >
            <View style={styles.cardHeading}>
              <View style={[styles.iconBox, styles.restoreIcon]}>
                <Upload color={Palette.leafDeep} size={19} strokeWidth={2} />
              </View>
              <View style={styles.cardCopy}>
                <Text style={styles.cardTitle}>Restore a backup</Text>
                <Text style={styles.cardSubtitle}>
                  Validate a JSON backup, then choose whether to replace this device’s data.
                </Text>
              </View>
            </View>
            <Pressable
              onPress={selectBackup}
              disabled={action !== null}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryButton,
                (pressed || action !== null) && styles.buttonMuted,
              ]}
            >
              <Text style={styles.secondaryButtonText}>
                {action === 'pick' ? 'Opening files…' : 'Choose backup file'}
              </Text>
            </Pressable>
          </Animated.View>

          {action && <Text style={styles.busyText}>{busyLabel}</Text>}
          {!!error && <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>}
          {!!status && <Text style={styles.statusText}>{status}</Text>}
          <Text style={styles.footer}>PRIVATE BY DESIGN · SAVED ON THIS DEVICE</Text>
        </View>
      </ScrollView>

      <Modal
        visible={pendingBackup !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPendingBackup(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmEyebrow}>RESTORE BACKUP</Text>
            <Text style={styles.confirmTitle}>Replace current data?</Text>
            <Text style={styles.confirmText}>
              This will replace all accounts, transactions, salary settings, and investments on
              this device. This cannot be undone.
            </Text>
            {pendingBackup && (
              <View style={styles.backupSummary}>
                <Text style={styles.summaryText}>
                  Backup from {formatExportDate(pendingBackup.exportedAt)}
                </Text>
                <Text style={styles.summaryText}>
                  {pendingBackup.accounts.length} accounts · {pendingBackup.transactions.length}{' '}
                  transactions · {pendingBackup.salaryPlans.length} salary plans ·{' '}
                  {pendingBackup.investments.length} investments ·{' '}
                  {pendingBackup.insurancePolicies.length} insurance policies
                </Text>
              </View>
            )}
            {!!error && <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>}
            <Pressable
              onPress={confirmRestore}
              disabled={action !== null}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.dangerButton,
                (pressed || action !== null) && styles.buttonMuted,
              ]}
            >
              <Text style={styles.dangerButtonText}>
                {action === 'restore' ? 'Restoring…' : 'Replace current data'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPendingBackup(null)}
              disabled={action === 'restore'}
              accessibilityRole="button"
              style={styles.cancelButton}
            >
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
    marginBottom: 24,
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
  privacyNote: {
    backgroundColor: Palette.butter,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
  },
  privacyTitle: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  privacyText: {
    color: Palette.ink,
    fontSize: 11,
    lineHeight: 17,
  },
  card: {
    backgroundColor: Palette.paperCard,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Palette.line,
    padding: 16,
    marginBottom: 12,
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: Palette.leafLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  csvIcon: {
    backgroundColor: Palette.cherryLight,
  },
  restoreIcon: {
    backgroundColor: '#E8EFE1',
  },
  cardCopy: {
    flex: 1,
  },
  cardTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  cardSubtitle: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  primaryButton: {
    borderRadius: 13,
    backgroundColor: Palette.leafDeep,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  secondaryButton: {
    borderRadius: 13,
    backgroundColor: Palette.paperInset,
    borderWidth: 1,
    borderColor: Palette.line,
    minHeight: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '700',
  },
  buttonMuted: {
    opacity: 0.6,
  },
  busyText: {
    color: Palette.muted,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 6,
  },
  errorText: {
    color: Palette.cherryDeep,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 12,
  },
  statusText: {
    color: Palette.leafDeep,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 12,
  },
  footer: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
    textAlign: 'center',
    marginTop: 28,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(25, 20, 19, 0.52)',
    padding: 20,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 22,
    backgroundColor: Palette.paperCard,
    padding: 22,
    borderWidth: 1,
    borderColor: Palette.line,
  },
  confirmEyebrow: {
    color: Palette.cherryDeep,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 7,
  },
  confirmTitle: {
    color: Palette.ink,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 9,
  },
  confirmText: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 17,
  },
  backupSummary: {
    backgroundColor: Palette.paperInset,
    borderRadius: 13,
    padding: 13,
    marginTop: 16,
    marginBottom: 18,
    gap: 5,
  },
  summaryText: {
    color: Palette.ink,
    fontSize: 10,
    lineHeight: 15,
  },
  dangerButton: {
    backgroundColor: Palette.cherryDeep,
    minHeight: 46,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  dangerButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  cancelButton: {
    minHeight: 44,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
  },
  cancelButtonText: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
});
