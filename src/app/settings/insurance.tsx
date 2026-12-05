import { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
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
import {
  ArrowLeft,
  Plus,
  ShieldCheck,
} from 'lucide-react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { DatePicker, formatDateKey, toDateKey } from '@/components/date-picker';
import { Palette } from '@/constants/theme';
import {
  loadLocalDataSnapshot,
  saveInsuranceLedger,
  saveInsurancePolicies,
  type PremiumFrequency,
  type StoredAccount,
  type StoredInsurancePolicy,
  type StoredTransaction,
} from '@/lib/account-storage';
import { getNextOccurrenceDate, todayDateKey } from '@/lib/recurrence';
import { withSalaryProcessingPaused } from '@/lib/salary-schedule';

const FREQUENCIES: PremiumFrequency[] = ['Weekly', 'Monthly', 'Yearly'];

function formatAmount(amount: number) {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function sortTransactions(items: StoredTransaction[]) {
  return [...items].sort(
    (first, second) =>
      new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
  );
}

export default function InsuranceSettingsScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);
  const [policies, setPolicies] = useState<StoredInsurancePolicy[]>([]);
  const [transactions, setTransactions] = useState<StoredTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<PremiumFrequency>('Monthly');
  const [accountId, setAccountId] = useState('');
  const [paymentDate, setPaymentDate] = useState(toDateKey(new Date()));
  const [paidBy, setPaidBy] = useState('');
  const [confirmingPolicyId, setConfirmingPolicyId] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      loadLocalDataSnapshot()
        .then((snapshot) => {
          if (!active) return;
          setAccounts(snapshot.accounts);
          setPolicies(snapshot.insurancePolicies);
          setTransactions(snapshot.transactions);
          setError('');
        })
        .catch((loadError: unknown) => {
          console.error('Could not load insurance settings:', loadError);
          if (active) setError('Could not load saved insurance. Please try again.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const bankAccounts = accounts.filter((account) => account.type === 'Bank');

  const resetForm = () => {
    setFormVisible(false);
    setEditingId('');
    setName('');
    setAmount('');
    setFrequency('Monthly');
    setAccountId(bankAccounts[0]?.id || '');
    setPaymentDate(toDateKey(new Date()));
    setPaidBy('');
    setError('');
  };

  const startNewPolicy = () => {
    resetForm();
    setFormVisible(true);
  };

  const editPolicy = (policy: StoredInsurancePolicy) => {
    setEditingId(policy.id);
    setName(policy.name);
    setAmount(String(policy.amount));
    setFrequency(policy.frequency);
    setAccountId(policy.accountId);
    setPaymentDate(policy.nextDueDate);
    setPaidBy(policy.paidBy ?? '');
    setError('');
    setFormVisible(true);
  };

  const savePolicy = async () => {
    const trimmedName = name.trim();
    const parsedAmount = Number(amount);
    const account = bankAccounts.find((item) => item.id === accountId);
    if (!trimmedName) {
      setError('Enter an insurance or policy name.');
      return;
    }
    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a premium amount greater than zero.');
      return;
    }
    if (!account) {
      setError('Choose the bank account used to pay this premium.');
      return;
    }

    const existing = policies.find((policy) => policy.id === editingId);
    const policy: StoredInsurancePolicy = {
      id: existing?.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: trimmedName,
      amount: parsedAmount,
      frequency,
      accountId: account.id,
      startDate: paymentDate,
      nextDueDate: paymentDate,
      ...(paidBy.trim() ? { paidBy: paidBy.trim() } : {}),
      enabled: existing?.enabled ?? true,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    const updatedPolicies = existing
      ? policies.map((item) => (item.id === existing.id ? policy : item))
      : [...policies, policy];

    setSaving(true);
    setError('');
    try {
      await saveInsurancePolicies(updatedPolicies);
      setPolicies(updatedPolicies);
      resetForm();
    } catch (saveError: unknown) {
      console.error('Could not save insurance policy:', saveError);
      setError('Could not save this policy. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const markPremiumPaid = (policy: StoredInsurancePolicy) => {
    const nextAccount = accounts.find(
      (item) => item.id === policy.accountId && item.type === 'Bank'
    );
    if (!nextAccount) {
      setError('The bank account for this policy is unavailable. Edit the policy first.');
      return;
    }
    if (nextAccount.balance < policy.amount) {
      setError(
        'That bank account does not have enough recorded balance. Update its balance before marking this premium paid.'
      );
      return;
    }

    if (confirmingPolicyId !== policy.id) {
      setConfirmingPolicyId(policy.id);
      return;
    }

    setConfirmingPolicyId('');
    void savePremiumPayment(policy, nextAccount);
  };

  const savePremiumPayment = async (
    policy: StoredInsurancePolicy,
    account: StoredAccount
  ) => {
    const paymentId = `insurance-${policy.id}-${policy.nextDueDate}`;
    if (transactions.some((transaction) => transaction.id === paymentId)) {
      setError('This premium reminder has already been recorded as paid.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const savedData = await withSalaryProcessingPaused(async () => {
        const snapshot = await loadLocalDataSnapshot();
        const currentPolicy = snapshot.insurancePolicies.find(
          (item) => item.id === policy.id
        );
        const currentAccount = snapshot.accounts.find(
          (item) => item.id === account.id
        );
        if (!currentPolicy || !currentAccount) {
          throw new Error('This policy or bank account is no longer available.');
        }
        if (snapshot.transactions.some((item) => item.id === paymentId)) {
          throw new Error('This premium reminder has already been recorded as paid.');
        }
        if (currentAccount.balance < currentPolicy.amount) {
          throw new Error(
            'That bank account no longer has enough recorded balance to pay this premium.'
          );
        }

        const payment: StoredTransaction = {
          id: paymentId,
          type: 'Expense',
          amount: currentPolicy.amount,
          description: `Insurance premium - ${currentPolicy.name}`,
          paymentMethod: 'Bank transfer',
          paymentMethodDetail: 'Insurance',
          accountId: currentAccount.id,
          accountName: `${currentAccount.name} · ${currentAccount.bankName || 'Bank'}`,
          ...(currentPolicy.paidBy
            ? { reason: `Paid by ${currentPolicy.paidBy}` }
            : {}),
          createdAt: new Date().toISOString(),
        };
        const updatedAccounts = snapshot.accounts.map((item) =>
          item.id === currentAccount.id
            ? { ...item, balance: item.balance - currentPolicy.amount }
            : item
        );
        const updatedTransactions = sortTransactions([
          ...snapshot.transactions,
          payment,
        ]);
        const updatedPolicies = snapshot.insurancePolicies.map((item) =>
          item.id === currentPolicy.id
            ? {
                ...item,
                nextDueDate: getNextOccurrenceDate(
                  item.nextDueDate,
                  item.frequency,
                  item.startDate
                ),
                enabled: true,
              }
            : item
        );
        await saveInsuranceLedger(
          updatedAccounts,
          updatedTransactions,
          updatedPolicies
        );
        return {
          accounts: updatedAccounts,
          transactions: updatedTransactions,
          policies: updatedPolicies,
        };
      });
      setAccounts(savedData.accounts);
      setTransactions(savedData.transactions);
      setPolicies(savedData.policies);
    } catch (saveError: unknown) {
      console.error('Could not record insurance payment:', saveError);
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Could not record this premium. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const togglePolicy = async (policy: StoredInsurancePolicy) => {
    const updatedPolicies = policies.map((item) =>
      item.id === policy.id ? { ...item, enabled: !item.enabled } : item
    );
    setError('');
    try {
      await saveInsurancePolicies(updatedPolicies);
      setPolicies(updatedPolicies);
    } catch (saveError: unknown) {
      console.error('Could not update insurance reminder:', saveError);
      setError('Could not update this insurance reminder. Please try again.');
    }
  };

  const formatFrequency = (value: PremiumFrequency) => value.toLowerCase();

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
              <Text style={styles.eyebrow}>MONEY SETTINGS</Text>
              <Text style={styles.title}>Insurance</Text>
            </View>
            <Pressable
              onPress={startNewPolicy}
              disabled={!bankAccounts.length}
              accessibilityRole="button"
              accessibilityLabel="Add insurance policy"
              style={[styles.addButton, !bankAccounts.length && styles.disabledButton]}
            >
              <Plus color="#FFFFFF" size={20} strokeWidth={2.4} />
            </Pressable>
          </Animated.View>

          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>Reminders, not payments</Text>
            <Text style={styles.noticeText}>
              Choose a bank account and next due date. When you tap “Mark paid”, the app
              records the premium as an expense and updates its local balance. It never
              pays the insurer or reads salary/bank activity.
            </Text>
          </View>

          {error && !formVisible ? <Text style={styles.errorText}>{error}</Text> : null}
          {loading ? (
            <Text style={styles.emptyText}>Loading insurance settings…</Text>
          ) : policies.length ? (
            <View style={styles.policyList}>
              {policies.map((policy, index) => {
                const bank = accounts.find((item) => item.id === policy.accountId);
                const isDue = policy.nextDueDate <= todayDateKey();
                const lastPayment = transactions
                  .filter((item) => item.id.startsWith(`insurance-${policy.id}-`))
                  .sort(
                    (first, second) =>
                      new Date(second.createdAt).getTime() -
                      new Date(first.createdAt).getTime()
                  )[0];
                return (
                  <Animated.View
                    key={policy.id}
                    entering={
                      reduceMotion ? undefined : FadeInDown.delay(index * 45).duration(260)
                    }
                    style={styles.policyCard}
                  >
                    <View style={styles.policyHeader}>
                      <View style={styles.policyIcon}>
                        <ShieldCheck color={Palette.leafDeep} size={19} />
                      </View>
                      <View style={styles.policyCopy}>
                        <Text style={styles.policyName}>{policy.name}</Text>
                        <Text style={styles.policyAmount}>
                          {formatAmount(policy.amount)} · {formatFrequency(policy.frequency)}
                        </Text>
                      </View>
                      <Text style={styles.statusText}>
                        {policy.enabled ? 'ACTIVE' : 'PAUSED'}
                      </Text>
                    </View>
                    <Text style={styles.policyDetail}>
                      Paid from {bank ? `${bank.name} · ${bank.bankName || 'Bank'}` : 'Bank unavailable'}
                    </Text>
                    {policy.paidBy ? (
                      <Text style={styles.policyDetail}>Payer: {policy.paidBy}</Text>
                    ) : null}
                    <Text style={styles.policyDetail}>
                      {policy.enabled
                        ? `${isDue ? 'Due' : 'Next due'}: ${formatDateKey(policy.nextDueDate)}`
                        : 'Payment reminder is paused'}
                    </Text>
                    {lastPayment ? (
                      <Text style={styles.policyDetail}>
                        Last recorded payment: {formatDateKey(toDateKey(new Date(lastPayment.createdAt)))}
                      </Text>
                    ) : null}
                    <View style={styles.policyActions}>
                      {policy.enabled ? (
                        <>
                          <Pressable
                            onPress={() => markPremiumPaid(policy)}
                            disabled={saving}
                            style={[styles.primaryButton, saving && styles.disabledButton]}
                          >
                            <Text style={styles.primaryButtonText}>
                              {saving
                                ? 'Saving…'
                                : confirmingPolicyId === policy.id
                                  ? 'Confirm paid'
                                  : 'Mark paid'}
                            </Text>
                          </Pressable>
                          {confirmingPolicyId === policy.id ? (
                            <>
                              <Text style={styles.confirmText}>
                                This records a local expense and updates the account only.
                              </Text>
                              <Pressable
                                onPress={() => setConfirmingPolicyId('')}
                                style={styles.textButton}
                              >
                                <Text style={styles.textButtonText}>Cancel</Text>
                              </Pressable>
                            </>
                          ) : null}
                        </>
                      ) : null}
                      <Pressable
                        onPress={() => editPolicy(policy)}
                        style={styles.textButton}
                      >
                        <Text style={styles.textButtonText}>Edit</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => togglePolicy(policy)}
                        style={styles.textButton}
                      >
                        <Text style={styles.textButtonText}>
                          {policy.enabled ? 'Pause' : 'Resume'}
                        </Text>
                      </Pressable>
                    </View>
                  </Animated.View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <View style={styles.emptyIcon}>
                <ShieldCheck color={Palette.leafDeep} size={23} />
              </View>
              <Text style={styles.emptyTitle}>No insurance added</Text>
              <Text style={styles.emptyText}>
                Track each policy name, premium, frequency, payer, bank account, and next
                payment date.
              </Text>
              {bankAccounts.length ? (
                <Pressable onPress={startNewPolicy} style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Add insurance</Text>
                </Pressable>
              ) : (
                <Text style={styles.emptyText}>
                  Add a bank account first to link premium reminders to an account.
                </Text>
              )}
            </View>
          )}

          <Text style={styles.footer}>PRIVATE BY DESIGN · SAVED ON THIS DEVICE</Text>
        </View>
      </ScrollView>

      <Modal
        visible={formVisible}
        transparent
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={resetForm}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>
                    {editingId ? 'Edit insurance' : 'Add insurance'}
                  </Text>
                  <Text style={styles.modalSubtitle}>
                    Set up a premium reminder
                  </Text>
                </View>
                <Pressable onPress={resetForm} disabled={saving}>
                  <Text style={styles.closeButton}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.inputLabel}>Insurance or policy name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="e.g. Health insurance"
                placeholderTextColor={Palette.muted}
                style={styles.input}
                maxLength={70}
              />
              <Text style={styles.inputLabel}>Premium amount (₹)</Text>
              <TextInput
                value={amount}
                onChangeText={(value) => setAmount(value.replace(/[^\d.]/g, ''))}
                placeholder="0"
                placeholderTextColor={Palette.muted}
                style={styles.input}
                keyboardType="decimal-pad"
              />
              <Text style={styles.inputLabel}>Payment frequency</Text>
              <View style={styles.choiceRow}>
                {FREQUENCIES.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setFrequency(item)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: frequency === item }}
                    style={[styles.choice, frequency === item && styles.choiceSelected]}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        frequency === item && styles.choiceTextSelected,
                      ]}
                    >
                      {item}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.inputLabel}>Paid from bank account</Text>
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
                        accountId === account.id && styles.accountChoiceTextSelected,
                      ]}
                    >
                      {account.name} · {account.bankName || 'Bank'}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.inputLabel}>Who pays? (optional)</Text>
              <TextInput
                value={paidBy}
                onChangeText={setPaidBy}
                placeholder="e.g. Self, spouse, or family member"
                placeholderTextColor={Palette.muted}
                style={styles.input}
                maxLength={60}
              />
              <DatePicker
                label="Next payment date"
                value={paymentDate}
                onChange={setPaymentDate}
                minimumDate={editingId ? undefined : toDateKey(new Date())}
              />
              <Text style={styles.helpText}>
                The reminder repeats from this date. Select the real payment date from
                the calendar.
              </Text>

              {error && formVisible ? <Text style={styles.errorText}>{error}</Text> : null}
              <Pressable
                onPress={savePolicy}
                disabled={saving || !bankAccounts.length}
                style={[
                  styles.primaryButton,
                  (saving || !bankAccounts.length) && styles.disabledButton,
                ]}
              >
                <Text style={styles.primaryButtonText}>
                  {saving ? 'Saving…' : 'Save reminder'}
                </Text>
              </Pressable>
              <Pressable onPress={resetForm} disabled={saving} style={styles.cancelButton}>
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
  screen: { flex: 1, backgroundColor: Palette.paper },
  paperTexture: { opacity: 0.65 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 42 },
  container: { width: '100%', maxWidth: 760, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 22 },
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
  headerCopy: { flex: 1 },
  eyebrow: {
    color: Palette.leaf,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.6,
    marginBottom: 4,
  },
  title: { color: Palette.ink, fontSize: 27, fontWeight: '700', fontFamily: 'serif' },
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: Palette.leafDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: { opacity: 0.55 },
  noticeCard: {
    backgroundColor: '#F6E7C8',
    borderWidth: 1,
    borderColor: '#EBD8AE',
    borderRadius: 17,
    padding: 16,
    marginBottom: 20,
  },
  noticeTitle: { color: Palette.ink, fontSize: 12, fontWeight: '700', marginBottom: 5 },
  noticeText: { color: Palette.muted, fontSize: 11, lineHeight: 17 },
  policyList: { gap: 12 },
  policyCard: {
    backgroundColor: Palette.paperCard,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 19,
    padding: 16,
  },
  policyHeader: { flexDirection: 'row', alignItems: 'center', gap: 11, marginBottom: 10 },
  policyIcon: {
    width: 39,
    height: 39,
    borderRadius: 14,
    backgroundColor: '#E8EFE1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  policyCopy: { flex: 1 },
  policyName: { color: Palette.ink, fontSize: 13, fontWeight: '700' },
  policyAmount: { color: Palette.leafDeep, fontSize: 11, fontWeight: '700', marginTop: 3 },
  statusText: { color: Palette.leafDeep, fontSize: 8, fontWeight: '700', letterSpacing: 0.6 },
  policyDetail: { color: Palette.muted, fontSize: 10, lineHeight: 16 },
  policyActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 14,
    marginTop: 12,
    paddingTop: 11,
    borderTopWidth: 1,
    borderTopColor: Palette.line,
  },
  primaryButton: {
    minHeight: 38,
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: Palette.leafDeep,
    paddingHorizontal: 13,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  confirmText: { color: Palette.muted, fontSize: 9, lineHeight: 14, maxWidth: 180 },
  textButton: { paddingVertical: 8 },
  textButtonText: { color: Palette.cherryDeep, fontSize: 10, fontWeight: '700' },
  emptyCard: {
    backgroundColor: Palette.paperCard,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 19,
    padding: 20,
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
  emptyTitle: { color: Palette.ink, fontSize: 14, fontWeight: '700', marginBottom: 6 },
  emptyText: { color: Palette.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  footer: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 30,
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
  modalTitle: { color: Palette.ink, fontSize: 19, fontWeight: '700' },
  modalSubtitle: { color: Palette.muted, fontSize: 10, marginTop: 4 },
  closeButton: { color: Palette.muted, fontSize: 18, padding: 3 },
  inputLabel: {
    color: Palette.ink,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 13,
    marginBottom: 7,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 11,
    paddingHorizontal: 12,
    color: Palette.ink,
    fontSize: 12,
    backgroundColor: '#FFFEFA',
  },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  choice: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: Palette.paperCard,
  },
  choiceSelected: { backgroundColor: Palette.leafLight, borderColor: Palette.leaf },
  choiceText: { color: Palette.muted, fontSize: 9, fontWeight: '600' },
  choiceTextSelected: { color: Palette.leafDeep },
  accountChoices: { gap: 7 },
  accountChoice: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  accountChoiceSelected: { borderColor: Palette.leaf, backgroundColor: Palette.leafLight },
  accountChoiceText: { color: Palette.muted, fontSize: 10 },
  accountChoiceTextSelected: { color: Palette.leafDeep, fontWeight: '700' },
  helpText: { color: Palette.muted, fontSize: 10, lineHeight: 15, marginTop: 6 },
  errorText: { color: Palette.cherryDeep, fontSize: 11, lineHeight: 16, marginTop: 10 },
  cancelButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  cancelText: { color: Palette.muted, fontSize: 11, fontWeight: '700' },
});
