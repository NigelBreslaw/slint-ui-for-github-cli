import { writeDebugJsonStem } from "./write-debug-json.ts";
import { ghGraphqlWithVars } from "./gh-graphql.ts";
import {
  OPEN_PRS_SEARCH_GRAPHQL,
  openPrsSearchQueryString,
  parseOpenPrsSearchPage,
  type OpenPrRow,
} from "../schemas/gh-graphql-open-prs.ts";

const PAGE_SIZE = 100;

/** Backstop against an unbounded loop if `hasNextPage` never clears. */
const MAX_PAGES = 20;

/**
 * Paginates `search` over every open pull request in `nameWithOwner`.
 *
 * Each page costs about 26 rate-limit points at `PAGE_SIZE` (roughly 102 GraphQL nodes per pull
 * request), so a repository the size of `slint-ui/slint` is two pages and ~52 points of the
 * 5000/hour budget. `issueCount` comes from the first page and is the same for all of them.
 */
export async function fetchAllOpenPrs(
  nameWithOwner: string,
): Promise<
  | { ok: true; issueCount: number; rows: OpenPrRow[]; skipped: number }
  | { ok: false; error: string }
> {
  const repo = nameWithOwner.trim();
  if (repo.length === 0) {
    return { ok: false, error: "repository is required" };
  }

  const allRows: OpenPrRow[] = [];
  let issueCount = 0;
  let skipped = 0;
  let after: string | undefined;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const raw = await ghGraphqlWithVars(OPEN_PRS_SEARCH_GRAPHQL, {
      searchQuery: openPrsSearchQueryString(repo),
      first: PAGE_SIZE,
      after,
    });

    if (!raw.ok) {
      return { ok: false, error: raw.error };
    }

    if (process.env.GH_DEBUG_JSON === "1") {
      writeDebugJsonStem(`dashboard--open-prs--graphql--page-${page + 1}`, raw.value);
    }

    const parsed = parseOpenPrsSearchPage(raw.value);
    if (!parsed.ok) {
      return { ok: false, error: parsed.message };
    }

    if (page === 0) {
      issueCount = parsed.page.issueCount;
    }
    allRows.push(...parsed.page.rows);
    skipped += parsed.page.skipped;

    if (!parsed.page.hasNextPage || parsed.page.endCursor === null) {
      return { ok: true, issueCount, rows: allRows, skipped };
    }
    after = parsed.page.endCursor;
  }

  return { ok: true, issueCount, rows: allRows, skipped };
}
