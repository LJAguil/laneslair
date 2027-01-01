export interface Book {
  title: string;
  creator: string;
  cover_id: number | null;
}
let nextSearch = 0;
export async function findBooks(title: string): Promise<Book[]> {
  const query = title.trim();
  if (!query || query.length > 200 || Date.now() < nextSearch) throw Error("Wait a second and check the title.");
  nextSearch = Date.now() + 1100;
  const url = new URL("https://openlibrary.org/search.json");
  url.search = new URLSearchParams({ title: query, fields: "title,author_name,cover_i", limit: "5" }).toString();
  const response = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw Error("Lookup unavailable");
  const { docs } = await response.json();
  if (!Array.isArray(docs)) throw Error("Invalid results");
  return docs.slice(0, 5).flatMap((d) => {
    if (!d || typeof d.title !== "string" || !d.title.trim() || d.title.length > 200) return [];
    return [
      {
        title: d.title,
        creator: typeof d.author_name?.[0] === "string" ? d.author_name[0].slice(0, 150) : "",
        cover_id: Number.isSafeInteger(d.cover_i) && d.cover_i > 0 && d.cover_i < 2147483648 ? d.cover_i : null,
      },
    ];
  });
}
