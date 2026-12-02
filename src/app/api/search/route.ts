import { NextRequest, NextResponse } from "next/server";
import { BOOK_STATUS_FILTERS, type BookStatusFilter, listGenres, searchBooks } from "@/lib/bookSearch";

function parseYear(value: string | null): number | undefined | "invalid" {
  if (!value) return undefined;
  const year = Number(value);
  return Number.isInteger(year) && year >= 1 && year <= 9999 ? year : "invalid";
}

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const startYear = parseYear(params.get("startYear"));
    const endYear = parseYear(params.get("endYear"));
    const statusParam = params.get("status") ?? "";
    const status = (BOOK_STATUS_FILTERS as readonly string[]).includes(statusParam)
      ? (statusParam as BookStatusFilter)
      : undefined;

    if (statusParam && statusParam !== "All" && !status) {
      return NextResponse.json({ error: "Unknown status filter." }, { status: 400 });
    }

    if (
      startYear === "invalid" ||
      endYear === "invalid" ||
      (startYear !== undefined && endYear !== undefined && startYear > endYear)
    ) {
      return NextResponse.json({ error: "Invalid publication year range." }, { status: 400 });
    }

    const [{ total, books }, genres] = await Promise.all([
      searchBooks({
        query: params.get("query") ?? "",
        title: params.get("title") ?? "",
        author: params.get("author") ?? "",
        isbn: params.get("isbn") ?? "",
        genre: params.get("genre") ?? "",
        status,
        startYear,
        endYear,
      }),
      listGenres(),
    ]);

    return NextResponse.json({ total, books, genres });
  } catch (error) {
    console.error("Catalog search error:", error);
    return NextResponse.json({ error: "Unable to search the catalog." }, { status: 500 });
  }
}
