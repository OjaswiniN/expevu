import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  loadAccounts,
  loadInvestments,
  saveAccounts,
  type StoredInvestment,
} from '@/lib/account-storage';
import {
  Banknote,
  ChartColumn,
  ChevronRight,
  Landmark,
  Plus,
  Wallet,
} from 'lucide-react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import {
  ImageBackground,
  View,
  Text,
  ScrollView,
  StyleSheet,
  Pressable,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Palette } from '@/constants/theme';

type AccountType = 'Bank' | 'Wallet' | 'Cash';

type Account = {
  id: string;
  name: string;
  type: AccountType;
  balance: number;
  detail: string;
  bankName?: string;
  lastFour?: string;
};

const BANKS = [
  'HDFC Bank',
  'State Bank of India',
  'ICICI Bank',
  'Axis Bank',
  'Kotak Mahindra Bank',
  'Punjab National Bank',
  'Bank of Baroda',
  'Canara Bank',
  'Union Bank of India',
  'IDFC FIRST Bank',
  'IndusInd Bank',
  'Yes Bank',
  'AU Small Finance Bank',
  'Other',
];

const COLORS = {
  background: Palette.paper,
  white: Palette.paperCard,
  dark: Palette.ink,
  muted: Palette.muted,
  olive: Palette.leaf,
  border: Palette.line,
  cherry: Palette.cherry,
  cherryLight: Palette.cherryLight,
  green: Palette.leaf,
};

function formatAmount(amount: number) {
  return '₹' + amount.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  });
}

export default function AccountsScreen() {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [investments, setInvestments] = useState<StoredInvestment[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [accountDetail, setAccountDetail] = useState('');
  const [balance, setBalance] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('Bank');
  const [error, setError] = useState('');
  const [bankSearch, setBankSearch] = useState('');
  const [selectedBank, setSelectedBank] = useState('');
  const [customBankName, setCustomBankName] = useState('');
  const [lastFour, setLastFour] = useState('');
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setStorageReady(false);

      Promise.all([loadAccounts(), loadInvestments()])
        .then(([savedAccounts, savedInvestments]) => {
          if (!active) return;
          setAccounts(savedAccounts);
          setInvestments(savedInvestments);
          setStorageError('');
          setStorageReady(true);
        })
        .catch((loadError) => {
          console.error('Could not load accounts:', loadError);
          if (active) {
            setStorageError('Could not load saved accounts. Do not clear browser data.');
            setStorageReady(false);
          }
        });

      return () => {
        active = false;
      };
    }, [])
  );

  // Save every account change after the initial load has completed.
  useEffect(() => {
    if (!storageReady) return;

    saveAccounts(accounts).catch((saveError) => {
      console.error('Could not save accounts:', saveError);
      setStorageError('Could not save accounts. Please export a backup before closing the app.');
    });
  }, [accounts, storageReady]);

  const totalBalance = useMemo(
    () =>
      accounts.reduce((total, account) => total + account.balance, 0) +
      investments.reduce((total, investment) => total + investment.currentValue, 0),
    [accounts, investments]
  );
  const totalInvestmentValue = investments.reduce(
    (total, investment) => total + investment.currentValue,
    0
  );

  const openAddAccount = () => {
    setAccountName('');
    setAccountDetail('');
    setBalance('');
    setAccountType('Bank');
    setBankSearch('');
    setSelectedBank('');
    setCustomBankName('');
    setLastFour('');
    setError('');
    setModalVisible(true);
  };

  const addAccount = () => {
    const parsedBalance = Number(balance);

    if (!accountName.trim()) {
      setError('Please enter an account name.');
      return;
    }

    if (!balance.trim() || !Number.isFinite(parsedBalance) || parsedBalance < 0) {
      setError('Please enter a valid opening balance.');
      return;
    }

    if (accountType === 'Bank' && !selectedBank) {
      setError('Please select a bank.');
      return;
    }

    if (accountType === 'Bank' && selectedBank === 'Other' && !customBankName.trim()) {
      setError('Please enter the bank name.');
      return;
    }

    if (accountType === 'Bank' && lastFour && !/^\d{4}$/.test(lastFour)) {
      setError('Enter exactly 4 digits.');
      return;
    }

    const newAccount: Account = {
      id: Date.now().toString(),
      name: accountName.trim(),
      type: accountType,
      balance: parsedBalance,
      detail: accountDetail.trim(),
      ...(accountType === 'Bank'
        ? {
            bankName:
              selectedBank === 'Other' ? customBankName.trim() : selectedBank,
            lastFour,
          }
        : {}),
    };

    setAccounts((previous) => [...previous, newAccount]);
    setModalVisible(false);
  };

  const bankAccounts = accounts.filter((account) => account.type === 'Bank');
  const walletAccounts = accounts.filter((account) => account.type === 'Wallet');
  const cashAccounts = accounts.filter((account) => account.type === 'Cash');

  const renderAccount = (account: Account) => {
    const AccountIcon =
      account.type === 'Bank'
        ? Landmark
        : account.type === 'Wallet'
          ? Wallet
          : Banknote;

    return (
      <View key={account.id} style={styles.accountRow}>
        <View style={[styles.accountIcon, account.type === 'Wallet' && styles.walletIcon]}>
          <AccountIcon
            color={account.type === 'Wallet' ? COLORS.cherry : COLORS.green}
            size={19}
            strokeWidth={2}
          />
        </View>

        <View style={styles.accountInfo}>
          <Text style={styles.accountName}>{account.name}</Text>
          <Text style={styles.accountDetail}>
            {account.type === 'Bank'
              ? `${account.bankName || 'Bank'}${account.lastFour ? ` · •••• ${account.lastFour}` : ''}${account.detail ? ` · ${account.detail}` : ''}`
              : account.detail || account.type}
          </Text>
        </View>

        <Text style={styles.accountBalance}>
          {formatAmount(account.balance)}
        </Text>
      </View>
    );
  };

  const renderSection = (title: string, items: Account[]) => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={styles.sectionCount}>{items.length}</Text>
      </View>

      <View style={styles.accountList}>
        {items.length > 0 ? (
          items.map(renderAccount)
        ) : (
          <Text style={styles.emptyText}>
            No {title.toLowerCase()} added yet.
          </Text>
        )}
      </View>
    </View>
  );

  return (
    <ImageBackground
      source={require('../../../assets/images/paper-grain.png')}
      resizeMode="repeat"
      imageStyle={styles.paperTexture}
      style={styles.screen}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.container}>
          {/* HEADER */}
          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.duration(280)}
          >
            <View style={styles.header}>
              <View>
                <Text style={styles.title}>Accounts</Text>
                <Text style={styles.subtitle}>Manage your money sources</Text>
                {!storageReady ? (
                  <Text style={styles.storageStatus}>Loading saved accounts…</Text>
                ) : (
                  <Text style={styles.storageStatus}>Saved on this device</Text>
                )}
                {storageError ? <Text style={styles.storageError}>{storageError}</Text> : null}
              </View>

              <Pressable
                onPress={openAddAccount}
                disabled={!storageReady}
                accessibilityRole="button"
                accessibilityLabel="Add account"
                style={({ pressed }) => [styles.addButton, pressed && styles.buttonPressed]}
              >
                <Plus
                  color={COLORS.cherry}
                  size={23}
                  strokeWidth={2.2}
                />
              </Pressable>
            </View>
          </Animated.View>

          {/* TOTAL BALANCE */}
          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.delay(70).duration(300)}
            style={styles.balanceCard}
          >
            <Text style={styles.balanceLabel}>TOTAL AVAILABLE BALANCE</Text>
            <Text style={styles.balanceAmount}>
              {formatAmount(totalBalance)}
            </Text>
            <Text style={styles.balanceNote}>
              Includes bank, wallet, cash, and investment values. Investments may not be
              immediately available to spend.
            </Text>
          </Animated.View>

          {/* MONEY ACCOUNTS */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Money accounts</Text>
          </View>

          {renderSection('Bank accounts', bankAccounts)}
          {renderSection('Wallets', walletAccounts)}
          {renderSection('Cash accounts', cashAccounts)}

          <View style={styles.investmentSection}>
            <View style={styles.investmentSectionHeader}>
              <View style={styles.investmentIcon}>
                <ChartColumn color={COLORS.olive} size={19} strokeWidth={2} />
              </View>
              <View style={styles.investmentSectionCopy}>
                <Text style={styles.investmentSectionTitle}>Investments</Text>
                <Text style={styles.investmentSectionSubtitle}>
                  Mutual funds, PPF, RD, and others
                </Text>
              </View>
              <Text style={styles.investmentSectionTotal}>
                {formatAmount(totalInvestmentValue)}
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/settings/investments')}
              disabled={!storageReady}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.investmentManageButton,
                (pressed || !storageReady) && styles.buttonPressed,
              ]}
            >
              <Text style={styles.investmentManageText}>
                {investments.length ? 'Manage investments' : 'Add investments'}
              </Text>
              <ChevronRight color={COLORS.muted} size={17} />
            </Pressable>
          </View>

          <Text style={styles.footer}>MYEXPENSE · SIMPLE. PRIVATE. YOURS.</Text>
        </View>
      </ScrollView>

      {/* ADD ACCOUNT MODAL */}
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
                <Text style={styles.modalTitle}>Add account</Text>
                <Text style={styles.modalSubtitle}>
                  Enter your account details
                </Text>
              </View>

              <Pressable onPress={() => setModalVisible(false)}>
                <Text style={styles.closeButton}>✕</Text>
              </Pressable>
            </View>

            <Text style={styles.inputLabel}>Account type</Text>

            <View style={styles.typeOptions}>
              {(['Bank', 'Wallet', 'Cash'] as AccountType[]).map((type) => (
                <Pressable
                  key={type}
                  onPress={() => setAccountType(type)}
                  style={[
                    styles.typeOption,
                    accountType === type && styles.typeOptionSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeOptionText,
                      accountType === type && styles.typeOptionTextSelected,
                    ]}
                  >
                    {type}
                  </Text>
                </Pressable>
              ))}
            </View>

            {accountType === 'Bank' && (
              <>
                <Text style={styles.inputLabel}>Select bank</Text>
                <TextInput
                  value={bankSearch}
                  onChangeText={(value) => {
                    setBankSearch(value);
                    setSelectedBank('');
                    setCustomBankName('');
                  }}
                  placeholder="Search bank..."
                  placeholderTextColor="#A3A49C"
                  style={styles.input}
                />
                {!selectedBank && (
                  <ScrollView style={styles.bankResults} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                    {BANKS.filter((bank) =>
                      bank.toLowerCase().includes(bankSearch.toLowerCase())
                    ).map((bank) => (
                      <Pressable
                        key={bank}
                        style={styles.bankResult}
                        onPress={() => {
                          setSelectedBank(bank);
                          setBankSearch(bank);
                          if (bank !== 'Other') setCustomBankName('');
                          setError('');
                        }}
                      >
                        <Text style={styles.bankResultText}>{bank}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                )}
                {selectedBank === 'Other' ? (
                  <>
                    <Text style={styles.inputLabel}>Bank name</Text>
                    <TextInput
                      value={customBankName}
                      onChangeText={(value) => {
                        setCustomBankName(value);
                        setError('');
                      }}
                      placeholder="e.g. AU Small Finance Bank"
                      placeholderTextColor="#A3A49C"
                      style={styles.input}
                      maxLength={60}
                    />
                  </>
                ) : null}
                <Text style={styles.inputLabel}>Last 4 digits (optional)</Text>
                <TextInput
                  value={lastFour}
                  onChangeText={(value) => setLastFour(value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="1234"
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholderTextColor="#A3A49C"
                  style={styles.input}
                />
              </>
            )}

            <Text style={styles.inputLabel}>
              {accountType === 'Bank' ? 'Account nickname' : 'Account name'}
            </Text>
            <TextInput
              value={accountName}
              onChangeText={setAccountName}
              placeholder={
                accountType === 'Bank'
                  ? 'e.g. Salary Account'
                  : accountType === 'Wallet'
                    ? 'e.g. PhonePe Wallet'
                    : 'e.g. Home Cash'
              }
              placeholderTextColor="#A3A49C"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Additional detail (optional)</Text>
            <TextInput
              value={accountDetail}
              onChangeText={setAccountDetail}
              placeholder={
                accountType === 'Bank'
                  ? 'Optional description'
                  : 'Optional description'
              }
              placeholderTextColor="#A3A49C"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Opening balance (₹)</Text>
            <TextInput
              value={balance}
              onChangeText={setBalance}
              placeholder="0"
              keyboardType="decimal-pad"
              placeholderTextColor="#A3A49C"
              style={styles.input}
            />

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <Pressable style={styles.saveButton} onPress={addAccount}>
              <Text style={styles.saveButtonText}>Save account</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  paperTexture: {
    opacity: 0.65,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
  },
  container: {
    width: '100%',
    maxWidth: 850,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 28,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: COLORS.dark,
    letterSpacing: -1,
    fontFamily: 'serif',
  },
  subtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 5,
  },
  storageStatus: {
    color: COLORS.green,
    fontSize: 10,
    marginTop: 5,
  },
  storageError: {
    color: '#B94B4B',
    fontSize: 10,
    marginTop: 5,
    maxWidth: 260,
  },
  addButton: {
    width: 46,
    height: 46,
    borderRadius: 17,
    backgroundColor: COLORS.cherryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  walletIcon: {
    backgroundColor: COLORS.cherryLight,
  },
  balanceCard: {
    backgroundColor: Palette.paperCard,
    borderRadius: 22,
    padding: 24,
    marginBottom: 30,
    borderWidth: 1,
    borderColor: Palette.line,
    shadowColor: '#745E47',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 2,
  },
  balanceLabel: {
    fontSize: 10,
    letterSpacing: 1.3,
    fontWeight: '700',
    color: COLORS.olive,
  },
  balanceAmount: {
    color: COLORS.dark,
    fontSize: 34,
    fontWeight: '700',
    marginTop: 12,
    fontFamily: 'serif',
  },
  balanceNote: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  section: {
    marginBottom: 22,
  },
  sectionTitle: {
    color: COLORS.dark,
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    fontFamily: 'serif',
  },
  sectionCount: {
    color: COLORS.muted,
    fontSize: 12,
  },
  addText: {
    color: COLORS.cherry,
    fontSize: 12,
    fontWeight: '700',
  },
  accountList: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 15,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#EFE5D7',
    gap: 12,
  },
  accountIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: Palette.leafLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  accountInfo: {
    flex: 1,
  },
  accountName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.dark,
  },
  accountDetail: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 4,
  },
  accountBalance: {
    color: COLORS.dark,
    fontSize: 14,
    fontWeight: '700',
  },
  investmentSection: {
    backgroundColor: '#E8EEE2',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#D7E0D1',
    padding: 16,
    marginTop: 4,
  },
  investmentSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  investmentIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: '#D5E2CE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  investmentSectionCopy: {
    flex: 1,
  },
  investmentSectionTitle: {
    color: COLORS.dark,
    fontSize: 13,
    fontWeight: '700',
  },
  investmentSectionSubtitle: {
    color: COLORS.muted,
    fontSize: 9,
    marginTop: 4,
  },
  investmentSectionTotal: {
    color: COLORS.dark,
    fontSize: 13,
    fontWeight: '700',
  },
  investmentManageButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#D7E0D1',
    marginTop: 13,
    paddingTop: 10,
  },
  investmentManageText: {
    color: COLORS.olive,
    fontSize: 11,
    fontWeight: '700',
  },
  emptyText: {
    color: COLORS.muted,
    fontSize: 12,
    paddingVertical: 19,
  },
  footer: {
    textAlign: 'center',
    color: '#A2A39B',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginTop: 30,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(25, 28, 24, 0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 480,
    alignSelf: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: '#E7DCCB',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 23,
  },
  modalTitle: {
    color: COLORS.dark,
    fontSize: 21,
    fontWeight: '700',
  },
  modalSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 5,
  },
  closeButton: {
    color: COLORS.muted,
    fontSize: 19,
    padding: 3,
  },
  inputLabel: {
    color: COLORS.dark,
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 13,
  },
  typeOptions: {
    flexDirection: 'row',
    gap: 9,
  },
  typeOption: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  typeOptionSelected: {
    backgroundColor: COLORS.cherryLight,
    borderColor: COLORS.cherry,
  },
  typeOptionText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  typeOptionTextSelected: {
    color: COLORS.cherry,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: COLORS.dark,
    fontSize: 13,
    backgroundColor: '#FFFEFA',
  },
  bankResults: {
    maxHeight: 145,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    marginTop: 6,
    backgroundColor: '#FFFEFA',
  },
  bankResult: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EFE5D7',
  },
  bankResultText: {
    color: COLORS.dark,
    fontSize: 12,
  },
  errorText: {
    color: '#B94B4B',
    fontSize: 11,
    marginTop: 12,
  },
  saveButton: {
    backgroundColor: COLORS.dark,
    borderRadius: 11,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 22,
  },
  saveButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
});
