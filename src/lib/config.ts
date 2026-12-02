export const MAX_SHELF_CAPACITY = 50;

export const HOLD_PERIOD_DAYS = 3;

// The submissions don't state a fine rate; change here if the team picks another.
export const FINE_PER_OVERDUE_DAY = 1;
export const MAX_LOAN_FINE = 99.99;
// account.fines is DECIMAL(4,2), so a patron's total can never exceed this.
export const MAX_ACCOUNT_FINE = 99.99;

// Circulation limits shared by the server rules and the Account page.
export const LOAN_PERIOD_DAYS = 14;
// A patron who owes more than this cannot borrow, place a hold or renew.
export const MAX_FINES_FOR_SERVICE = 5;
// A loan more than this many days past due can no longer be renewed.
export const RENEW_MAX_OVERDUE_DAYS = 14;

export const COPY_STATUS = {
  onShelf: "onShelf",
  onLoan: "onLoan",
  onHold: "onHold",
  onLoanAndOnHold: "onLoanAndOnHold",
  // In the library but taken off the shelves (no shelf); it can't be borrowed until it is shelved again.
  offShelf: "offShelf",
} as const;

export type CopyStatus = (typeof COPY_STATUS)[keyof typeof COPY_STATUS];

export function resolveCopyStatus(
  hasActiveLoan: boolean,
  hasHold: boolean,
): CopyStatus {
  if (hasActiveLoan && hasHold) return COPY_STATUS.onLoanAndOnHold;
  if (hasActiveLoan) return COPY_STATUS.onLoan;
  if (hasHold) return COPY_STATUS.onHold;
  return COPY_STATUS.onShelf;
}
