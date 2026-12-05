import type { StoredAccount, StoredTransaction } from '@/lib/account-storage';

export type LoanBalance = {
  loan: StoredTransaction;
  outstanding: number;
};

export function getAccountBalanceEffect(transaction: StoredTransaction) {
  if (
    transaction.voided ||
    !transaction.accountId ||
    transaction.paymentMethod === 'Credit card'
  ) {
    return 0;
  }

  return transaction.type === 'Income' || transaction.type === 'Repayment'
    ? transaction.amount
    : -transaction.amount;
}

export function reconcileAccountBalances(
  accounts: StoredAccount[],
  previous: StoredTransaction | undefined,
  next: StoredTransaction | undefined
) {
  return accounts.map((account) => {
    const reversePrevious =
      previous?.accountId === account.id
        ? -getAccountBalanceEffect(previous)
        : 0;
    const applyNext =
      next?.accountId === account.id ? getAccountBalanceEffect(next) : 0;
    const balanceChange = reversePrevious + applyNext;

    return balanceChange
      ? { ...account, balance: account.balance + balanceChange }
      : account;
  });
}

export function getLoanRepaymentTotal(
  transactions: StoredTransaction[],
  loanId: string
) {
  return transactions
    .filter(
      (transaction) =>
        !transaction.voided &&
        transaction.type === 'Repayment' &&
        transaction.loanId === loanId
    )
    .reduce((total, transaction) => total + transaction.amount, 0);
}

export function getOutstandingLoans(transactions: StoredTransaction[]): LoanBalance[] {
  return transactions
    .filter((transaction) => !transaction.voided && transaction.type === 'Lent')
    .map((loan) => ({
      loan,
      outstanding: Math.max(
        0,
        loan.amount - getLoanRepaymentTotal(transactions, loan.id)
      ),
    }))
    .filter(({ outstanding }) => outstanding > 0);
}

export function getRepayableLoans(
  transactions: StoredTransaction[],
  editingTransaction?: StoredTransaction
): LoanBalance[] {
  return transactions
    .filter((transaction) => !transaction.voided && transaction.type === 'Lent')
    .map((loan) => {
      const currentRepayment =
        editingTransaction?.type === 'Repayment' &&
        editingTransaction.loanId === loan.id
          ? editingTransaction.amount
          : 0;

      return {
        loan,
        outstanding:
          loan.amount -
          getLoanRepaymentTotal(transactions, loan.id) +
          currentRepayment,
      };
    })
    .filter(({ outstanding }) => outstanding > 0);
}
