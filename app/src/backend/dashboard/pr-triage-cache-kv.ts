/**
 * Persisted snapshot of the last successful open-pull-request fetch (SQLite KV).
 *
 * The `gh` GraphQL walk takes several seconds, so the dashboard paints from this cache
 * immediately and refreshes behind it. The cache is keyed by repository: switching repositories
 * discards it rather than showing another repository's pull requests.
 */
import { kvDelete, kvGet, kvSet } from "../db/app-db.ts";
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";

const PR_TRIAGE_CACHE_KV_KEY = "dashboard/pr_triage_cache_v1";

export const PR_TRIAGE_CACHE_SCHEMA_VERSION = 1 as const;

type PrTriageCache = {
  schemaVersion: typeof PR_TRIAGE_CACHE_SCHEMA_VERSION;
  /** `owner/name` the rows were fetched from. */
  repository: string;
  /** ISO instant of the fetch. */
  fetchedAt: string;
  rows: OpenPrRow[];
};

/**
 * Validates the stored blob loosely: rows are re-read as `OpenPrRow` without re-running the
 * GraphQL schema, so a shape change between releases must bump the schema version.
 */
export function parsePrTriageCacheJson(raw: string, repository: string): PrTriageCache | null {
  try {
    const v = JSON.parse(raw) as unknown;
    if (v === null || typeof v !== "object") {
      return null;
    }
    const o = v as Record<string, unknown>;
    if (o.schemaVersion !== PR_TRIAGE_CACHE_SCHEMA_VERSION) {
      return null;
    }
    if (typeof o.repository !== "string" || o.repository !== repository) {
      return null;
    }
    if (typeof o.fetchedAt !== "string" || Number.isNaN(Date.parse(o.fetchedAt))) {
      return null;
    }
    if (!Array.isArray(o.rows)) {
      return null;
    }
    const rows: OpenPrRow[] = [];
    for (const entry of o.rows) {
      if (entry === null || typeof entry !== "object") {
        continue;
      }
      const row = entry as Record<string, unknown>;
      if (typeof row.number !== "number" || typeof row.title !== "string") {
        continue;
      }
      rows.push(entry as OpenPrRow);
    }
    if (rows.length === 0) {
      return null;
    }
    return {
      schemaVersion: PR_TRIAGE_CACHE_SCHEMA_VERSION,
      repository: o.repository,
      fetchedAt: o.fetchedAt,
      rows,
    };
  } catch {
    return null;
  }
}

/** Returns the cached rows for `repository`, or null when absent, stale-shaped, or another repo. */
export function readPrTriageCache(repository: string): PrTriageCache | null {
  const raw = kvGet(PR_TRIAGE_CACHE_KV_KEY);
  if (raw === undefined || raw.length === 0) {
    return null;
  }
  return parsePrTriageCacheJson(raw, repository);
}

export function writePrTriageCache(repository: string, rows: OpenPrRow[], fetchedAt: string): void {
  const cache: PrTriageCache = {
    schemaVersion: PR_TRIAGE_CACHE_SCHEMA_VERSION,
    repository,
    fetchedAt,
    rows,
  };
  kvSet(PR_TRIAGE_CACHE_KV_KEY, JSON.stringify(cache));
}

export function clearPrTriageCache(): void {
  kvDelete(PR_TRIAGE_CACHE_KV_KEY);
}

/** `Updated just now` / `Updated 4 min ago` / `Updated 3 h ago` / `Updated 2 d ago`. */
export function formatUpdatedLabel(fetchedAt: string, nowIso: string): string {
  const then = Date.parse(fetchedAt);
  const now = Date.parse(nowIso);
  if (Number.isNaN(then) || Number.isNaN(now)) {
    return "";
  }
  const minutes = Math.floor(Math.max(0, now - then) / 60000);
  if (minutes < 1) {
    return "Updated just now";
  }
  if (minutes < 60) {
    return `Updated ${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `Updated ${hours} h ago`;
  }
  return `Updated ${Math.floor(hours / 24)} d ago`;
}
