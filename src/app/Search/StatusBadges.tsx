interface Counts {
  copies: number;
  onShelf: number;
  checkedOut: number;
  onHold: number;
}

const badge = "inline-block rounded-full px-3 py-1 text-xs font-semibold";

// One badge per status the book's copies are in. A book with no copy in circulation (none at all,
// or only copies taken off the shelves) isn't on any shelf.
export function StatusBadges({ book }: { book: Counts }) {
  if (book.copies === 0 || book.onShelf + book.checkedOut + book.onHold === 0) {
    return <span className={`${badge} bg-slate-200 text-slate-700`}>Not on a shelf</span>;
  }
  return (
    <>
      {book.onShelf > 0 && (
        <span className={`${badge} bg-green-100 text-green-800`}>On shelf ({book.onShelf})</span>
      )}
      {book.checkedOut > 0 && (
        <span className={`${badge} bg-red-100 text-red-800`}>Checked out ({book.checkedOut})</span>
      )}
      {book.onHold > 0 && (
        <span className={`${badge} bg-amber-100 text-amber-800`}>On hold ({book.onHold})</span>
      )}
    </>
  );
}
