import { Book } from "../models/Book";
import { BookCopy } from "../models/BookCopy";
import { Shelf } from "../models/Shelf";
import { BookStatus } from "../models/BookStatus";

export const books: Book[] = [
  {
    isbn: "9780525559474",
    title: "The Midnight Library",
    authors: ["Matt Haig"],
    year: 2020,
    genre: "Fiction",
  },
  {
    isbn: "9780735211292",
    title: "Atomic Habits",
    authors: ["James Clear"],
    year: 2018,
    genre: "Self-help",
  },
  {
    isbn: "9780593135204",
    title: "Project Hail Mary",
    authors: ["Andy Weir"],
    year: 2021,
    genre: "Science Fiction",
  },
];

export const shelves: Shelf[] = [
  { shelfId: "FIC-01", name: "Fiction", location: "Fiction Section" },
  { shelfId: "SEL-02", name: "Self-help", location: "Self-help Section" },
  {
    shelfId: "SCI-01",
    name: "Science Fiction",
    location: "Science Fiction Section",
  },
];

function makeCopy(
  isbn: string,
  copyNumber: number,
  shelfId: string
): BookCopy {
  return {
    isbn,
    copyNumber,
    shelfId,
    status: BookStatus.ON_SHELF,
    loanDate: null,
    dueDate: null,
    holdDate: null,
    loanPatronId: null,
    holdPatronId: null,
  };
}

export const bookCopies: BookCopy[] = [
  makeCopy("9780525559474", 1, "FIC-01"),
  makeCopy("9780735211292", 1, "SEL-02"),
  makeCopy("9780593135204", 1, "SCI-01"),
];

export function searchByTitle(title: string): Book[] {
  return books.filter((book) =>
    book.title.toLowerCase().includes(title.trim().toLowerCase())
  );
}

export function searchByAuthor(author: string): Book[] {
  return books.filter((book) =>
    book.authors.some((name) =>
      name.toLowerCase().includes(author.trim().toLowerCase())
    )
  );
}

export function searchByYearRange(
  startYear: number,
  endYear: number
): Book[] {
  return books.filter(
    (book) => book.year >= startYear && book.year <= endYear
  );
}

export function getBookByISBN(isbn: string) {
  return books.find((book) => book.isbn === isbn);
}

export function getBookCopies(isbn: string) {
  return bookCopies.filter((copy) => copy.isbn === isbn);
}

export function getAvailableCopies(isbn: string) {
  return bookCopies.filter(
    (copy) => copy.isbn === isbn && copy.status === BookStatus.ON_SHELF
  );
}

export function getBooksByShelf(shelfId: string) {
  return bookCopies.filter((copy) => copy.shelfId === shelfId);
}

export function searchCatalog(
  title: string,
  author: string,
  startYear?: number,
  endYear?: number,
  isbn: string = ""
): Book[] {
  return books.filter((book) => {
    const matchesTitle = book.title
      .toLowerCase()
      .includes(title.trim().toLowerCase());

    const matchesAuthor =
      author.trim() === "" ||
      book.authors.some((name) =>
        name.toLowerCase().includes(author.trim().toLowerCase())
      );

    const matchesIsbn =
      isbn.trim() === "" || book.isbn.includes(isbn.trim());

    const matchesYear =
      (startYear === undefined || book.year >= startYear) &&
      (endYear === undefined || book.year <= endYear);

    return matchesTitle && matchesAuthor && matchesIsbn && matchesYear;
  });
}