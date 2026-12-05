import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  ChartColumn,
  Pencil,
  Plus,
} from 'lucide-react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  ImageBackground,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Palette } from '@/constants/theme';
import {
  DatePicker,
  formatDateKey,
  toDateKey,
} from '@/components/date-picker';
import {
  loadLocalDataSnapshot,
  saveInvestmentLedger,
  type InvestmentCategory,
  type RecurrenceFrequency,
  type StoredAccount,
  type StoredInvestment,
  type StoredInvestmentActivity,
  type StoredRecurringContribution,
} from '@/lib/account-storage';
import {
  applyInvestmentBalanceChange,
  type InvestmentAction,
} from '@/lib/investment-accounting';
import { getNextOccurrenceDate, todayDateKey } from '@/lib/recurrence';
import { withSalaryProcessingPaused } from '@/lib/salary-schedule';

type ActivityAction = InvestmentAction;
type FormMode = 'create' | 'activity' | null;

const INVESTMENT_CATEGORIES: InvestmentCategory[] = [
  'Mutual Funds',
  'PPF',
  'RD',
  'Others',
];
const ACTIVITY_ACTIONS: ActivityAction[] = [
  'Contribution',
  'Withdrawal',
  'Value update',
];

function formatAmount(amount: number) {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function sortActivities(activities: StoredInvestmentActivity[]) {
  return [...activities].sort(
    (first, second) =>
      new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
  );
}

function describeActivity(activity: StoredInvestmentActivity) {
  switch (activity.type) {
    case 'Opening value':
      return 'Value when tracking started';
    case 'Contribution':
      return 'Investment contribution';
    case 'Withdrawal':
      return 'Investment withdrawal';
    case 'Value update':
      return 'Value updated';
  }
}

function formatFrequency(frequency: RecurrenceFrequency) {
  return frequency === 'One time' ? 'One-time' : frequency;
}

export default function InvestmentsScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);
  const [investments, setInvestments] = useState<StoredInvestment[]>([]);
  const [activities, setActivities] = useState<StoredInvestmentActivity[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [actionError, setActionError] = useState('');
  const [formMode, setFormMode] = useState<FormMode>(null);
  const [selectedInvestmentId, setSelectedInvestmentId] = useState('');
  const [activityAction, setActivityAction] =
    useState<ActivityAction>('Contribution');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InvestmentCategory>('Mutual Funds');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [recurringEnabled, setRecurringEnabled] = useState(false);
  const [recurringAmount, setRecurringAmount] = useState('');
  const [recurringFrequency, setRecurringFrequency] =
    useState<RecurrenceFrequency>('Monthly');
  const [recurringAccountId, setRecurringAccountId] = useState('');
  const [recurringDate, setRecurringDate] = useState(toDateKey(new Date()));
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setStorageReady(false);

      loadLocalDataSnapshot()
        .then((snapshot) => {
          if (!active) return;
          setAccounts(snapshot.accounts);
          setInvestments(snapshot.investments);
          setActivities(sortActivities(snapshot.investmentActivities));
          setStorageError('');
          setStorageReady(true);
        })
        .catch((error: unknown) => {
          console.error('Could not load investments:', error);
          if (active) {
            setStorageError('Could not load saved investments. Please try again.');
            setStorageReady(false);
          }
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const totalInvestmentValue = investments.reduce(
    (total, investment) => total + investment.currentValue,
    0
  );
  const selectedInvestment = investments.find(
    (investment) => investment.id === selectedInvestmentId
  );
  const selectedInvestmentActivities = selectedInvestment
    ? activities.filter((activity) => activity.investmentId === selectedInvestment.id)
    : [];
  const isMoneyMovement =
    activityAction === 'Contribution' || activityAction === 'Withdrawal';
  const bankAccounts = accounts.filter((item) => item.type === 'Bank');

  const resetForm = () => {
    setFormMode(null);
    setSelectedInvestmentId('');
    setActivityAction('Contribution');
    setName('');
    setCategory('Mutual Funds');
    setAmount('');
    setAccountId('');
    setRecurringEnabled(false);
    setRecurringAmount('');
    setRecurringFrequency('Monthly');
    setRecurringAccountId('');
    setRecurringDate(toDateKey(new Date()));
    setNote('');
    setFormError('');
  };

  const openCreateForm = () => {
    setName('');
    setCategory('Mutual Funds');
    setAmount('0');
    setRecurringEnabled(false);
    setRecurringAmount('');
    setRecurringFrequency('Monthly');
    setRecurringAccountId(accounts.find((item) => item.type === 'Bank')?.id || '');
    setRecurringDate(toDateKey(new Date()));
    setFormError('');
    setFormMode('create');
  };

  const openActivityForm = (
    investment: StoredInvestment,
    action: ActivityAction
  ) => {
    setSelectedInvestmentId(investment.id);
    setActivityAction(action);
    setAmount('');
    setAccountId(accounts.find((item) => item.type === 'Bank')?.id || '');
    setNote('');
    setFormError('');
    setFormMode('activity');
  };

  const saveInvestment = async () => {
    const trimmedName = name.trim();
    const openingValue = Number(amount);
    if (!trimmedName) {
      setFormError('Enter an investment name.');
      return;
    }
    if (!amount.trim() || !Number.isFinite(openingValue) || openingValue < 0) {
      setFormError('Enter a valid opening value (zero or more).');
      return;
    }
    const parsedRecurringAmount = Number(recurringAmount);
    const recurringAccount = accounts.find(
      (item) => item.id === recurringAccountId && item.type === 'Bank'
    );
    if (
      recurringEnabled &&
      (!recurringAmount.trim() ||
        !Number.isFinite(parsedRecurringAmount) ||
        parsedRecurringAmount <= 0)
    ) {
      setFormError('Enter a recurring contribution greater than zero.');
      return;
    }
    if (recurringEnabled && !recurringAccount) {
      setFormError('Choose the bank account used for this contribution.');
      return;
    }

    const now = new Date().toISOString();
    const contribution: StoredRecurringContribution | undefined =
      recurringEnabled && recurringAccount
        ? {
            amount: parsedRecurringAmount,
            accountId: recurringAccount.id,
            frequency: recurringFrequency,
            startDate: recurringDate,
            nextDueDate: recurringDate,
            enabled: true,
          }
        : undefined;
    const investment: StoredInvestment = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: trimmedName,
      category,
      currentValue: openingValue,
      createdAt: now,
      ...(contribution ? { recurringContribution: contribution } : {}),
    };
    setSaving(true);
    setFormError('');
    try {
      const savedData = await withSalaryProcessingPaused(async () => {
        const snapshot = await loadLocalDataSnapshot();
        const updatedInvestments = [...snapshot.investments, investment];
        const updatedActivities =
          openingValue > 0
            ? sortActivities([
                ...snapshot.investmentActivities,
                {
                  id: `${investment.id}-opening`,
                  investmentId: investment.id,
                  type: 'Opening value',
                  amount: openingValue,
                  currentValueAfter: openingValue,
                  note: 'Value when tracking started',
                  createdAt: now,
                },
              ])
            : snapshot.investmentActivities;
        await saveInvestmentLedger(
          snapshot.accounts,
          updatedInvestments,
          updatedActivities
        );
        return {
          accounts: snapshot.accounts,
          investments: updatedInvestments,
          activities: updatedActivities,
        };
      });
      setAccounts(savedData.accounts);
      setInvestments(savedData.investments);
      setActivities(savedData.activities);
      setFormMode(null);
    } catch (error: unknown) {
      console.error('Could not save investment:', error);
      setFormError(
        error instanceof Error
          ? error.message
          : 'Could not save this investment. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const markContributionPaid = async (investment: StoredInvestment) => {
    const schedule = investment.recurringContribution;
    if (!schedule?.enabled) return;
    const paidFrom = accounts.find(
      (item) => item.id === schedule.accountId && item.type === 'Bank'
    );
    if (!paidFrom) {
      setActionError(
        'The bank account for this contribution is unavailable. Edit the investment setup.'
      );
      return;
    }

    setSaving(true);
    setActionError('');
    try {
      const savedData = await withSalaryProcessingPaused(async () => {
        const snapshot = await loadLocalDataSnapshot();
        const balanceUpdate = applyInvestmentBalanceChange(
          snapshot.accounts,
          snapshot.investments,
          investment.id,
          'Contribution',
          schedule.amount,
          schedule.accountId
        );
        const activity: StoredInvestmentActivity = {
          id: `scheduled-contribution-${investment.id}-${schedule.nextDueDate}`,
          investmentId: investment.id,
          type: 'Contribution',
          amount: schedule.amount,
          currentValueAfter: balanceUpdate.currentValueAfter,
          accountId: paidFrom.id,
          accountName: `${paidFrom.name} · ${paidFrom.bankName || 'Bank'}`,
          note: `Scheduled ${schedule.frequency.toLowerCase()} contribution`,
          createdAt: new Date().toISOString(),
        };
        const nextDueDate = getNextOccurrenceDate(
          schedule.nextDueDate,
          schedule.frequency,
          schedule.startDate
        );
        const updatedInvestments = balanceUpdate.investments.map((item) =>
          item.id === investment.id
            ? {
                ...item,
                recurringContribution: {
                  ...schedule,
                  nextDueDate,
                  enabled: schedule.frequency === 'One time' ? false : true,
                },
              }
            : item
        );
        const updatedActivities = sortActivities([
          ...snapshot.investmentActivities,
          activity,
        ]);
        await saveInvestmentLedger(
          balanceUpdate.accounts,
          updatedInvestments,
          updatedActivities
        );
        return {
          accounts: balanceUpdate.accounts,
          investments: updatedInvestments,
          activities: updatedActivities,
        };
      });
      setAccounts(savedData.accounts);
      setInvestments(savedData.investments);
      setActivities(savedData.activities);
    } catch (error: unknown) {
      console.error('Could not record scheduled contribution:', error);
      setActionError(
        error instanceof Error
          ? error.message
          : 'Could not record this contribution. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleContributionReminder = async (investment: StoredInvestment) => {
    setSaving(true);
    setActionError('');
    try {
      const savedData = await withSalaryProcessingPaused(async () => {
        const snapshot = await loadLocalDataSnapshot();
        const updatedInvestments = snapshot.investments.map((item) =>
          item.id === investment.id && item.recurringContribution
            ? {
                ...item,
                recurringContribution: {
                  ...item.recurringContribution,
                  enabled: !item.recurringContribution.enabled,
                },
              }
            : item
        );
        await saveInvestmentLedger(
          snapshot.accounts,
          updatedInvestments,
          snapshot.investmentActivities
        );
        return updatedInvestments;
      });
      setInvestments(savedData);
    } catch (error: unknown) {
      console.error('Could not update contribution reminder:', error);
      setActionError('Could not update this contribution reminder. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const saveActivity = async () => {
    if (!selectedInvestment) {
      setFormError('This investment is no longer available. Reload and try again.');
      return;
    }

    const parsedAmount = Number(amount);
    if (
      !amount.trim() ||
      !Number.isFinite(parsedAmount) ||
      (activityAction === 'Value update' ? parsedAmount < 0 : parsedAmount <= 0)
    ) {
      setFormError(
        activityAction === 'Value update'
          ? 'Enter a valid current value (zero or more).'
          : 'Enter an amount greater than zero.'
      );
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const savedData = await withSalaryProcessingPaused(async () => {
        const snapshot = await loadLocalDataSnapshot();
        const balanceUpdate = applyInvestmentBalanceChange(
          snapshot.accounts,
          snapshot.investments,
          selectedInvestment.id,
          activityAction,
          parsedAmount,
          accountId
        );
        const activity: StoredInvestmentActivity = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          investmentId: balanceUpdate.investment.id,
          type: activityAction,
          amount: parsedAmount,
          currentValueAfter: balanceUpdate.currentValueAfter,
          ...(balanceUpdate.account
            ? {
                accountId: balanceUpdate.account.id,
                  accountName: `${balanceUpdate.account.name} · ${
                    balanceUpdate.account.bankName || 'Bank'
                  }`,
              }
            : {}),
          ...(note.trim() ? { note: note.trim() } : {}),
          createdAt: new Date().toISOString(),
        };
        const updatedActivities = sortActivities([
          ...snapshot.investmentActivities,
          activity,
        ]);
        await saveInvestmentLedger(
          balanceUpdate.accounts,
          balanceUpdate.investments,
          updatedActivities
        );
        return {
          accounts: balanceUpdate.accounts,
          investments: balanceUpdate.investments,
          activities: updatedActivities,
        };
      });
      setAccounts(savedData.accounts);
      setInvestments(savedData.investments);
      setActivities(savedData.activities);
      setFormMode(null);
    } catch (error: unknown) {
      console.error('Could not save investment activity:', error);
      setFormError(
        error instanceof Error
          ? error.message
          : 'Could not save this activity. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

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
              <Text style={styles.eyebrow}>ACCOUNTS</Text>
              <Text style={styles.title}>Investments</Text>
            </View>
            <Pressable
              onPress={openCreateForm}
              disabled={!storageReady}
              accessibilityRole="button"
              accessibilityLabel="Add investment"
              style={({ pressed }) => [
                styles.addButton,
                (pressed || !storageReady) && styles.buttonMuted,
              ]}
            >
              <Plus color="#FFFFFF" size={21} strokeWidth={2.4} />
            </Pressable>
          </Animated.View>

          <View style={styles.totalCard}>
            <View style={styles.totalHeader}>
              <View style={styles.totalIcon}>
                <ChartColumn color={Palette.leafDeep} size={20} strokeWidth={2} />
              </View>
              <View>
                <Text style={styles.totalLabel}>TOTAL INVESTED VALUE</Text>
                <Text style={styles.totalAmount}>
                  {formatAmount(totalInvestmentValue)}
                </Text>
              </View>
            </View>
            <Text style={styles.totalNote}>
              Included in your total balance. Investment values may not be immediately
              available to spend.
            </Text>
          </View>
          <Text style={styles.scheduleNotice}>
            Contribution schedules are reminders only. After you mark one paid, the app
            records it locally and updates the selected account balance; it never sends
            money to a bank.
          </Text>
          {actionError ? <Text style={styles.errorText}>{actionError}</Text> : null}

          {!storageReady ? (
            <Text style={styles.loadingText}>Loading saved investments…</Text>
          ) : storageError ? (
            <Text style={styles.errorText}>{storageError}</Text>
          ) : investments.length === 0 ? (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <ChartColumn color={Palette.leafDeep} size={22} />
              </View>
              <Text style={styles.emptyTitle}>No investments added yet</Text>
              <Text style={styles.emptyText}>
                Add mutual funds, PPF, RD, or other investments to track their values and
                activity.
              </Text>
              <Pressable onPress={openCreateForm} style={styles.primaryButton}>
                <Text style={styles.primaryButtonText}>Add your first investment</Text>
              </Pressable>
            </View>
          ) : (
            investments.map((investment, index) => {
              const investmentActivities = activities
                .filter((activity) => activity.investmentId === investment.id);
              const schedule = investment.recurringContribution;
              const scheduleIsDue =
                schedule?.enabled && schedule.nextDueDate <= todayDateKey();

              return (
                <Animated.View
                  key={investment.id}
                  entering={
                    reduceMotion ? undefined : FadeInDown.delay(index * 45).duration(260)
                  }
                  style={styles.investmentCard}
                >
                  <View style={styles.investmentHeader}>
                    <View style={styles.investmentIcon}>
                      <ChartColumn color={Palette.leafDeep} size={19} strokeWidth={2} />
                    </View>
                    <View style={styles.investmentCopy}>
                      <Text style={styles.investmentName}>{investment.name}</Text>
                      <Text style={styles.investmentCategory}>{investment.category}</Text>
                    </View>
                    <Text style={styles.investmentValue}>
                      {formatAmount(investment.currentValue)}
                    </Text>
                  </View>

                  {schedule ? (
                    <View style={styles.scheduleCard}>
                      <View style={styles.scheduleCopy}>
                        <Text style={styles.scheduleTitle}>
                          {formatAmount(schedule.amount)} · {formatFrequency(schedule.frequency)}
                        </Text>
                        <Text style={styles.scheduleDetail}>
                          {schedule.enabled
                            ? `${scheduleIsDue ? 'Reminder due' : 'Next reminder'}: ${formatDateKey(schedule.nextDueDate)}`
                            : schedule.frequency === 'One time'
                              ? 'One-time contribution recorded'
                              : 'Contribution reminder paused'}
                        </Text>
                        <Text style={styles.scheduleDetail}>
                          From {accounts.find((item) => item.id === schedule.accountId)?.name ?? 'unavailable bank account'}
                        </Text>
                      </View>
                      {schedule.enabled ? (
                        <Pressable
                          onPress={() => markContributionPaid(investment)}
                          disabled={saving}
                          accessibilityRole="button"
                          style={[styles.markPaidButton, saving && styles.buttonMuted]}
                        >
                          <Text style={styles.markPaidText}>
                            {saving ? 'Saving…' : 'Mark paid'}
                          </Text>
                        </Pressable>
                      ) : null}
                      {schedule.frequency !== 'One time' || schedule.enabled ? (
                        <Pressable
                          onPress={() => toggleContributionReminder(investment)}
                          disabled={saving}
                          style={styles.reminderToggle}
                        >
                          <Text style={styles.reminderToggleText}>
                            {schedule.enabled ? 'Pause' : 'Resume'}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => openActivityForm(investment, 'Contribution')}
                      style={styles.actionButton}
                    >
                      <ArrowDownLeft color={Palette.leafDeep} size={15} />
                      <Text style={styles.actionText}>Add money</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => openActivityForm(investment, 'Withdrawal')}
                      style={styles.actionButton}
                    >
                      <ArrowUpRight color={Palette.cherryDeep} size={15} />
                      <Text style={styles.actionText}>Withdraw</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => openActivityForm(investment, 'Value update')}
                      style={styles.actionButton}
                    >
                      <Pencil color={Palette.muted} size={14} />
                      <Text style={styles.actionText}>Update value</Text>
                    </Pressable>
                  </View>

                  {investmentActivities.length ? (
                    <View style={styles.activityList}>
                      {investmentActivities.map((activity) => (
                        <View key={activity.id} style={styles.activityRow}>
                          <View style={styles.activityCopy}>
                            <Text style={styles.activityTitle}>
                              {describeActivity(activity)}
                            </Text>
                            <Text style={styles.activityDate}>
                              {formatDate(activity.createdAt)}
                              {activity.accountName
                                ? ` · ${activity.type === 'Withdrawal' ? 'To' : 'From'} ${activity.accountName} bank account`
                                : ''}
                              {activity.note &&
                              activity.note !== 'Starting value' &&
                              activity.note !== 'Value when tracking started'
                                ? ` · ${activity.note}`
                                : ''}
                            </Text>
                          </View>
                          <Text style={styles.activityAmount}>
                            {activity.type === 'Value update'
                              ? formatAmount(activity.currentValueAfter)
                              : `${activity.type === 'Withdrawal' ? '−' : '+'}${formatAmount(activity.amount)}`}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.noActivity}>No investment activity recorded yet.</Text>
                  )}
                </Animated.View>
              );
            })
          )}

          <Text style={styles.footer}>PRIVATE BY DESIGN · SAVED ON THIS DEVICE</Text>
        </View>
      </ScrollView>

      <Modal
        visible={formMode !== null}
        transparent
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={resetForm}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {formMode === 'create' ? 'Add investment' : 'Investment activity'}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    {formMode === 'create'
                      ? 'Start tracking an investment'
                      : selectedInvestment?.name}
                  </Text>
                </View>
                <Pressable onPress={resetForm} disabled={saving} accessibilityRole="button">
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              {formMode === 'create' ? (
                <>
                  <Text style={styles.inputLabel}>Investment name</Text>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="e.g. Nifty 50 Index Fund"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    maxLength={70}
                  />
                  <Text style={styles.inputLabel}>Category</Text>
                  <View style={styles.choiceRow}>
                    {INVESTMENT_CATEGORIES.map((item) => (
                      <Pressable
                        key={item}
                        onPress={() => setCategory(item)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: category === item }}
                        style={[
                          styles.choice,
                          category === item && styles.choiceSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            category === item && styles.choiceTextSelected,
                          ]}
                        >
                          {item}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.inputLabel}>Current total value today (₹)</Text>
                  <TextInput
                    value={amount}
                    onChangeText={(value) => setAmount(value.replace(/[^\d.]/g, ''))}
                    placeholder="0"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    keyboardType="decimal-pad"
                  />
                  <Text style={styles.helpText}>
                    Enter what this investment is worth now. It does not create a new bank
                    transfer or change an account balance.
                  </Text>
                  <Pressable
                    onPress={() => setRecurringEnabled(!recurringEnabled)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: recurringEnabled }}
                    style={styles.scheduleToggle}
                  >
                    <View
                      style={[
                        styles.scheduleCheckbox,
                        recurringEnabled && styles.scheduleCheckboxSelected,
                      ]}
                    >
                      {recurringEnabled ? (
                        <Text style={styles.scheduleCheck}>✓</Text>
                      ) : null}
                    </View>
                    <Text style={styles.scheduleToggleText}>
                      Set a recurring contribution reminder
                    </Text>
                  </Pressable>
                  {recurringEnabled ? (
                    <>
                      <Text style={styles.inputLabel}>Contribution amount (₹)</Text>
                      <TextInput
                        value={recurringAmount}
                        onChangeText={(value) =>
                          setRecurringAmount(value.replace(/[^\d.]/g, ''))
                        }
                        placeholder="0"
                        placeholderTextColor={Palette.muted}
                        style={styles.input}
                        keyboardType="decimal-pad"
                      />
                      <Text style={styles.inputLabel}>Frequency</Text>
                      <View style={styles.choiceRow}>
                        {(['Weekly', 'Monthly', 'Yearly', 'One time'] as RecurrenceFrequency[]).map(
                          (frequency) => (
                            <Pressable
                              key={frequency}
                              onPress={() => setRecurringFrequency(frequency)}
                              accessibilityRole="button"
                              accessibilityState={{
                                selected: recurringFrequency === frequency,
                              }}
                              style={[
                                styles.choice,
                                recurringFrequency === frequency && styles.choiceSelected,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.choiceText,
                                  recurringFrequency === frequency &&
                                    styles.choiceTextSelected,
                                ]}
                              >
                                {formatFrequency(frequency)}
                              </Text>
                            </Pressable>
                          )
                        )}
                      </View>
                      <Text style={styles.inputLabel}>Paid from bank account</Text>
                      {bankAccounts.length ? (
                        <View style={styles.accountChoices}>
                          {bankAccounts.map((account) => (
                            <Pressable
                              key={account.id}
                              onPress={() => setRecurringAccountId(account.id)}
                              accessibilityRole="button"
                              accessibilityState={{
                                selected: recurringAccountId === account.id,
                              }}
                              style={[
                                styles.accountChoice,
                                recurringAccountId === account.id &&
                                  styles.accountChoiceSelected,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.accountChoiceText,
                                  recurringAccountId === account.id &&
                                    styles.accountChoiceTextSelected,
                                ]}
                              >
                                {account.name} · {account.bankName || 'Bank'}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : (
                        <Text style={styles.helpText}>
                          Add a bank account in Accounts to set a contribution reminder.
                        </Text>
                      )}
                      <DatePicker
                        label="First reminder date"
                        value={recurringDate}
                        onChange={setRecurringDate}
                        minimumDate={toDateKey(new Date())}
                      />
                    </>
                  ) : null}
                </>
              ) : (
                <>
                  <Text style={styles.inputLabel}>Activity type</Text>
                  <View style={styles.choiceRow}>
                    {ACTIVITY_ACTIONS.map((item) => (
                      <Pressable
                        key={item}
                        onPress={() => {
                          setActivityAction(item);
                          setAmount('');
                          setFormError('');
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: activityAction === item }}
                        style={[
                          styles.choice,
                          activityAction === item && styles.choiceSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            activityAction === item && styles.choiceTextSelected,
                          ]}
                        >
                          {item}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.inputLabel}>
                    {activityAction === 'Value update'
                      ? 'New current value (₹)'
                      : `${activityAction} amount (₹)`}
                  </Text>
                  <TextInput
                    value={amount}
                    onChangeText={(value) => setAmount(value.replace(/[^\d.]/g, ''))}
                    placeholder={
                      activityAction === 'Value update'
                        ? String(selectedInvestment?.currentValue ?? 0)
                        : '0'
                    }
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    keyboardType="decimal-pad"
                  />
                  {isMoneyMovement ? (
                    <>
                      <Text style={styles.inputLabel}>
                        {activityAction === 'Contribution'
                          ? 'Paid from'
                          : 'Deposit to'}
                      </Text>
                      {bankAccounts.length ? (
                        <View style={styles.accountChoices}>
                          {bankAccounts.map((account) => (
                            <Pressable
                              key={account.id}
                              onPress={() => setAccountId(account.id)}
                              accessibilityRole="button"
                              accessibilityState={{ selected: accountId === account.id }}
                              style={[
                                styles.accountChoice,
                                accountId === account.id && styles.accountChoiceSelected,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.accountChoiceText,
                                  accountId === account.id &&
                                    styles.accountChoiceTextSelected,
                                ]}
                              >
                                {account.name} · {formatAmount(account.balance)}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : (
                        <Text style={styles.helpText}>
                          Add a bank account before recording this movement.
                        </Text>
                      )}
                    </>
                  ) : (
                    <Text style={styles.helpText}>
                      Record the latest value without changing a money-account balance.
                    </Text>
                  )}
                </>
              )}

              {formMode === 'activity' ? (
                <>
                  <Text style={styles.inputLabel}>Note (optional)</Text>
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    placeholder="Add a short note"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    maxLength={100}
                  />
                </>
              ) : null}

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}
              <Pressable
                onPress={formMode === 'create' ? saveInvestment : saveActivity}
                disabled={saving || !storageReady}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.primaryButton,
                  (pressed || saving || !storageReady) && styles.buttonMuted,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {saving
                    ? 'Saving…'
                    : formMode === 'create'
                      ? 'Save investment'
                      : 'Save activity'}
                </Text>
              </Pressable>
              <Pressable
                onPress={resetForm}
                disabled={saving}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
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
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: Palette.leafDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonMuted: {
    opacity: 0.6,
  },
  totalCard: {
    backgroundColor: '#E8EEE2',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#D7E0D1',
    marginBottom: 18,
  },
  totalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  totalIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#D5E2CE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  totalLabel: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  totalAmount: {
    color: Palette.ink,
    fontSize: 24,
    fontWeight: '700',
    marginTop: 4,
  },
  totalNote: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 15,
  },
  scheduleNotice: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginHorizontal: 2,
    marginBottom: 16,
  },
  loadingText: {
    color: Palette.muted,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 28,
  },
  errorText: {
    color: Palette.cherryDeep,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
  },
  emptyCard: {
    backgroundColor: Palette.paperCard,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: Palette.line,
    alignItems: 'center',
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: Palette.leafLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: Palette.ink,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyText: {
    color: Palette.muted,
    fontSize: 11,
    lineHeight: 17,
    textAlign: 'center',
    marginTop: 7,
    marginBottom: 16,
  },
  investmentCard: {
    backgroundColor: Palette.paperCard,
    borderRadius: 19,
    padding: 16,
    borderWidth: 1,
    borderColor: Palette.line,
    marginBottom: 14,
  },
  investmentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  investmentIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: Palette.leafLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  investmentCopy: {
    flex: 1,
  },
  investmentName: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  investmentCategory: {
    color: Palette.muted,
    fontSize: 10,
    marginTop: 4,
  },
  investmentValue: {
    color: Palette.ink,
    fontSize: 14,
    fontWeight: '700',
  },
  scheduleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F6E7C8',
    borderRadius: 13,
    padding: 11,
    marginTop: 13,
  },
  scheduleCopy: {
    flex: 1,
  },
  scheduleTitle: {
    color: Palette.ink,
    fontSize: 10,
    fontWeight: '700',
  },
  scheduleDetail: {
    color: Palette.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 3,
  },
  markPaidButton: {
    minHeight: 34,
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: Palette.leafDeep,
    paddingHorizontal: 10,
  },
  markPaidText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  reminderToggle: {
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  reminderToggleText: {
    color: Palette.cherryDeep,
    fontSize: 9,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 15,
    marginBottom: 13,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Palette.paperInset,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 8,
  },
  actionText: {
    color: Palette.ink,
    fontSize: 9,
    fontWeight: '600',
  },
  activityList: {
    borderTopWidth: 1,
    borderTopColor: Palette.line,
    paddingTop: 6,
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1E8DB',
  },
  activityCopy: {
    flex: 1,
  },
  activityTitle: {
    color: Palette.ink,
    fontSize: 10,
    fontWeight: '600',
  },
  activityDate: {
    color: Palette.muted,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 3,
  },
  activityAmount: {
    color: Palette.ink,
    fontSize: 10,
    fontWeight: '700',
  },
  noActivity: {
    color: Palette.muted,
    fontSize: 10,
    borderTopWidth: 1,
    borderTopColor: Palette.line,
    paddingTop: 12,
  },
  footer: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
    textAlign: 'center',
    marginTop: 22,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(25, 20, 19, 0.52)',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    maxHeight: '90%',
    alignSelf: 'center',
    backgroundColor: Palette.paperCard,
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: Palette.line,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  modalTitle: {
    color: Palette.ink,
    fontSize: 19,
    fontWeight: '700',
  },
  modalSubtitle: {
    color: Palette.muted,
    fontSize: 10,
    marginTop: 4,
  },
  closeButton: {
    color: Palette.muted,
    fontSize: 18,
    padding: 3,
  },
  inputLabel: {
    color: Palette.ink,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 13,
    marginBottom: 7,
  },
  input: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    color: Palette.ink,
    fontSize: 12,
    backgroundColor: '#FFFEFA',
  },
  choiceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  choice: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: Palette.paperCard,
  },
  choiceSelected: {
    backgroundColor: Palette.leafLight,
    borderColor: Palette.leaf,
  },
  choiceText: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '600',
  },
  choiceTextSelected: {
    color: Palette.leafDeep,
  },
  accountChoices: {
    gap: 7,
  },
  accountChoice: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  accountChoiceSelected: {
    borderColor: Palette.leaf,
    backgroundColor: Palette.leafLight,
  },
  accountChoiceText: {
    color: Palette.muted,
    fontSize: 10,
  },
  accountChoiceTextSelected: {
    color: Palette.leafDeep,
    fontWeight: '700',
  },
  helpText: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 6,
  },
  scheduleToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginTop: 15,
  },
  scheduleCheckbox: {
    width: 19,
    height: 19,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleCheckboxSelected: {
    backgroundColor: Palette.leafDeep,
    borderColor: Palette.leafDeep,
  },
  scheduleCheck: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  scheduleToggleText: {
    color: Palette.ink,
    fontSize: 10,
    fontWeight: '600',
  },
  primaryButton: {
    minHeight: 45,
    borderRadius: 12,
    backgroundColor: Palette.leafDeep,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 17,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  cancelButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  cancelText: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '700',
  },
});
