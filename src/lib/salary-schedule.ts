import {
  loadAccounts,
  loadSalaryPlans,
  loadTransactions,
  saveSalaryScheduleChanges,
  type StoredSalaryPlan,
  type StoredTransaction,
} from '@/lib/account-storage';

let activeSalaryProcessing: Promise<void> | null = null;
let salaryProcessingPauseCount = 0;

export async function withSalaryProcessingPaused<T>(
  operation: () => Promise<T>
): Promise<T> {
  salaryProcessingPauseCount += 1;
  try {
    if (activeSalaryProcessing) {
      try {
        await activeSalaryProcessing;
      } catch (error) {
        console.error('Scheduled salary processing failed before a local data operation:', error);
      }
    }

    return await operation();
  } finally {
    salaryProcessingPauseCount -= 1;
  }
}

function formatLocalDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getNextMonthKey(monthKey: string) {
  const [yearText, monthText] = monthKey.split('-');
  const year = Number(yearText);
  const month = Number(monthText);

  if (!/^\d{4}-\d{2}$/.test(monthKey) || month < 1 || month > 12) {
    throw new Error('Salary schedule contains an invalid month.');
  }

  const next = new Date(year, month, 1);
  return getMonthKey(next);
}

export function getLegacySalaryDueDateForMonth(monthKey: string, holidays: string[]) {
  const [yearText, monthText] = monthKey.split('-');
  const year = Number(yearText);
  const month = Number(monthText);

  if (!/^\d{4}-\d{2}$/.test(monthKey) || month < 1 || month > 12) {
    throw new Error('Salary schedule contains an invalid month.');
  }

  const holidayDates = new Set(holidays);
  const previousMonth = new Date(year, month - 2, 1);
  const date = new Date(year, month - 1, 0);
  let workingDaysFound = 0;

  while (
    date.getFullYear() === previousMonth.getFullYear() &&
    date.getMonth() === previousMonth.getMonth() &&
    workingDaysFound < 2
  ) {
    if (
      date.getDay() !== 0 &&
      date.getDay() !== 6 &&
      !holidayDates.has(formatLocalDate(date))
    ) {
      workingDaysFound += 1;
    }

    if (workingDaysFound < 2) date.setDate(date.getDate() - 1);
  }

  if (workingDaysFound < 2) {
    throw new Error(`Fewer than two working days are available before ${monthKey}.`);
  }

  return formatLocalDate(date);
}

export function getSalaryPlanSchedule(
  plan: Pick<StoredSalaryPlan, 'dayOfMonth' | 'holidays' | 'startMonth'>,
  referenceMonth: string
) {
  if (plan.dayOfMonth !== undefined) {
    return { dayOfMonth: plan.dayOfMonth, startMonth: plan.startMonth };
  }

  const today = formatLocalDate(new Date());
  let legacyMonth = referenceMonth;
  const currentLegacyDueDate = getLegacySalaryDueDateForMonth(
    referenceMonth,
    plan.holidays ?? []
  );
  const now = new Date();
  if (referenceMonth === getMonthKey(now) && currentLegacyDueDate < today) {
    legacyMonth = getNextMonthKey(referenceMonth);
  }
  if (plan.startMonth > legacyMonth) {
    legacyMonth = plan.startMonth;
  }
  const legacyDueDate = getLegacySalaryDueDateForMonth(
    legacyMonth,
    plan.holidays ?? []
  );
  const [year, month, day] = legacyDueDate.split('-').map(Number);
  return {
    dayOfMonth: day,
    startMonth: getMonthKey(new Date(year, month - 1, day)),
  };
}

export function getSalaryDayOfMonth(
  plan: Pick<StoredSalaryPlan, 'dayOfMonth' | 'holidays' | 'startMonth'>,
  referenceMonth: string
) {
  return getSalaryPlanSchedule(plan, referenceMonth).dayOfMonth;
}

export function getSalaryDueDateForMonth(monthKey: string, dayOfMonth: number) {
  const [yearText, monthText] = monthKey.split('-');
  const year = Number(yearText);
  const month = Number(monthText);

  if (
    !/^\d{4}-\d{2}$/.test(monthKey) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(dayOfMonth) ||
    dayOfMonth < 1 ||
    dayOfMonth > 31
  ) {
    throw new Error('Salary schedule contains an invalid date.');
  }

  const lastDay = new Date(year, month, 0).getDate();
  return formatLocalDate(new Date(year, month - 1, Math.min(dayOfMonth, lastDay)));
}

async function applyDueSalaryPlans(now: Date) {
  const [accounts, transactions, plans] = await Promise.all([
    loadAccounts(),
    loadTransactions(),
    loadSalaryPlans(),
  ]);
  const today = formatLocalDate(now);
  const currentMonth = getMonthKey(now);
  const updatedAccounts = accounts.map((account) => ({ ...account }));
  const updatedTransactions = [...transactions];
  const updatedPlans = plans.map((plan) => {
    const schedule = getSalaryPlanSchedule(plan, currentMonth);
    return {
      ...plan,
      dayOfMonth: schedule.dayOfMonth,
      startMonth: schedule.startMonth,
    };
  });
  let changed = false;

  if (
    plans.some(
      (plan, index) =>
        plan.dayOfMonth !== updatedPlans[index].dayOfMonth ||
        plan.startMonth !== updatedPlans[index].startMonth
    )
  ) changed = true;

  for (const plan of updatedPlans) {
    if (!plan.enabled) continue;

    const accountIndex = updatedAccounts.findIndex(
      (account) => account.id === plan.accountId && account.type === 'Bank'
    );
    if (accountIndex < 0) {
      throw new Error(`Salary account for "${plan.name}" is unavailable. Update it in Settings.`);
    }
    if (!Number.isFinite(plan.amount) || plan.amount <= 0) {
      throw new Error(`Salary amount for "${plan.name}" is invalid. Update it in Settings.`);
    }

    const salaryDay = plan.dayOfMonth;
    if (
      salaryDay === undefined ||
      !Number.isInteger(salaryDay) ||
      salaryDay < 1 ||
      salaryDay > 31
    ) {
      throw new Error(`Salary date for "${plan.name}" is invalid. Update it in Settings.`);
    }

    let month = plan.startMonth;
    while (month <= currentMonth) {
      const dueDate = getSalaryDueDateForMonth(month, salaryDay);
      const transactionId = `salary-${plan.id}-pay-${month}`;
      const legacyTransactionId = `salary-${plan.id}-${getNextMonthKey(month)}`;
      if (
        dueDate <= today &&
        !updatedTransactions.some(
          (transaction) =>
            transaction.id === transactionId ||
            transaction.id === legacyTransactionId
        )
      ) {
        const account = updatedAccounts[accountIndex];
        const accountName = `${account.name} · ${account.bankName || 'Bank'}${
          account.lastFour ? ` · •••• ${account.lastFour}` : ''
        }`;
        const [year, monthNumber, day] = dueDate.split('-').map(Number);
        const newTransaction: StoredTransaction = {
          id: transactionId,
          type: 'Income',
          amount: plan.amount,
          description: `Salary - ${plan.name}`,
          paymentMethod: 'Bank transfer',
          accountId: account.id,
          accountName,
          createdAt: new Date(year, monthNumber - 1, day, 12).toISOString(),
        };

        updatedAccounts[accountIndex] = {
          ...account,
          balance: account.balance + plan.amount,
        };
        updatedTransactions.push(newTransaction);
        changed = true;
      }

      month = getNextMonthKey(month);
    }
  }

  if (changed) {
    await saveSalaryScheduleChanges(
      updatedPlans,
      updatedTransactions.sort(
        (first, second) =>
          new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime()
      ),
      updatedAccounts
    );
  }
}

export function processDueSalaryPlans(now = new Date()) {
  if (salaryProcessingPauseCount > 0) return Promise.resolve();
  if (activeSalaryProcessing) return activeSalaryProcessing;

  const processing = applyDueSalaryPlans(now);
  const guardedProcessing = processing.finally(() => {
    activeSalaryProcessing = null;
  });
  activeSalaryProcessing = guardedProcessing;
  return guardedProcessing;
}
