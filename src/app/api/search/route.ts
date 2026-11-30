import { NextRequest, NextResponse } from "next/server";
import { searchCatalog } from "@/lib/catalog";

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;

    const query = (params.get("query") ?? "")
      .trim()
      .toLowerCase();

    const title = params.get("title") ?? "";
    const author = params.get("author") ?? "";
    const isbn = params.get("isbn") ?? "";
    const genre = params.get("genre") ?? "";

    const start = params.get("startYear");
    const end = params.get("endYear");

    const startYear = start ? Number(start) : undefined;
    const endYear = end ? Number(end) : undefined;

    if (
      (startYear !== undefined &&
        (!Number.isInteger(startYear) ||
          startYear < 1 ||
          startYear > 9999)) ||
      (endYear !== undefined &&
        (!Number.isInteger(endYear) ||
          endYear < 1 ||
          endYear > 9999)) ||
      (startYear !== undefined &&
        endYear !== undefined &&
        startYear > endYear)
    ) {
      return NextResponse.json(
        { error: "Invalid publication year range." },
        { status: 400 }
      );
    }

    const books = await searchCatalog(
      title,
      author,
      startYear,
      endYear,
      isbn
    );

    const results = books.filter((book) => {
      const matchesQuery =
        book.title.toLowerCase().includes(query) ||
        book.authors.some((name) =>
          name.toLowerCase().includes(query)
        ) ||
        (book.isbn ?? "").includes(query);

      const matchesGenre =
        !genre || genre === "All" || book.genre === genre;

      return matchesQuery && matchesGenre;
    });

    return NextResponse.json(results);

  } catch (error) {
    console.error("Catalog search error:", error);

    return NextResponse.json(
      { error: "Unable to search the catalog." },
      { status: 500 }
    );
  }
}
