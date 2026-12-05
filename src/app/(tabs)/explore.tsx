import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartColumn,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
} from 'lucide-react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import CurrentDate from '@/components/current-date';
import { Palette } from '@/constants/theme';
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
  useWindowDimensions,
} from 'react-native';
import {
  loadAccounts,
  loadTransactions,
  saveTransactionAndAccounts,
  type StoredAccount,
  type StoredTransaction,
} from '@/lib/account-storage';
import { processDueSalaryPlans } from '@/lib/salary-schedule';
import {
  getLoanRepaymentTotal,
  getOutstandingLoans,
  getRepayableLoans,
  reconcileAccountBalances,
} from '@/lib/transaction-accounting';

type TransactionType = StoredTransaction['type'];
type PaymentMethod = StoredTransaction['paymentMethod'];

const PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Debit card',
  'Credit card',
  'Cash',
  'Bank transfer',
  'Other',
];

const TRANSACTION_TYPES: TransactionType[] = [
  'Expense',
  'Income',
  'Lent',
  'Repayment',
];

function formatAmount(amount: number) {
  return `₹${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

function formatDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseDateInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date.toISOString();
}

function isIncomingTransaction(transaction: StoredTransaction) {
  return transaction.type === 'Income' || transaction.type === 'Repayment';
}

function paymentMethodRequiresBankAccount(method: PaymentMethod) {
  return (
    method === 'UPI' ||
    method === 'Debit card' ||
    method === 'Credit card' ||
    method === 'Bank transfer'
  );
}

function getPaymentLabel(transaction: StoredTransaction) {
  return transaction.paymentMethod === 'Other'
    ? transaction.paymentMethodDetail || 'Other'
    : transaction.paymentMethod;
}

function sortTransactions(items: StoredTransaction[]) {
  return [...items].sort(
    (first, second) =>
      new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
  );
}

export default function ActivityScreen() {
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [accounts, setAccounts] = useState<StoredAccount[]>([]);
  const [transactions, setTransactions] = useState<StoredTransaction[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<StoredTransaction | null>(null);
  const [editingId, setEditingId] = useState('');
  const [transactionType, setTransactionType] = useState<TransactionType>('Expense');
  const [description, setDescription] = useState('');
  const [personName, setPersonName] = useState('');
  const [reason, setReason] = useState('');
  const [selectedLoanId, setSelectedLoanId] = useState('');
  const [amount, setAmount] = useState('');
  const [transactionDate, setTransactionDate] = useState(
    formatDateInput(new Date())
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [otherMethod, setOtherMethod] = useState('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const visibleTransactions = useMemo(
    () => transactions.filter((transaction) => !transaction.voided),
    [transactions]
  );
  const outstandingLoans = useMemo(
    () => getOutstandingLoans(visibleTransactions),
    [visibleTransactions]
  );
  const editingTransaction = visibleTransactions.find(
    (transaction) => transaction.id === editingId
  );
  const repaymentOptions = useMemo(
    () => getRepayableLoans(visibleTransactions, editingTransaction),
    [visibleTransactions, editingTransaction]
  );
  const repaymentLoan = repaymentOptions.find(
    (item) => item.loan.id === selectedLoanId
  );
  const totalOutstanding = outstandingLoans.reduce(
    (total, item) => total + item.outstanding,
    0
  );
  const requiresBankAccount = paymentMethodRequiresBankAccount(paymentMethod);
  const selectableAccounts = requiresBankAccount
    ? accounts.filter((account) => account.type === 'Bank')
    : [];

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let salaryProcessingFailed = false;
      setStorageReady(false);

      processDueSalaryPlans()
        .catch((error: unknown) => {
          salaryProcessingFailed = true;
          console.error('Could not process scheduled salary entries:', error);
        })
        .then(() => Promise.all([loadAccounts(), loadTransactions()]))
        .then(([savedAccounts, savedTransactions]) => {
          if (!active) return;
          setAccounts(savedAccounts);
          setTransactions(sortTransactions(savedTransactions));
          setStorageError(
            salaryProcessingFailed
              ? 'A scheduled salary could not be added. Check Salary settings.'
              : ''
          );
          setStorageReady(true);
        })
        .catch((error: unknown) => {
          console.error('Could not load activity data:', error);
          if (active) {
            setStorageError('Could not load saved data. Adding transactions is disabled.');
            setStorageReady(false);
          }
        });

      return () => {
        active = false;
      };
    }, [])
  );

  const openAddTransaction = (
    type: TransactionType = 'Expense',
    loanId = ''
  ) => {
    setEditingId('');
    setTransactionType(type);
    setDescription('');
    setPersonName('');
    setReason('');
    setSelectedLoanId(loanId);
    setAmount('');
    setTransactionDate(formatDateInput(new Date()));
    setPaymentMethod('UPI');
    setOtherMethod('');
    setSelectedAccountId('');
    setFormError('');
    setActionNotice('');
    setModalVisible(true);
  };

  const openEditTransaction = (transaction: StoredTransaction) => {
    setEditingId(transaction.id);
    setTransactionType(transaction.type);
    setDescription(transaction.description);
    setPersonName(transaction.personName || '');
    setReason(transaction.reason || '');
    setSelectedLoanId(transaction.loanId || '');
    setAmount(String(transaction.amount));
    setTransactionDate(formatDateInput(new Date(transaction.createdAt)));
    setPaymentMethod(transaction.paymentMethod);
    setOtherMethod(transaction.paymentMethodDetail || '');
    setSelectedAccountId(
      paymentMethodRequiresBankAccount(transaction.paymentMethod)
        ? transaction.accountId || ''
        : ''
    );
    setFormError('');
    setActionNotice('');
    setModalVisible(true);
  };

  const saveTransaction = async () => {
    if (editingId && !editingTransaction) {
      setFormError('This entry is no longer available. Reload Activity and try again.');
      return;
    }

    const parsedAmount = Number(amount);
    const trimmedDescription = description.trim();
    const trimmedPersonName = personName.trim();
    const trimmedReason = reason.trim();
    const trimmedOtherMethod = otherMethod.trim();
    const storedDate = parseDateInput(transactionDate);

    if (!storedDate) {
      setFormError('Enter a valid date in YYYY-MM-DD format.');
      return;
    }

    if (
      (transactionType === 'Expense' || transactionType === 'Income') &&
      !trimmedDescription
    ) {
      setFormError('Add a short description for this transaction.');
      return;
    }

    if (
      transactionType === 'Lent' &&
      editingTransaction &&
      parsedAmount < getLoanRepaymentTotal(visibleTransactions, editingTransaction.id)
    ) {
      setFormError('The amount cannot be less than the repayments already received.');
      return;
    }

    if (transactionType === 'Lent' && !trimmedPersonName) {
      setFormError('Enter the name of the person you lent money to.');
      return;
    }

    if (transactionType === 'Lent' && !trimmedReason) {
      setFormError('Add a reason for lending this money.');
      return;
    }

    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter an amount greater than zero.');
      return;
    }

    if (transactionType === 'Repayment' && !repaymentLoan) {
      setFormError('Choose an outstanding loan to record this repayment.');
      return;
    }

    if (
      transactionType === 'Repayment' &&
      repaymentLoan &&
      parsedAmount > repaymentLoan.outstanding
    ) {
      setFormError(
        `This repayment is more than the remaining ${formatAmount(repaymentLoan.outstanding)}.`
      );
      return;
    }

    if (paymentMethod === 'Other' && !trimmedOtherMethod) {
      setFormError('Enter the payment method for Other.');
      return;
    }

    const selectedAccount = accounts.find((account) => account.id === selectedAccountId);
    if (
      requiresBankAccount &&
      (!selectedAccount || selectedAccount.type !== 'Bank')
    ) {
      setFormError('Choose a bank account for this transaction.');
      return;
    }

    const newTransaction: StoredTransaction = {
      id:
        editingTransaction?.id ||
        `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: transactionType,
      amount: parsedAmount,
      description:
        transactionType === 'Lent'
          ? `Money lent to ${trimmedPersonName}`
          : transactionType === 'Repayment' && repaymentLoan
            ? `Repayment from ${repaymentLoan.loan.personName || repaymentLoan.loan.description}`
            : trimmedDescription,
      paymentMethod,
      ...(paymentMethod === 'Other' ? { paymentMethodDetail: trimmedOtherMethod } : {}),
      ...(transactionType === 'Lent'
        ? { personName: trimmedPersonName, reason: trimmedReason }
        : {}),
      ...(transactionType === 'Repayment' && repaymentLoan
        ? {
            personName:
              repaymentLoan.loan.personName || repaymentLoan.loan.description,
            loanId: repaymentLoan.loan.id,
          }
        : {}),
      ...(selectedAccount
        ? {
            accountId: selectedAccount.id,
            accountName:
              selectedAccount.type === 'Bank'
                ? `${selectedAccount.name} · ${selectedAccount.bankName || 'Bank'}${
                    selectedAccount.lastFour ? ` · •••• ${selectedAccount.lastFour}` : ''
                  }`
                : selectedAccount.name,
          }
        : {}),
      createdAt: storedDate,
    };

    const updatedAccounts = reconcileAccountBalances(
      accounts,
      editingTransaction,
      newTransaction
    );
    const updatedTransactions = sortTransactions(
      editingTransaction
        ? transactions.map((item) => {
            if (item.id === editingTransaction.id) return newTransaction;
            if (
              newTransaction.type === 'Lent' &&
              item.type === 'Repayment' &&
              item.loanId === newTransaction.id
            ) {
              return {
                ...item,
                personName: trimmedPersonName,
                description: `Repayment from ${trimmedPersonName}`,
              };
            }
            return item;
          })
        : [...transactions, newTransaction]
    );

    setSaving(true);
    setFormError('');
    try {
      await saveTransactionAndAccounts(updatedTransactions, updatedAccounts);
      setTransactions(updatedTransactions);
      setAccounts(updatedAccounts);
      setModalVisible(false);
      setEditingId('');
    } catch (error) {
      console.error('Could not save transaction:', error);
      setFormError('Could not save this transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const requestDeleteTransaction = (transaction: StoredTransaction) => {
    if (
      transaction.type === 'Lent' &&
      getLoanRepaymentTotal(visibleTransactions, transaction.id) > 0
    ) {
      setActionNotice(
        "Delete this loan's repayment entries first, then you can delete the loan."
      );
      return;
    }

    setActionNotice('');
    setDeleteTarget(transaction);
  };

  const deleteTransaction = async () => {
    if (!deleteTarget) return;

    const salaryEntry = deleteTarget.id.startsWith('salary-');
    const updatedTransactions = salaryEntry
      ? transactions.map((item) =>
          item.id === deleteTarget.id ? { ...item, voided: true } : item
        )
      : transactions.filter((item) => item.id !== deleteTarget.id);
    const updatedAccounts = reconcileAccountBalances(
      accounts,
      deleteTarget,
      undefined
    );

    setSaving(true);
    setActionNotice('');
    try {
      await saveTransactionAndAccounts(updatedTransactions, updatedAccounts);
      setTransactions(updatedTransactions);
      setAccounts(updatedAccounts);
      setDeleteTarget(null);
    } catch (error) {
      console.error('Could not delete transaction:', error);
      setActionNotice('Could not delete this entry. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const renderTransaction = (transaction: StoredTransaction) => {
    const isIncoming = isIncomingTransaction(transaction);
    const TransactionIcon = isIncoming ? ArrowDownLeft : ArrowUpRight;

    return (
      <View key={transaction.id} style={styles.transactionRow}>
        <View style={[styles.transactionIcon, isIncoming && styles.incomeIcon]}>
          <TransactionIcon
            color={isIncoming ? Palette.leafDeep : Palette.cherry}
            size={18}
            strokeWidth={2.2}
          />
        </View>
        <View style={styles.transactionCopy}>
          <Text style={styles.transactionTitle} numberOfLines={1}>
            {transaction.description}
          </Text>
          <Text style={styles.transactionDetail} numberOfLines={1}>
            {getPaymentLabel(transaction)}
            {transaction.accountName ? ` · ${transaction.accountName}` : ''}
            {transaction.reason ? ` · ${transaction.reason}` : ''}
            {' · '}
            {new Date(transaction.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
            })}
          </Text>
        </View>
        <Text style={[styles.transactionAmount, isIncoming && styles.incomeAmount]}>
          {isIncoming ? '+' : '−'}
          {formatAmount(transaction.amount)}
        </Text>
        <View style={styles.transactionActions}>
          <Pressable
            onPress={() => openEditTransaction(transaction)}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${transaction.description}`}
            style={styles.actionButton}
          >
            <Pencil color={Palette.muted} size={15} strokeWidth={2} />
          </Pressable>
          <Pressable
            onPress={() => requestDeleteTransaction(transaction)}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${transaction.description}`}
            style={styles.actionButton}
          >
            <Trash2 color={Palette.cherryDeep} size={15} strokeWidth={2} />
          </Pressable>
        </View>
      </View>
    );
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
        <View style={[styles.container, width >= 850 && styles.containerWide]}>
          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.duration(260)}
            style={styles.topBar}
          >
            <Text style={styles.brandName}>
              my<Text style={styles.brandAccent}>expense</Text>
            </Text>
            <CurrentDate />
          </Animated.View>

          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.delay(45).duration(280)}
            style={styles.titleBlock}
          >
            <View style={styles.titleCopy}>
              <Text style={styles.eyebrow}>YOUR FINANCIAL ACTIVITY</Text>
              <Text style={styles.title}>Activity</Text>
            </View>
            <Pressable
              onPress={() => openAddTransaction()}
              disabled={!storageReady}
              accessibilityRole="button"
              accessibilityLabel="Add transaction"
              style={({ pressed }) => [
                styles.addButton,
                pressed && styles.buttonPressed,
                !storageReady && styles.disabledButton,
              ]}
            >
              <Plus color="#FFFFFF" size={18} strokeWidth={2.5} />
              <Text style={styles.addButtonText}>Add</Text>
            </Pressable>
          </Animated.View>

          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.delay(90).duration(300)}
            style={styles.summaryCard}
          >
            <View style={styles.summaryIcon}>
              <ChartColumn color={Palette.leafDeep} size={20} strokeWidth={2} />
            </View>
            <View style={styles.summaryCopy}>
              <Text style={styles.summaryLabel}>YOUR MONTH, IN ENTRIES</Text>
              <Text style={styles.summaryText}>
                {visibleTransactions.length
                  ? `${visibleTransactions.length} transaction${visibleTransactions.length === 1 ? '' : 's'} saved on this device.`
                  : 'Expenses and income will collect here as you record them.'}
              </Text>
            </View>
            <View style={styles.entryCount}>
              <Text style={styles.entryCountText}>{visibleTransactions.length}</Text>
            </View>
          </Animated.View>

          {outstandingLoans.length ? (
            <View style={styles.loansCard}>
              <View style={styles.loansHeader}>
                <View>
                  <Text style={styles.loansTitle}>Money owed to you</Text>
                  <Text style={styles.loansTotal}>
                    {formatAmount(totalOutstanding)} outstanding
                  </Text>
                </View>
                <Pressable
                  onPress={() => openAddTransaction('Lent')}
                  accessibilityRole="button"
                  style={styles.lendButton}
                >
                  <Text style={styles.lendButtonText}>Lend money</Text>
                </Pressable>
              </View>
              {outstandingLoans.map(({ loan, outstanding }) => (
                <View key={loan.id} style={styles.loanRow}>
                  <View style={styles.loanCopy}>
                    <Text style={styles.loanName}>
                      {loan.personName || loan.description}
                    </Text>
                    <Text style={styles.loanReason} numberOfLines={1}>
                      {loan.reason || 'Personal loan'}
                    </Text>
                  </View>
                  <Text style={styles.loanAmount}>{formatAmount(outstanding)}</Text>
                  <Pressable
                    onPress={() => openAddTransaction('Repayment', loan.id)}
                    accessibilityRole="button"
                    style={styles.repayButton}
                  >
                    <Text style={styles.repayButtonText}>Repay</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent activity</Text>
            <Text style={styles.sectionNote}>Your records</Text>
          </View>

          {storageError ? <Text style={styles.storageError}>{storageError}</Text> : null}
          {actionNotice ? <Text style={styles.storageError}>{actionNotice}</Text> : null}

          {visibleTransactions.length > 0 ? (
            <View style={styles.transactionList}>
              {visibleTransactions.map(renderTransaction)}
            </View>
          ) : (
            <Animated.View
              entering={reduceMotion ? undefined : FadeInDown.delay(130).duration(320)}
              style={styles.emptyPanel}
            >
              <View style={styles.paperStack}>
                <View style={[styles.tab, styles.incomeTab]}>
                  <Text style={styles.tabText}>INCOME</Text>
                </View>
                <View style={[styles.tab, styles.expenseTab]}>
                  <Text style={styles.tabText}>EXPENSES</Text>
                </View>
                <View style={styles.frontPaper}>
                  <View style={styles.receiptIcon}>
                    <ReceiptText color={Palette.cherry} size={25} strokeWidth={2} />
                  </View>
                  <Text style={styles.emptyTitle}>
                    {storageReady ? 'A fresh page' : 'Loading your records…'}
                  </Text>
                  <Text style={styles.emptyDescription}>
                    Add income, expenses, or money lent to start your private activity history.
                  </Text>
                  <View style={styles.doodleDot} />
                </View>
              </View>
            </Animated.View>
          )}

          <Text style={styles.footer}>PRIVATE BY DESIGN · SAVED ON THIS DEVICE</Text>
        </View>
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>
                  {editingId ? 'Edit entry' : 'Add transaction'}
                </Text>
                <Text style={styles.modalSubtitle}>Saved privately on this device</Text>
              </View>
              <Pressable
                onPress={() => setModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            <ScrollView
              style={styles.formScroll}
              contentContainerStyle={styles.formContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {editingId ? (
                <>
                  <Text style={styles.inputLabel}>Entry type</Text>
                  <Text style={styles.fixedType}>
                    {transactionType === 'Lent' ? 'Money lent' : transactionType}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={styles.inputLabel}>Entry type</Text>
                  <View style={styles.optionRow}>
                    {TRANSACTION_TYPES.map((type) => (
                      <Pressable
                        key={type}
                        onPress={() => {
                          setTransactionType(type);
                          setFormError('');
                          if (type !== 'Repayment') setSelectedLoanId('');
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: transactionType === type }}
                        style={[
                          styles.typeOption,
                          transactionType === type && styles.typeOptionSelected,
                        ]}
                      >
                        <Text
                          style={[
                            styles.typeOptionText,
                            transactionType === type && styles.typeOptionTextSelected,
                          ]}
                        >
                          {type === 'Lent' ? 'Money lent' : type}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}

              <Text style={styles.inputLabel}>Date (YYYY-MM-DD)</Text>
              <TextInput
                value={transactionDate}
                onChangeText={setTransactionDate}
                placeholder="2026-12-05"
                placeholderTextColor={Palette.muted}
                style={styles.input}
                maxLength={10}
                keyboardType="numbers-and-punctuation"
              />

              {transactionType === 'Expense' || transactionType === 'Income' ? (
                <>
                  <Text style={styles.inputLabel}>What was it for?</Text>
                  <TextInput
                    value={description}
                    onChangeText={setDescription}
                    placeholder="e.g. Lunch"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    maxLength={60}
                    returnKeyType="next"
                  />
                </>
              ) : null}

              {transactionType === 'Lent' ? (
                <>
                  <Text style={styles.inputLabel}>Who did you lend money to?</Text>
                  <TextInput
                    value={personName}
                    onChangeText={setPersonName}
                    placeholder="Person's name"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    maxLength={60}
                    returnKeyType="next"
                  />
                  <Text style={styles.inputLabel}>Reason</Text>
                  <TextInput
                    value={reason}
                    onChangeText={setReason}
                    placeholder="e.g. Emergency help"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    maxLength={100}
                    returnKeyType="next"
                  />
                </>
              ) : null}

              {transactionType === 'Repayment' ? (
                <>
                  <Text style={styles.inputLabel}>Repayment for</Text>
                  {repaymentOptions.length ? (
                    <View style={styles.loanChoices}>
                      {repaymentOptions.map(({ loan, outstanding }) => (
                        <Pressable
                          key={loan.id}
                          onPress={() => setSelectedLoanId(loan.id)}
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: selectedLoanId === loan.id,
                          }}
                          style={[
                            styles.loanChoice,
                            selectedLoanId === loan.id && styles.loanChoiceSelected,
                          ]}
                        >
                          <Text style={styles.loanChoiceName}>
                            {loan.personName || loan.description}
                          </Text>
                          <Text style={styles.loanChoiceAmount}>
                            Remaining {formatAmount(outstanding)}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.balanceHint}>
                      There are no outstanding loans to repay.
                    </Text>
                  )}
                </>
              ) : null}

              <Text style={styles.inputLabel}>Amount (₹)</Text>
              <TextInput
                value={amount}
                onChangeText={(value) => setAmount(value.replace(/[^\d.]/g, ''))}
                placeholder="0"
                placeholderTextColor={Palette.muted}
                style={styles.input}
                keyboardType="decimal-pad"
              />

              <Text style={styles.inputLabel}>
                {transactionType === 'Income' || transactionType === 'Repayment'
                  ? 'Received via'
                  : 'Paid via'}
              </Text>
              <View style={styles.methodOptions}>
                {PAYMENT_METHODS.map((method) => (
                  <Pressable
                    key={method}
                    onPress={() => {
                      setPaymentMethod(method);
                      setFormError('');
                      if (!paymentMethodRequiresBankAccount(method)) {
                        setSelectedAccountId('');
                      } else {
                        const selected = accounts.find(
                          (account) => account.id === selectedAccountId
                        );
                        if (selected && selected.type !== 'Bank') {
                          setSelectedAccountId('');
                        }
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: paymentMethod === method }}
                    style={[
                      styles.methodOption,
                      paymentMethod === method && styles.methodOptionSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.methodOptionText,
                        paymentMethod === method && styles.methodOptionTextSelected,
                      ]}
                    >
                      {method}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {paymentMethod === 'Other' ? (
                <>
                  <Text style={styles.inputLabel}>What payment method?</Text>
                  <TextInput
                    value={otherMethod}
                    onChangeText={setOtherMethod}
                    placeholder="e.g. Gift card"
                    placeholderTextColor={Palette.muted}
                    style={styles.input}
                    maxLength={40}
                  />
                </>
              ) : null}

              {requiresBankAccount ? (
                <>
                  <Text style={styles.inputLabel}>
                    {paymentMethod === 'Credit card'
                      ? 'Bank account linked to card'
                      : 'Bank account used'}
                  </Text>
                  <Text style={styles.balanceHint}>
                    {paymentMethod === 'UPI'
                      ? 'Choose which bank account funded or received this UPI transaction.'
                      : paymentMethod === 'Debit card'
                        ? 'Choose the bank account for this card. Its balance changes with this transaction.'
                        : paymentMethod === 'Credit card'
                          ? 'Choose the linked bank. The expense is recorded now; the bank balance changes when you pay the bill.'
                          : 'Choose the bank account used for this transfer.'}
                  </Text>
                  {selectableAccounts.length ? (
                    <View style={styles.accountOptions}>
                      {selectableAccounts.map((account) => (
                        <Pressable
                          key={account.id}
                          onPress={() =>
                            setSelectedAccountId((current) =>
                              current === account.id ? '' : account.id
                            )
                          }
                          accessibilityRole="button"
                          accessibilityState={{
                            selected: selectedAccountId === account.id,
                          }}
                          style={[
                            styles.accountOption,
                            selectedAccountId === account.id &&
                              styles.accountOptionSelected,
                          ]}
                        >
                          <Text
                            style={[
                              styles.accountOptionText,
                              selectedAccountId === account.id &&
                                styles.accountOptionTextSelected,
                            ]}
                            numberOfLines={1}
                          >
                            {account.name} · {account.bankName || 'Bank'}
                            {account.lastFour ? ` · •••• ${account.lastFour}` : ''}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.balanceHint}>
                      Add a bank account first, then select it here for this payment.
                    </Text>
                  )}
                </>
              ) : (
                <Text style={styles.balanceHint}>
                  {paymentMethod === 'Cash'
                    ? 'Cash is recorded manually and does not require or change a bank account.'
                    : 'Other is recorded manually and does not require or change a bank account.'}
                </Text>
              )}

              {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

              <Pressable
                style={[styles.saveButton, saving && styles.disabledButton]}
                onPress={saveTransaction}
                disabled={saving}
                accessibilityRole="button"
              >
                <Text style={styles.saveButtonText}>
                  {saving
                    ? 'Saving…'
                    : editingId
                      ? 'Save changes'
                      : transactionType === 'Lent'
                      ? 'Save lending record'
                      : transactionType === 'Repayment'
                        ? 'Save repayment'
                        : `Save ${transactionType.toLowerCase()}`}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={deleteTarget !== null}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmCard}>
            <Text style={styles.confirmTitle}>Delete this entry?</Text>
            <Text style={styles.confirmDescription}>
              {deleteTarget?.id.startsWith('salary-')
                ? 'This salary entry will be removed and will not be automatically added again.'
                : deleteTarget?.description}
            </Text>
            {actionNotice ? (
              <Text style={styles.errorText}>{actionNotice}</Text>
            ) : null}
            <View style={styles.confirmActions}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                disabled={saving}
                style={styles.cancelDeleteButton}
              >
                <Text style={styles.cancelDeleteText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={deleteTransaction}
                disabled={saving}
                accessibilityRole="button"
                style={[
                  styles.confirmDeleteButton,
                  saving && styles.disabledButton,
                ]}
              >
                <Text style={styles.confirmDeleteText}>
                  {saving ? 'Deleting…' : 'Delete'}
                </Text>
              </Pressable>
            </View>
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
  containerWide: {
    maxWidth: 920,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 35,
  },
  brandName: {
    color: Palette.leafDeep,
    fontSize: 28,
    letterSpacing: -0.5,
    fontFamily: 'Lobster_400Regular',
    textShadowColor: '#B8C69E',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  brandAccent: {
    color: Palette.cherry,
  },
  titleBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 22,
  },
  titleCopy: {
    flex: 1,
  },
  eyebrow: {
    color: Palette.leaf,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 7,
  },
  title: {
    color: Palette.ink,
    fontSize: 36,
    fontFamily: 'serif',
    fontWeight: '700',
    letterSpacing: -1,
  },
  addButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 15,
    backgroundColor: Palette.cherry,
    paddingHorizontal: 16,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  buttonPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }],
  },
  disabledButton: {
    opacity: 0.55,
  },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#E8EFE1',
    borderWidth: 1,
    borderColor: '#D5E1CE',
    borderRadius: 19,
    padding: 18,
    marginBottom: 30,
  },
  loansCard: {
    backgroundColor: '#FFF8EA',
    borderWidth: 1,
    borderColor: '#EBD8AE',
    borderRadius: 19,
    padding: 17,
    marginTop: -13,
    marginBottom: 27,
  },
  loansHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 11,
  },
  loansTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  loansTotal: {
    color: Palette.leafDeep,
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  lendButton: {
    borderRadius: 11,
    backgroundColor: Palette.cherry,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  lendButtonText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  loanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderTopWidth: 1,
    borderTopColor: '#EBD8AE',
    paddingTop: 10,
    marginTop: 9,
  },
  loanCopy: {
    flex: 1,
  },
  loanName: {
    color: Palette.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  loanReason: {
    color: Palette.muted,
    fontSize: 9,
    marginTop: 3,
  },
  loanAmount: {
    color: Palette.cherryDeep,
    fontSize: 10,
    fontWeight: '700',
  },
  repayButton: {
    borderRadius: 9,
    backgroundColor: '#E8EFE1',
    paddingHorizontal: 9,
    paddingVertical: 7,
  },
  repayButtonText: {
    color: Palette.leafDeep,
    fontSize: 9,
    fontWeight: '700',
  },
  summaryIcon: {
    width: 42,
    height: 42,
    borderRadius: 15,
    backgroundColor: '#D5E2CE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCopy: {
    flex: 1,
  },
  summaryLabel: {
    color: Palette.leafDeep,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  summaryText: {
    color: '#667563',
    fontSize: 12,
    lineHeight: 18,
    marginTop: 5,
  },
  entryCount: {
    minWidth: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Palette.cherry,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  entryCountText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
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
  sectionNote: {
    color: Palette.muted,
    fontSize: 11,
  },
  storageError: {
    color: '#B94B4B',
    fontSize: 12,
    marginBottom: 12,
  },
  transactionList: {
    borderRadius: 19,
    borderWidth: 1,
    borderColor: Palette.line,
    backgroundColor: Palette.paperCard,
    paddingHorizontal: 16,
  },
  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: Palette.line,
  },
  transactionIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: Palette.cherryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incomeIcon: {
    backgroundColor: Palette.leafLight,
  },
  transactionCopy: {
    flex: 1,
  },
  transactionTitle: {
    color: Palette.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  transactionDetail: {
    color: Palette.muted,
    fontSize: 10,
    marginTop: 5,
  },
  transactionAmount: {
    color: Palette.cherryDeep,
    fontSize: 12,
    fontWeight: '700',
  },
  transactionActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  actionButton: {
    width: 30,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incomeAmount: {
    color: Palette.leafDeep,
  },
  emptyPanel: {
    minHeight: 340,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: Palette.line,
    backgroundColor: Palette.paperCard,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
    overflow: 'hidden',
  },
  paperStack: {
    width: '100%',
    maxWidth: 460,
    minHeight: 280,
    justifyContent: 'flex-end',
    paddingTop: 30,
  },
  tab: {
    position: 'absolute',
    top: 3,
    width: 132,
    height: 54,
    borderWidth: 1,
    borderColor: Palette.line,
    borderBottomWidth: 0,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incomeTab: {
    left: '10%',
    top: 10,
    backgroundColor: '#F6E7C8',
  },
  expenseTab: {
    right: '9%',
    backgroundColor: Palette.cherryLight,
  },
  tabText: {
    color: Palette.ink,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  frontPaper: {
    minHeight: 250,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 28,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 18,
    backgroundColor: '#FFFCF5',
    shadowColor: '#705B44',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  receiptIcon: {
    width: 54,
    height: 54,
    borderRadius: 19,
    backgroundColor: Palette.cherryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },
  emptyTitle: {
    color: Palette.ink,
    fontSize: 21,
    fontWeight: '700',
    fontFamily: 'serif',
    textAlign: 'center',
  },
  emptyDescription: {
    maxWidth: 310,
    color: Palette.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 8,
  },
  doodleDot: {
    position: 'absolute',
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: Palette.cherry,
    top: 22,
    right: 24,
  },
  footer: {
    color: Palette.muted,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.4,
    textAlign: 'center',
    marginTop: 29,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    backgroundColor: 'rgba(42, 34, 30, 0.42)',
    padding: 18,
  },
  confirmBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(42, 34, 30, 0.42)',
    padding: 22,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Palette.line,
    backgroundColor: Palette.paper,
    padding: 20,
  },
  confirmTitle: {
    color: Palette.ink,
    fontSize: 19,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  confirmDescription: {
    color: Palette.muted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 9,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
  },
  cancelDeleteButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancelDeleteText: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  confirmDeleteButton: {
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: Palette.cherry,
    paddingHorizontal: 16,
  },
  confirmDeleteText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '92%',
    alignSelf: 'center',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: Palette.line,
    backgroundColor: Palette.paper,
    padding: 20,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  modalTitle: {
    color: Palette.ink,
    fontSize: 23,
    fontWeight: '700',
    fontFamily: 'serif',
  },
  modalSubtitle: {
    color: Palette.muted,
    fontSize: 11,
    marginTop: 5,
  },
  closeButton: {
    color: Palette.muted,
    fontSize: 19,
    paddingHorizontal: 5,
  },
  formScroll: {
    flexShrink: 1,
  },
  formContent: {
    paddingBottom: 4,
  },
  inputLabel: {
    color: Palette.ink,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 15,
    marginBottom: 8,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 13,
    backgroundColor: Palette.paperCard,
    color: Palette.ink,
    fontSize: 14,
    paddingHorizontal: 13,
  },
  optionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  typeOption: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 42,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: Palette.line,
    backgroundColor: Palette.paperCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeOptionSelected: {
    backgroundColor: Palette.cherryLight,
    borderColor: Palette.cherry,
  },
  typeOptionText: {
    color: Palette.muted,
    fontSize: 12,
    fontWeight: '700',
  },
  typeOptionTextSelected: {
    color: Palette.cherryDeep,
  },
  fixedType: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: Palette.cherry,
    borderRadius: 13,
    backgroundColor: Palette.cherryLight,
    color: Palette.cherryDeep,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 13,
    paddingVertical: 12,
    overflow: 'hidden',
  },
  methodOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  methodOption: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 12,
    backgroundColor: Palette.paperCard,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  methodOptionSelected: {
    backgroundColor: Palette.cherryLight,
    borderColor: Palette.cherry,
  },
  methodOptionText: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  methodOptionTextSelected: {
    color: Palette.cherryDeep,
  },
  balanceHint: {
    color: Palette.muted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 8,
  },
  loanChoices: {
    gap: 8,
  },
  loanChoice: {
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 12,
    backgroundColor: Palette.paperCard,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  loanChoiceSelected: {
    backgroundColor: '#E8EFE1',
    borderColor: Palette.leaf,
  },
  loanChoiceName: {
    color: Palette.ink,
    fontSize: 11,
    fontWeight: '700',
  },
  loanChoiceAmount: {
    color: Palette.muted,
    fontSize: 10,
    marginTop: 4,
  },
  accountOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  accountOption: {
    maxWidth: '100%',
    borderWidth: 1,
    borderColor: Palette.line,
    borderRadius: 12,
    backgroundColor: Palette.paperCard,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  accountOptionSelected: {
    backgroundColor: Palette.leafLight,
    borderColor: Palette.leaf,
  },
  accountOptionText: {
    color: Palette.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  accountOptionTextSelected: {
    color: Palette.leafDeep,
  },
  errorText: {
    color: '#B94B4B',
    fontSize: 11,
    marginTop: 12,
  },
  saveButton: {
    minHeight: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Palette.cherry,
    marginTop: 18,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
});
