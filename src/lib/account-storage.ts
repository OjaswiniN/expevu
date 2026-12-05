import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export type StoredAccount = {
  id: string;
  name: string;
  type: 'Bank' | 'Wallet' | 'Cash';
  balance: number;
  detail: string;
  bankName?: string;
  lastFour?: string;
};

export type StoredTransaction = {
  id: string;
  type: 'Income' | 'Expense' | 'Lent' | 'Repayment';
  amount: number;
  description: string;
  paymentMethod: 'UPI' | 'Cash' | 'Debit card' | 'Credit card' | 'Bank transfer' | 'Other';
  paymentMethodDetail?: string;
  accountId?: string;
  accountName?: string;
  personName?: string;
  reason?: string;
  loanId?: string;
  voided?: boolean;
  createdAt: string;
};

export type StoredSalaryPlan = {
  id: string;
  name: string;
  amount: number;
  accountId: string;
  dayOfMonth?: number;
  holidays?: string[];
  startMonth: string;
  enabled: boolean;
};

export type InvestmentCategory = 'Mutual Funds' | 'PPF' | 'RD' | 'Others';
export type RecurrenceFrequency = 'Weekly' | 'Monthly' | 'Yearly' | 'One time';
export type PremiumFrequency = Exclude<RecurrenceFrequency, 'One time'>;

export type StoredRecurringContribution = {
  amount: number;
  accountId: string;
  frequency: RecurrenceFrequency;
  startDate: string;
  nextDueDate: string;
  enabled: boolean;
};

export type StoredInvestment = {
  id: string;
  name: string;
  category: InvestmentCategory;
  currentValue: number;
  createdAt: string;
  recurringContribution?: StoredRecurringContribution;
};

export type StoredInsurancePolicy = {
  id: string;
  name: string;
  amount: number;
  frequency: PremiumFrequency;
  accountId: string;
  startDate: string;
  nextDueDate: string;
  paidBy?: string;
  enabled: boolean;
  createdAt: string;
};

export type StoredInvestmentActivity = {
  id: string;
  investmentId: string;
  type: 'Opening value' | 'Contribution' | 'Withdrawal' | 'Value update';
  amount: number;
  currentValueAfter: number;
  accountId?: string;
  accountName?: string;
  note?: string;
  createdAt: string;
};

export type LocalDataSnapshot = {
  accounts: StoredAccount[];
  transactions: StoredTransaction[];
  salaryPlans: StoredSalaryPlan[];
  investments: StoredInvestment[];
  investmentActivities: StoredInvestmentActivity[];
  insurancePolicies: StoredInsurancePolicy[];
};

const DATABASE_NAME = 'myexpense-local-db';
const STORE_NAME = 'app-data';
const ACCOUNTS_KEY = 'accounts';
const TRANSACTIONS_KEY = 'transactions';
const SALARY_PLANS_KEY = 'salary-plans';
const INVESTMENTS_KEY = 'investments';
const INVESTMENT_ACTIVITIES_KEY = 'investment-activities';
const INSURANCE_POLICIES_KEY = 'insurance-policies';
const NATIVE_STORAGE_KEY = '@myexpense/accounts';
const NATIVE_TRANSACTIONS_STORAGE_KEY = '@myexpense/transactions';
const NATIVE_SALARY_PLANS_STORAGE_KEY = '@myexpense/salary-plans';
const NATIVE_INVESTMENTS_STORAGE_KEY = '@myexpense/investments';
const NATIVE_INVESTMENT_ACTIVITIES_STORAGE_KEY = '@myexpense/investment-activities';
const NATIVE_INSURANCE_POLICIES_STORAGE_KEY = '@myexpense/insurance-policies';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available in this browser.'));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, 1);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open local database.'));
  });
}

async function readFromIndexedDB(): Promise<StoredAccount[]> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(ACCOUNTS_KEY);

    request.onsuccess = () => {
      resolve(Array.isArray(request.result) ? request.result : []);
      database.close();
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Could not read accounts.'));
      database.close();
    };
  });
}

async function writeToIndexedDB(accounts: StoredAccount[]): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(accounts, ACCOUNTS_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not save accounts.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Saving accounts was interrupted.'));
    };
  });
}

async function readTransactionsFromIndexedDB(): Promise<StoredTransaction[]> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(TRANSACTIONS_KEY);

    request.onsuccess = () => {
      resolve(Array.isArray(request.result) ? request.result : []);
      database.close();
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Could not read transactions.'));
      database.close();
    };
  });
}

async function readSalaryPlansFromIndexedDB(): Promise<StoredSalaryPlan[]> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(SALARY_PLANS_KEY);

    request.onsuccess = () => {
      resolve(Array.isArray(request.result) ? request.result : []);
      database.close();
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Could not read salary settings.'));
      database.close();
    };
  });
}

async function readArrayFromIndexedDB<T>(
  key: string,
  failureMessage: string
): Promise<T[]> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const request = transaction.objectStore(STORE_NAME).get(key);

    request.onsuccess = () => {
      database.close();
      resolve(Array.isArray(request.result) ? (request.result as T[]) : []);
    };
    request.onerror = () => {
      database.close();
      reject(request.error ?? new Error(failureMessage));
    };
  });
}

async function readLocalDataFromIndexedDB(): Promise<LocalDataSnapshot> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const accountsRequest = store.get(ACCOUNTS_KEY);
    const transactionsRequest = store.get(TRANSACTIONS_KEY);
    const salaryPlansRequest = store.get(SALARY_PLANS_KEY);
    const investmentsRequest = store.get(INVESTMENTS_KEY);
    const investmentActivitiesRequest = store.get(INVESTMENT_ACTIVITIES_KEY);
    const insurancePoliciesRequest = store.get(INSURANCE_POLICIES_KEY);
    let remaining = 6;
    let accounts: unknown;
    let transactions: unknown;
    let salaryPlans: unknown;
    let investments: unknown;
    let investmentActivities: unknown;
    let insurancePolicies: unknown;
    let failed = false;

    const completeRequest = () => {
      remaining -= 1;
      if (remaining === 0 && !failed) {
        database.close();
        resolve({
          accounts: Array.isArray(accounts) ? accounts : [],
          transactions: Array.isArray(transactions) ? transactions : [],
          salaryPlans: Array.isArray(salaryPlans) ? salaryPlans : [],
          investments: Array.isArray(investments) ? investments : [],
          investmentActivities: Array.isArray(investmentActivities)
            ? investmentActivities
            : [],
          insurancePolicies: Array.isArray(insurancePolicies)
            ? insurancePolicies
            : [],
        });
      }
    };
    const failRequest = (error: DOMException | null, message: string) => {
      if (failed) return;
      failed = true;
      database.close();
      reject(error ?? new Error(message));
    };

    accountsRequest.onsuccess = () => {
      accounts = accountsRequest.result;
      completeRequest();
    };
    accountsRequest.onerror = () =>
      failRequest(accountsRequest.error, 'Could not read backup data.');
    transactionsRequest.onsuccess = () => {
      transactions = transactionsRequest.result;
      completeRequest();
    };
    transactionsRequest.onerror = () =>
      failRequest(transactionsRequest.error, 'Could not read backup data.');
    salaryPlansRequest.onsuccess = () => {
      salaryPlans = salaryPlansRequest.result;
      completeRequest();
    };
    salaryPlansRequest.onerror = () =>
      failRequest(salaryPlansRequest.error, 'Could not read backup data.');
    investmentsRequest.onsuccess = () => {
      investments = investmentsRequest.result;
      completeRequest();
    };
    investmentsRequest.onerror = () =>
      failRequest(investmentsRequest.error, 'Could not read backup data.');
    investmentActivitiesRequest.onsuccess = () => {
      investmentActivities = investmentActivitiesRequest.result;
      completeRequest();
    };
    investmentActivitiesRequest.onerror = () =>
      failRequest(investmentActivitiesRequest.error, 'Could not read backup data.');
    insurancePoliciesRequest.onsuccess = () => {
      insurancePolicies = insurancePoliciesRequest.result;
      completeRequest();
    };
    insurancePoliciesRequest.onerror = () =>
      failRequest(insurancePoliciesRequest.error, 'Could not read backup data.');
    transaction.onerror = () =>
      failRequest(transaction.error, 'Could not read backup data.');
    transaction.onabort = () =>
      failRequest(transaction.error, 'Reading backup data was interrupted.');
  });
}

async function writeTransactionAndAccounts(
  transactions: StoredTransaction[],
  accounts: StoredAccount[]
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(accounts, ACCOUNTS_KEY);
    store.put(transactions, TRANSACTIONS_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not save the transaction.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Saving the transaction was interrupted.'));
    };
  });
}

async function writeSalaryScheduleToIndexedDB(
  plans: StoredSalaryPlan[],
  transactions: StoredTransaction[],
  accounts: StoredAccount[]
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(plans, SALARY_PLANS_KEY);
    store.put(transactions, TRANSACTIONS_KEY);
    store.put(accounts, ACCOUNTS_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not save salary entries.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Saving salary entries was interrupted.'));
    };
  });
}

async function writeAllLocalDataToIndexedDB(
  snapshot: LocalDataSnapshot
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(snapshot.accounts, ACCOUNTS_KEY);
    store.put(snapshot.transactions, TRANSACTIONS_KEY);
    store.put(snapshot.salaryPlans, SALARY_PLANS_KEY);
    store.put(snapshot.investments, INVESTMENTS_KEY);
    store.put(snapshot.investmentActivities, INVESTMENT_ACTIVITIES_KEY);
    store.put(snapshot.insurancePolicies, INSURANCE_POLICIES_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not restore the backup.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Restoring the backup was interrupted.'));
    };
  });
}

async function writeInvestmentLedgerToIndexedDB(
  accounts: StoredAccount[],
  investments: StoredInvestment[],
  activities: StoredInvestmentActivity[]
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(accounts, ACCOUNTS_KEY);
    store.put(investments, INVESTMENTS_KEY);
    store.put(activities, INVESTMENT_ACTIVITIES_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not save investment activity.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Saving investment activity was interrupted.'));
    };
  });
}

async function writeInsuranceLedgerToIndexedDB(
  accounts: StoredAccount[],
  transactions: StoredTransaction[],
  policies: StoredInsurancePolicy[]
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    store.put(accounts, ACCOUNTS_KEY);
    store.put(transactions, TRANSACTIONS_KEY);
    store.put(policies, INSURANCE_POLICIES_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not save insurance payment.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Saving insurance payment was interrupted.'));
    };
  });
}

async function writeInsurancePoliciesToIndexedDB(
  policies: StoredInsurancePolicy[]
): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(policies, INSURANCE_POLICIES_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not save insurance settings.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Saving insurance settings was interrupted.'));
    };
  });
}

async function writeSalaryPlansToIndexedDB(plans: StoredSalaryPlan[]): Promise<void> {
  const database = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite');
    transaction.objectStore(STORE_NAME).put(plans, SALARY_PLANS_KEY);

    transaction.oncomplete = () => {
      database.close();
      resolve();
    };

    transaction.onerror = () => {
      database.close();
      reject(transaction.error ?? new Error('Could not save salary settings.'));
    };

    transaction.onabort = () => {
      database.close();
      reject(transaction.error ?? new Error('Saving salary settings was interrupted.'));
    };
  });
}

export async function loadAccounts(): Promise<StoredAccount[]> {
  if (Platform.OS === 'web') {
    return readFromIndexedDB();
  }

  const savedValue = await AsyncStorage.getItem(NATIVE_STORAGE_KEY);
  if (!savedValue) return [];

  const parsed: unknown = JSON.parse(savedValue);
  return Array.isArray(parsed) ? (parsed as StoredAccount[]) : [];
}

export async function loadTransactions(): Promise<StoredTransaction[]> {
  if (Platform.OS === 'web') {
    return readTransactionsFromIndexedDB();
  }

  const savedValue = await AsyncStorage.getItem(NATIVE_TRANSACTIONS_STORAGE_KEY);
  if (!savedValue) return [];

  const parsed: unknown = JSON.parse(savedValue);
  return Array.isArray(parsed) ? (parsed as StoredTransaction[]) : [];
}

export async function loadSalaryPlans(): Promise<StoredSalaryPlan[]> {
  if (Platform.OS === 'web') {
    return readSalaryPlansFromIndexedDB();
  }

  const savedValue = await AsyncStorage.getItem(NATIVE_SALARY_PLANS_STORAGE_KEY);
  if (!savedValue) return [];

  const parsed: unknown = JSON.parse(savedValue);
  return Array.isArray(parsed) ? (parsed as StoredSalaryPlan[]) : [];
}

export async function loadInvestments(): Promise<StoredInvestment[]> {
  if (Platform.OS === 'web') {
    return readArrayFromIndexedDB<StoredInvestment>(
      INVESTMENTS_KEY,
      'Could not read investments.'
    );
  }

  const savedValue = await AsyncStorage.getItem(NATIVE_INVESTMENTS_STORAGE_KEY);
  if (!savedValue) return [];

  const parsed: unknown = JSON.parse(savedValue);
  return Array.isArray(parsed) ? (parsed as StoredInvestment[]) : [];
}

export async function loadInvestmentActivities(): Promise<StoredInvestmentActivity[]> {
  if (Platform.OS === 'web') {
    return readArrayFromIndexedDB<StoredInvestmentActivity>(
      INVESTMENT_ACTIVITIES_KEY,
      'Could not read investment activity.'
    );
  }

  const savedValue = await AsyncStorage.getItem(
    NATIVE_INVESTMENT_ACTIVITIES_STORAGE_KEY
  );
  if (!savedValue) return [];

  const parsed: unknown = JSON.parse(savedValue);
  return Array.isArray(parsed) ? (parsed as StoredInvestmentActivity[]) : [];
}

export async function loadInsurancePolicies(): Promise<StoredInsurancePolicy[]> {
  if (Platform.OS === 'web') {
    return readArrayFromIndexedDB<StoredInsurancePolicy>(
      INSURANCE_POLICIES_KEY,
      'Could not read insurance policies.'
    );
  }

  const savedValue = await AsyncStorage.getItem(NATIVE_INSURANCE_POLICIES_STORAGE_KEY);
  if (!savedValue) return [];

  const parsed: unknown = JSON.parse(savedValue);
  return Array.isArray(parsed) ? (parsed as StoredInsurancePolicy[]) : [];
}

export async function loadLocalDataSnapshot(): Promise<LocalDataSnapshot> {
  if (Platform.OS === 'web') {
    return readLocalDataFromIndexedDB();
  }

  const values = await AsyncStorage.multiGet([
    NATIVE_STORAGE_KEY,
    NATIVE_TRANSACTIONS_STORAGE_KEY,
    NATIVE_SALARY_PLANS_STORAGE_KEY,
    NATIVE_INVESTMENTS_STORAGE_KEY,
    NATIVE_INVESTMENT_ACTIVITIES_STORAGE_KEY,
    NATIVE_INSURANCE_POLICIES_STORAGE_KEY,
  ]);
  const getArray = <T>(key: string): T[] => {
    const savedValue = values.find(([savedKey]) => savedKey === key)?.[1];
    if (!savedValue) return [];
    const parsed: unknown = JSON.parse(savedValue);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  };

  return {
    accounts: getArray<StoredAccount>(NATIVE_STORAGE_KEY),
    transactions: getArray<StoredTransaction>(NATIVE_TRANSACTIONS_STORAGE_KEY),
    salaryPlans: getArray<StoredSalaryPlan>(NATIVE_SALARY_PLANS_STORAGE_KEY),
    investments: getArray<StoredInvestment>(NATIVE_INVESTMENTS_STORAGE_KEY),
    investmentActivities: getArray<StoredInvestmentActivity>(
      NATIVE_INVESTMENT_ACTIVITIES_STORAGE_KEY
    ),
    insurancePolicies: getArray<StoredInsurancePolicy>(
      NATIVE_INSURANCE_POLICIES_STORAGE_KEY
    ),
  };
}

export async function saveAccounts(accounts: StoredAccount[]): Promise<void> {
  if (Platform.OS === 'web') {
    await writeToIndexedDB(accounts);
    return;
  }

  await AsyncStorage.setItem(NATIVE_STORAGE_KEY, JSON.stringify(accounts));
}

export async function saveSalaryPlans(plans: StoredSalaryPlan[]): Promise<void> {
  if (Platform.OS === 'web') {
    await writeSalaryPlansToIndexedDB(plans);
    return;
  }

  await AsyncStorage.setItem(NATIVE_SALARY_PLANS_STORAGE_KEY, JSON.stringify(plans));
}

export async function saveInvestmentLedger(
  accounts: StoredAccount[],
  investments: StoredInvestment[],
  activities: StoredInvestmentActivity[]
): Promise<void> {
  if (Platform.OS === 'web') {
    await writeInvestmentLedgerToIndexedDB(accounts, investments, activities);
    return;
  }

  await AsyncStorage.multiSet([
    [NATIVE_STORAGE_KEY, JSON.stringify(accounts)],
    [NATIVE_INVESTMENTS_STORAGE_KEY, JSON.stringify(investments)],
    [NATIVE_INVESTMENT_ACTIVITIES_STORAGE_KEY, JSON.stringify(activities)],
  ]);
}

export async function saveInsuranceLedger(
  accounts: StoredAccount[],
  transactions: StoredTransaction[],
  policies: StoredInsurancePolicy[]
): Promise<void> {
  if (Platform.OS === 'web') {
    await writeInsuranceLedgerToIndexedDB(accounts, transactions, policies);
    return;
  }

  await AsyncStorage.multiSet([
    [NATIVE_STORAGE_KEY, JSON.stringify(accounts)],
    [NATIVE_TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions)],
    [NATIVE_INSURANCE_POLICIES_STORAGE_KEY, JSON.stringify(policies)],
  ]);
}

export async function saveInsurancePolicies(
  policies: StoredInsurancePolicy[]
): Promise<void> {
  if (Platform.OS === 'web') {
    await writeInsurancePoliciesToIndexedDB(policies);
    return;
  }

  await AsyncStorage.setItem(
    NATIVE_INSURANCE_POLICIES_STORAGE_KEY,
    JSON.stringify(policies)
  );
}

export async function replaceAllLocalData(
  snapshot: LocalDataSnapshot
): Promise<void> {
  if (Platform.OS === 'web') {
    await writeAllLocalDataToIndexedDB(snapshot);
    return;
  }

  await AsyncStorage.multiSet([
    [NATIVE_STORAGE_KEY, JSON.stringify(snapshot.accounts)],
    [NATIVE_TRANSACTIONS_STORAGE_KEY, JSON.stringify(snapshot.transactions)],
    [NATIVE_SALARY_PLANS_STORAGE_KEY, JSON.stringify(snapshot.salaryPlans)],
    [NATIVE_INVESTMENTS_STORAGE_KEY, JSON.stringify(snapshot.investments)],
    [
      NATIVE_INVESTMENT_ACTIVITIES_STORAGE_KEY,
      JSON.stringify(snapshot.investmentActivities),
    ],
    [NATIVE_INSURANCE_POLICIES_STORAGE_KEY, JSON.stringify(snapshot.insurancePolicies)],
  ]);
}

export async function saveTransactionAndAccounts(
  transactions: StoredTransaction[],
  accounts: StoredAccount[]
): Promise<void> {
  if (Platform.OS === 'web') {
    await writeTransactionAndAccounts(transactions, accounts);
    return;
  }

  await AsyncStorage.multiSet([
    [NATIVE_STORAGE_KEY, JSON.stringify(accounts)],
    [NATIVE_TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions)],
  ]);
}

export async function saveSalaryScheduleChanges(
  plans: StoredSalaryPlan[],
  transactions: StoredTransaction[],
  accounts: StoredAccount[]
): Promise<void> {
  if (Platform.OS === 'web') {
    await writeSalaryScheduleToIndexedDB(plans, transactions, accounts);
    return;
  }

  await AsyncStorage.multiSet([
    [NATIVE_SALARY_PLANS_STORAGE_KEY, JSON.stringify(plans)],
    [NATIVE_TRANSACTIONS_STORAGE_KEY, JSON.stringify(transactions)],
    [NATIVE_STORAGE_KEY, JSON.stringify(accounts)],
  ]);
}