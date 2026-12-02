-- Fines already paid toward a loan. loan.fines stays the total charged (Next-day processing and the
-- reports rely on it); what is still owed on the loan is fines - finesPaid.
IF COL_LENGTH('dbo.loan', 'finesPaid') IS NULL
  ALTER TABLE dbo.loan ADD finesPaid decimal(4,2) NOT NULL CONSTRAINT DF_loan_finesPaid DEFAULT 0;
