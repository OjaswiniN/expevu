import type {
  LocalDataSnapshot,
  StoredAccount,
  StoredInvestment,
  StoredInvestmentActivity,
  StoredInsurancePolicy,
  StoredRecurringContribution,
  StoredSalaryPlan,
  StoredTransaction,
} from '@/lib/account-storage';

const APP_ID = 'myexpenseapp';
const BACKUP_VERSION = 3;
export const MAX_BACKUP_SIZE_BYTES = 25 * 1024 * 1024;

export type LocalBackup = LocalDataSnapshot & {
  appId: typeof APP_ID;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isValidDate(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && Number.isFinite(Date.parse(value));
}

function isValidDateKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isValidMonthKey(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

function isStoredAccount(value: unknown): value is StoredAccount {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.type === 'Bank' || value.type === 'Wallet' || value.type === 'Cash') &&
    typeof value.balance === 'number' &&
    Number.isFinite(value.balance) &&
    typeof value.detail === 'string' &&
    isOptionalString(value.bankName) &&
    isOptionalString(value.lastFour)
  );
}

function isStoredTransaction(value: unknown): value is StoredTransaction {
  if (!isRecord(value)) return false;
  const validType =
    value.type === 'Income' ||
    value.type === 'Expense' ||
    value.type === 'Lent' ||
    value.type === 'Repayment';
  const validPaymentMethod =
    value.paymentMethod === 'UPI' ||
    value.paymentMethod === 'Cash' ||
    value.paymentMethod === 'Debit card' ||
    value.paymentMethod === 'Credit card' ||
    value.paymentMethod === 'Bank transfer' ||
    value.paymentMethod === 'Other';

  return (
    typeof value.id === 'string' &&
    validType &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    value.amount > 0 &&
    typeof value.description === 'string' &&
    validPaymentMethod &&
    isOptionalString(value.paymentMethodDetail) &&
    isOptionalString(value.accountId) &&
    isOptionalString(value.accountName) &&
    isOptionalString(value.personName) &&
    isOptionalString(value.reason) &&
    isOptionalString(value.loanId) &&
    (value.voided === undefined || typeof value.voided === 'boolean') &&
    isValidDate(value.createdAt)
  );
}

function isStoredSalaryPlan(value: unknown): value is StoredSalaryPlan {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    value.amount > 0 &&
    typeof value.accountId === 'string' &&
    (value.dayOfMonth === undefined ||
      (Number.isInteger(value.dayOfMonth) &&
        Number(value.dayOfMonth) >= 1 &&
        Number(value.dayOfMonth) <= 31)) &&
    (value.holidays === undefined ||
      (Array.isArray(value.holidays) && value.holidays.every(isValidDateKey))) &&
    isValidMonthKey(value.startMonth) &&
    typeof value.enabled === 'boolean'
  );
}

function isStoredRecurringContribution(
  value: unknown
): value is StoredRecurringContribution {
  if (!isRecord(value)) return false;
  return (
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    value.amount > 0 &&
    typeof value.accountId === 'string' &&
    (value.frequency === 'Weekly' ||
      value.frequency === 'Monthly' ||
      value.frequency === 'Yearly' ||
      value.frequency === 'One time') &&
    isValidDateKey(value.startDate) &&
    isValidDateKey(value.nextDueDate) &&
    typeof value.enabled === 'boolean'
  );
}

function isStoredInvestment(value: unknown): value is StoredInvestment {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (value.category === 'Mutual Funds' ||
      value.category === 'PPF' ||
      value.category === 'RD' ||
      value.category === 'Others') &&
    typeof value.currentValue === 'number' &&
    Number.isFinite(value.currentValue) &&
    value.currentValue >= 0 &&
    (value.recurringContribution === undefined ||
      isStoredRecurringContribution(value.recurringContribution)) &&
    isValidDate(value.createdAt)
  );
}

function isStoredInsurancePolicy(value: unknown): value is StoredInsurancePolicy {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    value.amount > 0 &&
    (value.frequency === 'Weekly' ||
      value.frequency === 'Monthly' ||
      value.frequency === 'Yearly') &&
    typeof value.accountId === 'string' &&
    isValidDateKey(value.startDate) &&
    isValidDateKey(value.nextDueDate) &&
    isOptionalString(value.paidBy) &&
    typeof value.enabled === 'boolean' &&
    isValidDate(value.createdAt)
  );
}

function isStoredInvestmentActivity(
  value: unknown
): value is StoredInvestmentActivity {
  if (!isRecord(value)) return false;
  const validType =
    value.type === 'Opening value' ||
    value.type === 'Contribution' ||
    value.type === 'Withdrawal' ||
    value.type === 'Value update';
  return (
    typeof value.id === 'string' &&
    typeof value.investmentId === 'string' &&
    validType &&
    typeof value.amount === 'number' &&
    Number.isFinite(value.amount) &&
    (value.type === 'Value update' ? value.amount >= 0 : value.amount > 0) &&
    typeof value.currentValueAfter === 'number' &&
    Number.isFinite(value.currentValueAfter) &&
    value.currentValueAfter >= 0 &&
    isOptionalString(value.accountId) &&
    isOptionalString(value.accountName) &&
    isOptionalString(value.note) &&
    (value.type !== 'Contribution' &&
    value.type !== 'Withdrawal'
      ? true
      : typeof value.accountId === 'string' &&
        typeof value.accountName === 'string') &&
    isValidDate(value.createdAt)
  );
}

function hasUniqueIds(items: { id: string }[]): boolean {
  return (
    items.every((item) => item.id.trim().length > 0) &&
    new Set(items.map((item) => item.id)).size === items.length
  );
}

export function createLocalBackup(
  snapshot: LocalDataSnapshot,
  exportedAt = new Date().toISOString()
): LocalBackup {
  return {
    appId: APP_ID,
    version: BACKUP_VERSION,
    exportedAt,
    accounts: snapshot.accounts,
    transactions: snapshot.transactions,
    salaryPlans: snapshot.salaryPlans,
    investments: snapshot.investments,
    investmentActivities: snapshot.investmentActivities,
    insurancePolicies: snapshot.insurancePolicies,
  };
}

export function parseLocalBackup(contents: string): LocalBackup {
  if (contents.length > MAX_BACKUP_SIZE_BYTES) {
    throw new Error('This backup is too large to import.');
  }

  let value: unknown;
  try {
    value = JSON.parse(contents.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('This file is not valid JSON.');
  }

  if (
    !isRecord(value) ||
    value.appId !== APP_ID ||
    (value.version !== 1 && value.version !== 2 && value.version !== BACKUP_VERSION) ||
    !isValidDate(value.exportedAt) ||
    !Array.isArray(value.accounts) ||
    !Array.isArray(value.transactions) ||
    !Array.isArray(value.salaryPlans)
  ) {
    throw new Error('This file is not a supported MyExpense backup.');
  }

  const investmentsValue =
    value.version === 1 && value.investments === undefined ? [] : value.investments;
  const investmentActivitiesValue =
    value.version === 1 && value.investmentActivities === undefined
      ? []
      : value.investmentActivities;
  const insurancePoliciesValue =
    value.version < 3 && value.insurancePolicies === undefined
      ? []
      : value.insurancePolicies;

  if (
    !value.accounts.every(isStoredAccount) ||
    !value.transactions.every(isStoredTransaction) ||
    !value.salaryPlans.every(isStoredSalaryPlan) ||
    !Array.isArray(investmentsValue) ||
    !investmentsValue.every(isStoredInvestment) ||
    !Array.isArray(investmentActivitiesValue) ||
    !investmentActivitiesValue.every(isStoredInvestmentActivity) ||
    !Array.isArray(insurancePoliciesValue) ||
    !insurancePoliciesValue.every(isStoredInsurancePolicy)
  ) {
    throw new Error('The backup contains invalid or incomplete finance data.');
  }

  const snapshot: LocalDataSnapshot = {
    accounts: value.accounts,
    transactions: value.transactions,
    salaryPlans: value.salaryPlans,
    investments: investmentsValue,
    investmentActivities: investmentActivitiesValue,
    insurancePolicies: insurancePoliciesValue,
  };
  if (
    !hasUniqueIds(snapshot.accounts) ||
    !hasUniqueIds(snapshot.transactions) ||
    !hasUniqueIds(snapshot.salaryPlans) ||
    !hasUniqueIds(snapshot.investments) ||
    !hasUniqueIds(snapshot.investmentActivities) ||
    !hasUniqueIds(snapshot.insurancePolicies) ||
    snapshot.investmentActivities.some(
      (activity) =>
        !snapshot.investments.some(
          (investment) => investment.id === activity.investmentId
        )
    )
  ) {
    throw new Error('The backup contains duplicate or unmatched record IDs.');
  }

  return {
    appId: APP_ID,
    version: BACKUP_VERSION,
    exportedAt: value.exportedAt,
    ...snapshot,
  };
}

function csvCell(value: string): string {
  const safeValue = /^[\u0000-\u0020]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function formatLocalDate(value: string): string {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createTransactionsCsv(snapshot: LocalDataSnapshot): string {
  const accountsById = new Map(snapshot.accounts.map((account) => [account.id, account]));
  const investmentsById = new Map(
    snapshot.investments.map((investment) => [investment.id, investment])
  );
  const exportRows = [
    ...snapshot.transactions
      .filter((transaction) => !transaction.voided)
      .map((transaction) => {
        const account =
          transaction.accountName ??
          (transaction.accountId
            ? accountsById.get(transaction.accountId)?.name
            : undefined) ??
          '';
        return {
          timestamp: new Date(transaction.createdAt).getTime(),
          values: [
            formatLocalDate(transaction.createdAt),
            transaction.type,
            transaction.description,
            String(transaction.amount),
            transaction.paymentMethod,
            transaction.paymentMethodDetail ?? '',
            account,
            transaction.personName ?? '',
            transaction.reason ?? '',
            transaction.loanId ?? '',
            '',
            '',
          ],
        };
      }),
    ...snapshot.investmentActivities.map((activity) => {
      const investmentName =
        investmentsById.get(activity.investmentId)?.name ?? activity.investmentId;
      const account =
        activity.accountName ??
        (activity.accountId
          ? accountsById.get(activity.accountId)?.name
          : undefined) ??
        '';
      return {
        timestamp: new Date(activity.createdAt).getTime(),
        values: [
          formatLocalDate(activity.createdAt),
          `Investment ${activity.type.toLowerCase()}`,
          activity.note ?? activity.type,
          String(activity.amount),
          '',
          '',
          account,
          '',
          '',
          '',
          investmentName,
          String(activity.currentValueAfter),
        ],
      };
    }),
  ];

  const header = [
    'date',
    'type',
    'description',
    'amount',
    'payment_method',
    'payment_method_detail',
    'account',
    'person',
    'reason',
    'loan_id',
    'investment',
    'investment_value_after',
  ];
  const rows = exportRows
    .sort((first, second) => second.timestamp - first.timestamp)
    .map((row) => row.values);

  return `\uFEFF${[header, ...rows]
    .map((row) => row.map(csvCell).join(','))
    .join('\r\n')}\r\n`;
}
