import { BookStatus } from "./BookStatus";

export interface BookCopy {
  isbn: string;
  copyNumber: number;
  shelfId: string;
  status: BookStatus;
  loanDate: string | null;
  dueDate: string | null;
  holdDate: string | null;
  loanPatronId: string | null;
  holdPatronId: string | null;
}

export function updateBookStatus(copy: BookCopy): BookCopy {
  const onLoan = copy.loanPatronId !== null;
  const onHold = copy.holdPatronId !== null;

  let status: BookStatus;

  if (onLoan && onHold) {
    status = BookStatus.ON_LOAN_AND_ON_HOLD;
  } else if (onLoan) {
    status = BookStatus.ON_LOAN;
  } else if (onHold) {
    status = BookStatus.ON_HOLD;
  } else {
    status = BookStatus.ON_SHELF;
  }

  return { ...copy, status };
}
