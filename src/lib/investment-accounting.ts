import type {
  StoredAccount,
  StoredInvestment,
} from '@/lib/account-storage';

export type InvestmentAction = 'Contribution' | 'Withdrawal' | 'Value update';

export type InvestmentBalanceUpdate = {
  accounts: StoredAccount[];
  investments: StoredInvestment[];
  investment: StoredInvestment;
  account?: StoredAccount;
  currentValueAfter: number;
};

export function applyInvestmentBalanceChange(
  accounts: StoredAccount[],
  investments: StoredInvestment[],
  investmentId: string,
  action: InvestmentAction,
  amount: number,
  accountId?: string
): InvestmentBalanceUpdate {
  if (!Number.isFinite(amount) || (action === 'Value update' ? amount < 0 : amount <= 0)) {
    throw new Error(
      action === 'Value update'
        ? 'Enter a valid current value (zero or more).'
        : 'Enter an amount greater than zero.'
    );
  }

  const investment = investments.find((item) => item.id === investmentId);
  if (!investment) {
    throw new Error('This investment is no longer available. Reload and try again.');
  }

  const isMoneyMovement = action === 'Contribution' || action === 'Withdrawal';
  const account = isMoneyMovement
    ? accounts.find((item) => item.id === accountId)
    : undefined;
  if (isMoneyMovement && !account) {
    throw new Error('Choose the money account used for this activity.');
  }

  if (action === 'Contribution' && account && account.balance < amount) {
    throw new Error(
      'That account does not have enough balance. Update its balance or choose another account.'
    );
  }
  if (action === 'Withdrawal' && amount > investment.currentValue) {
    throw new Error('The withdrawal cannot be greater than the current investment value.');
  }

  const currentValueAfter =
    action === 'Contribution'
      ? investment.currentValue + amount
      : action === 'Withdrawal'
        ? investment.currentValue - amount
        : amount;
  const updatedAccounts =
    account && action === 'Contribution'
      ? accounts.map((item) =>
          item.id === account.id ? { ...item, balance: item.balance - amount } : item
        )
      : account && action === 'Withdrawal'
        ? accounts.map((item) =>
            item.id === account.id ? { ...item, balance: item.balance + amount } : item
          )
        : accounts;
  const updatedInvestments = investments.map((item) =>
    item.id === investment.id ? { ...item, currentValue: currentValueAfter } : item
  );

  return {
    accounts: updatedAccounts,
    investments: updatedInvestments,
    investment,
    ...(account ? { account } : {}),
    currentValueAfter,
  };
}
