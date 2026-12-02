-- Lets a copy be in the library but not on any shelf ("removed from the shelves"):
--  * book_copy.shelfID may be NULL
--  * book_copy.status may also be 'offShelf'
-- Both only loosen the existing rules; existing rows are unchanged. Safe to run repeatedly.
IF COLUMNPROPERTY(OBJECT_ID('dbo.book_copy'), 'shelfID', 'AllowsNull') = 0
  ALTER TABLE dbo.book_copy ALTER COLUMN shelfID int NULL;

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_book_copy_status_v2')
BEGIN
  DECLARE @old sysname = (
    SELECT TOP 1 name FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.book_copy')
      AND definition LIKE '%onLoanAndOnHold%');
  IF @old IS NOT NULL EXEC('ALTER TABLE dbo.book_copy DROP CONSTRAINT ' + @old);
  ALTER TABLE dbo.book_copy ADD CONSTRAINT CK_book_copy_status_v2
    CHECK (status IN ('onShelf', 'onLoan', 'onHold', 'onLoanAndOnHold', 'offShelf'));
END
