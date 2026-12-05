import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ArrowLeft, CalendarDays, Plus, WalletCards } from 'lucide-react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Palette } from '@/constants/theme';
import {
  loadAccounts,
  loadSalaryPlans,
  saveSalaryPlans,
  type StoredAccount,
  type StoredSalaryPlan,
} from '@/lib/account-storage';
import {
  getMonthKey,
  getNextMonthKey,
  getSalaryDueDateForMonth,
  processDueSalaryPlans,
} from '@/lib/salary-schedule';

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function formatDueDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day, 12).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatAmount(amount: number) {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

export default function SalarySettingsScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);
  const [plans, setPlans] = useState<StoredSalaryPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [holidays, setHolidays] = useState<string[]>([]);
  const [holidayInput, setHolidayInput] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      Promise.all([loadAccounts(), loadSalaryPlans()])
        .then(([savedAccounts, savedPlans]) => {
          if (!active) return;
          setAccounts(savedAccounts);
          setPlans(savedPlans);
          setError('');
        })
        .catch((loadError: unknown) => {
          console.error('Could not load salary settings:', loadError);
          if (active) setError('Could not load salary settings. Please try again.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const resetForm = () => {
    setFormVisible(false);
    setEditingId('');
    setName('');
    setAmount('');
    setAccountId('');
    setEnabled(true);
    setHolidays([]);
    setHolidayInput('');
    setError('');
  };

  const startNewPlan = () => {
    resetForm();
    setFormVisible(true);
  };

  const editPlan = (plan: StoredSalaryPlan) => {
    setEditingId(plan.id);
    setName(plan.name);
    setAmount(String(plan.amount));
    setAccountId(plan.accountId);
    setEnabled(plan.enabled);
    setHolidays([...plan.holidays].sort());
    setHolidayInput('');
    setError('');
    setFormVisible(true);
  };

  const addHoliday = () => {
    const date = holidayInput.trim();
    if (!isValidDate(date)) {
      setError('Enter a valid holiday date in YYYY-MM-DD format.');
      return;
    }
    if (holidays.includes(date)) {
      setError('That holiday date is already listed.');
      return;
    }
    setHolidays([...holidays, date].sort());
    setHolidayInput('');
    setError('');
  };

  const savePlan = async () => {
    const trimmedName = name.trim();
    const parsedAmount = Number(amount);
    const selectedAccount = accounts.find(
      (account) => account.id === accountId && account.type === 'Bank'
    );

    if (!trimmedName) {
      setError('Add a name for this salary source.');
      return;
    }
    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a salary amount greater than zero.');
      return;
    }
    if (!selectedAccount) {
      setError('Choose the bank account that receives this salary.');
      return;
    }

    const existing = plans.find((plan) => plan.id === editingId);
    const today = new Date();
    const currentMonth = getMonthKey(today);
    const currentDueDate = getSalaryDueDateForMonth(currentMonth, holidays);
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const startMonth =
      existing && existing.enabled === enabled
        ? existing.startMonth
        : currentDueDate < todayKey
          ? getNextMonthKey(currentMonth)
          : currentMonth;
    const updatedPlan: StoredSalaryPlan = {
      id: existing?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: trimmedName,
      amount: parsedAmount,
      accountId: selectedAccount.id,
      holidays,
      startMonth,
      enabled,
    };
    const updatedPlans = existing
      ? plans.map((plan) => (plan.id === existing.id ? updatedPlan : plan))
      : [...plans, updatedPlan];

    setSaving(true);
    setError('');
    try {
      await saveSalaryPlans(updatedPlans);
      setPlans(updatedPlans);
      resetForm();
      processDueSalaryPlans().catch((processError: unknown) => {
        console.error('Could not process scheduled salary entries:', processError);
        setError('Salary settings were saved, but an entry could not be processed.');
      });
    } catch (saveError) {
      console.error('Could not save salary settings:', saveError);
      setError('Could not save this salary source. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const togglePlan = async (plan: StoredSalaryPlan) => {
    const now = new Date();
    const currentMonth = getMonthKey(now);
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const currentDueDate = getSalaryDueDateForMonth(currentMonth, plan.holidays);
    const updatedPlan = {
      ...plan,
      enabled: !plan.enabled,
      ...(!plan.enabled
        ? {
            startMonth:
              currentDueDate < todayKey
                ? getNextMonthKey(currentMonth)
                : currentMonth,
          }
        : {}),
    };
    const updatedPlans = plans.map((item) =>
      item.id === plan.id ? updatedPlan : item
    );

    setError('');
    try {
      await saveSalaryPlans(updatedPlans);
      setPlans(updatedPlans);
    } catch (saveError) {
      console.error('Could not update salary settings:', saveError);
      setError('Could not update this salary source. Please try again.');
    }
  };

  const bankAccounts = accounts.filter((account) => account.type === 'Bank');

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
              <Text style={styles.eyebrow}>SETTINGS</Text>
              <Text style={styles.title}>Salary</Text>
            </View>
            <View style={styles.headerIcon}>
              <CalendarDays color={Palette.leafDeep} size={20} />
            </View>
          </Animated.View>

          <Text style={styles.intro}>
            Set each salary source once. The app adds it to the selected bank on the
            second-to-last working day before the salary month starts, accounting for
            weekends and the company holidays you enter.
          </Text>

          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>Saved on this device</Text>
            <Text style={styles.noticeText}>
              Salary entries are added when the app is open or next opened after payday.
              Public holidays must be maintained for each salary source.
            </Text>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Salary sources</Text>
            <Pressable
              onPress={startNewPlan}
              accessibilityRole="button"
              style={styles.addButton}
            >
              <Plus color="#FFFFFF" size={16} strokeWidth={2.5} />
              <Text style={styles.addButtonText}>Add</Text>
            </Pressable>
          </View>

          {loading ? (
            <Text style={styles.mutedText}>Loading salary settings…</Text>
          ) : plans.length ? (
            <View style={styles.planList}>
              {plans.map((plan) => {
                const currentMonth = getMonthKey(new Date());
                const currentDueDate = getSalaryDueDateForMonth(
                  currentMonth,
                  plan.holidays
                );
                const now = new Date();
                const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                const nextDueDate =
                  currentDueDate < todayKey
                    ? getSalaryDueDateForMonth(
                        getNextMonthKey(currentMonth),
                        plan.holidays
                      )
                    : currentDueDate;
                const bank = bankAccounts.find(
                  (account) => account.id === plan.accountId
                );

                return (
                  <View key={plan.id} style={styles.planCard}>
                    <View style={styles.planHeader}>
                      <View style={styles.planIcon}>
                        <WalletCards color={Palette.leafDeep} size={19} />
                      </View>
                      <View style={styles.planCopy}>
                        <Text style={styles.planName}>{plan.name}</Text>
                        <Text style={styles.planAmount}>{formatAmount(plan.amount)}</Text>
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          !plan.enabled && styles.pausedPill,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusText,
                            !plan.enabled && styles.pausedText,
                          ]}
                        >
                          {plan.enabled ? 'ACTIVE' : 'PAUSED'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.planDetail}>
                      {bank
                        ? `${bank.name} · ${bank.bankName || 'Bank'}`
                        : 'Bank account unavailable'}
                    </Text>
                    <Text style={styles.planDetail}>
                      {plan.enabled
                        ? `Next salary: ${formatDueDate(nextDueDate)}`
                        : 'Automatic salary entry is paused'}
                    </Text>
                    <Text style={styles.planDetail}>
                      {plan.holidays.length} company holiday
                      {plan.holidays.length === 1 ? '' : 's'} saved
                    </Text>
                    <View style={styles.planActions}>
                      <Pressable onPress={() => editPlan(plan)} style={styles.textButton}>
                        <Text style={styles.textButtonLabel}>Edit</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => togglePlan(plan)}
                        style={styles.textButton}
                      >
                        <Text style={styles.textButtonLabel}>
                          {plan.enabled ? 'Pause' : 'Resume'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No salary source yet</Text>
              <Text style={styles.emptyText}>
                Add your salary amount, receiving bank, and company holidays to automate
                monthly entries.
              </Text>
            </View>
          )}

          {formVisible ? (
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>
                {editingId ? 'Edit salary source' : 'Add salary source'}
              </Text>

              <Text style={styles.inputLabel}>Salary source or company</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Monthly salary"
                placeholderTextColor={Palette.muted}
                style={styles.input}
                maxLength={50}
              />

              <Text style={styles.inputLabel}>Salary amount (₹)</Text>
              <TextInput
                value={amount}
                onChangeText={(value) => setAmount(value.replace(/[^\d.]/g, ''))}
                placeholder="0"
                placeholderTextColor={Palette.muted}
                style={styles.input}
                keyboardType="decimal-pad"
              />

              <Text style={styles.inputLabel}>Receiving bank account</Text>
              {bankAccounts.length ? (
                <View style={styles.accountOptions}>
                  {bankAccounts.map((account) => (
                    <Pressable
                      key={account.id}
                      onPress={() => setAccountId(account.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: accountId === account.id }}
                      style={[
                        styles.accountOption,
                        accountId === account.id && styles.accountOptionSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.accountOptionText,
                          accountId === account.id &&
                            styles.accountOptionTextSelected,
                        ]}
                      >
                        {account.name} · {account.bankName || 'Bank'}
                        {account.lastFour ? ` · •••• ${account.lastFour}` : ''}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <Text style={styles.mutedText}>
                  Add a bank account in Accounts before creating a salary source.
                </Text>
              )}

              <Text style={styles.inputLabel}>Company holidays (YYYY-MM-DD)</Text>
              <View style={styles.holidayEntry}>
                <TextInput
                  value={holidayInput}
                  onChangeText={setHolidayInput}
                  placeholder="2026-12-25"
                  placeholderTextColor={Palette.muted}
                  style={[styles.input, styles.holidayInput]}
                  maxLength={10}
                  keyboardType="numbers-and-punctuation"
                  autoCapitalize="none"
                />
                <Pressable
                  onPress={addHoliday}
                  accessibilityRole="button"
                  style={styles.holidayAddButton}
                >
                  <Plus color="#FFFFFF" size={18} />
                </Pressable>
              </View>
              <Text style={styles.holidayHelp}>
                Weekends are excluded automatically. Add company holidays so the
                second-to-last working day is calculated correctly.
              </Text>
              {holidays.length ? (
                <View style={styles.holidayList}>
                  {holidays.map((holiday) => (
                    <Pressable
                      key={holiday}
                      onPress={() =>
                        setHolidays(holidays.filter((date) => date !== holiday))
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Remove holiday ${holiday}`}
                      style={styles.holidayTag}
                    >
                      <Text style={styles.holidayText}>{holiday}  ×</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <Pressable
                onPress={() => setEnabled(!enabled)}
                accessibilityRole="button"
                accessibilityState={{ selected: enabled }}
                style={styles.enabledRow}
              >
                <View style={[styles.checkbox, enabled && styles.checkboxSelected]}>
                  {enabled ? <Text style={styles.checkboxCheck}>✓</Text> : null}
                </View>
                <Text style={styles.enabledLabel}>Automatically add this salary</Text>
              </Pressable>

              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              <View style={styles.formActions}>
                <Pressable
                  onPress={resetForm}
                  disabled={saving}
                  style={styles.cancelButton}
                >
                  <Text style={styles.cancelButtonLabel}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={savePlan}
                  disabled={saving || !bankAccounts.length}
                  style={[
                    styles.saveButton,
                    (saving || !bankAccounts.length) && styles.disabledButton,
                  ]}
                >
                  <Text style={styles.saveButtonLabel}>
                    {saving ? 'Saving…' : 'Save salary'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {error && !formVisible ? <Text style={styles.errorText}>{error}</Text> : null}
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
    marginBottom: 22,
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
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: '#D5E2CE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  intro: {
    color: Palette.muted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 17,
  },
  noticeCard: {
    backgroundColor: '#F6E7C8',
    borderWidth: 1,
    borderColor: '#EBD8AE',
    borderRadius: 17,
    padding: 16,
    marginBottom: 27,
  },
  noticeTitle: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 5,
  },
  noticeText: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 17,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 13,
  },
  sectionTitle: {
    color: Palette.ink,
    fontSize: 19,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  addButton: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 13,
    backgroundColor: Palette.cherry,
    paddingHorizontal: 12,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  planList: {
    gap: 12,
  },
  planCard: {
    backgroundColor: Palette.paperCard,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 19,
    padding: 17,
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    marginBottom: 10,
  },
  planIcon: {
    width: 39,
    height: 39,
    borderRadius: 14,
    backgroundColor: '#E8EFE1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCopy: {
    flex: 1,
  },
  planName: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  planAmount: {
    color: Palette.leafDeep,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  statusPill: {
    backgroundColor: '#E8EFE1',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  pausedPill: {
    backgroundColor: '#F3E4E7',
  },
  statusText: {
    color: Palette.leafDeep,
    fontSize: 8,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  pausedText: {
    color: Palette.cherryDeep,
  },
  planDetail: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 17,
  },
  planActions: {
    flexDirection: 'row',
    gap: 18,
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Palette.line,
  },
  textButton: {
    paddingVertical: 4,
  },
  textButtonLabel: {
    color: Palette.cherryDeep,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: Palette.paperCard,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 19,
    padding: 20,
  },
  emptyTitle: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptyText: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 17,
  },
  formCard: {
    backgroundColor: '#FFFCF5',
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 19,
    padding: 18,
    marginTop: 22,
  },
  formTitle: {
    color: Palette.ink,
    fontSize: 17,
    fontWeight: '700',
    fontFamily: 'serif',
    marginBottom: 14,
  },
  inputLabel: {
    color: Palette.ink,
    fontSize: 10,
    fontWeight: '700',
    marginTop: 11,
    marginBottom: 6,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 12,
    backgroundColor: Palette.paperCard,
    color: Palette.ink,
    fontSize: 13,
    paddingHorizontal: 12,
  },
  accountOptions: {
    gap: 8,
  },
  accountOption: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: Palette.paperCard,
  },
  accountOptionSelected: {
    backgroundColor: '#E8EFE1',
    borderColor: Palette.leaf,
  },
  accountOptionText: {
    color: Palette.muted,
    fontSize: 11,
  },
  accountOptionTextSelected: {
    color: Palette.leafDeep,
    fontWeight: '700',
  },
  mutedText: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 17,
  },
  holidayEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  holidayInput: {
    flex: 1,
  },
  holidayAddButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: Palette.leafDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holidayHelp: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 6,
  },
  holidayList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 9,
  },
  holidayTag: {
    borderRadius: 10,
    backgroundColor: '#F3E4E7',
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  holidayText: {
    color: Palette.cherryDeep,
    fontSize: 10,
    fontWeight: '600',
  },
  enabledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 17,
  },
  checkbox: {
    width: 19,
    height: 19,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    backgroundColor: Palette.leafDeep,
    borderColor: Palette.leafDeep,
  },
  checkboxCheck: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  enabledLabel: {
    color: Palette.ink,
    fontSize: 11,
    fontWeight: '600',
  },
  errorText: {
    color: '#B94B4B',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 9,
    marginTop: 18,
  },
  cancelButton: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 13,
  },
  cancelButtonLabel: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  saveButton: {
    minHeight: 42,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: Palette.cherry,
    paddingHorizontal: 16,
  },
  saveButtonLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.55,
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
