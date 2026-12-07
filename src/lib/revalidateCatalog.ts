import { revalidatePath } from "next/cache";

// Pages whose prerendered question index / pool split must be refreshed after
// an admin edits an answer or a category fix (the only writers are the two
// /api/admin routes below). These pages have no timed refresh: a timed one made every
// crawler visit re-read Postgres, which kept the Neon database from scaling to zero.
const CATALOG_PAGES = ["/", "/exams", "/exams/lawyer/2026", "/exams/lawyer/2026/browse", "/exams/lawyer/2026/browse/unanswered", "/exams/lawyer/2026/quiz", "/exams/lawyer/2026/v2"];

export function revalidateCatalogPages(): void {
  for (const page of CATALOG_PAGES) {
    try {
      revalidatePath(page);
    } catch {
      // outside a request scope (e.g. build) — nothing to invalidate
    }
  }
}
