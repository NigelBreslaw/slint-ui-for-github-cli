/**
 * Persisted PR triage settings (SQLite KV): which repository the dashboard triages, and which
 * logins count as core team for the summary tiles and the "Hide core team" filter.
 *
 * GitHub has no free way to ask "is this login a maintainer", so the list is maintained by hand
 * in Settings; an empty list simply means every author is treated as external.
 */
import { kvGet, kvSet } from "../db/app-db.ts";

const PR_TRIAGE_SETTINGS_KV_KEY = "dashboard/pr_triage_settings_v1";

export const PR_TRIAGE_SETTINGS_SCHEMA_VERSION = 1 as const;

export const DEFAULT_TRIAGE_REPOSITORY = "slint-ui/slint";

type PrTriageSettings = {
  schemaVersion: typeof PR_TRIAGE_SETTINGS_SCHEMA_VERSION;
  /** `owner/name`. */
  repository: string;
  coreTeamLogins: string[];
};

function defaultPrTriageSettings(): PrTriageSettings {
  return {
    schemaVersion: PR_TRIAGE_SETTINGS_SCHEMA_VERSION,
    repository: DEFAULT_TRIAGE_REPOSITORY,
    coreTeamLogins: [],
  };
}

/** Accepts exactly one `owner/name` pair, with no leading, trailing, or embedded blanks. */
export function isValidRepository(value: string): boolean {
  return /^[^\s/]+\/[^\s/]+$/.test(value.trim());
}

/** Splits a comma- or newline-separated Settings field into unique, non-empty logins. */
export function parseCoreTeamLoginsField(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[\s,]+/)) {
    const login = part.trim();
    if (login.length === 0 || seen.has(login.toLowerCase())) {
      continue;
    }
    seen.add(login.toLowerCase());
    out.push(login);
  }
  return out;
}

export function parsePrTriageSettingsJson(raw: string): PrTriageSettings | null {
  try {
    const v = JSON.parse(raw) as unknown;
    if (v === null || typeof v !== "object") {
      return null;
    }
    const o = v as Record<string, unknown>;
    if (o.schemaVersion !== PR_TRIAGE_SETTINGS_SCHEMA_VERSION) {
      return null;
    }
    const repository =
      typeof o.repository === "string" && isValidRepository(o.repository)
        ? o.repository.trim()
        : DEFAULT_TRIAGE_REPOSITORY;
    const coreTeamLogins: string[] = [];
    if (Array.isArray(o.coreTeamLogins)) {
      for (const entry of o.coreTeamLogins) {
        if (typeof entry === "string" && entry.trim().length > 0) {
          coreTeamLogins.push(entry.trim());
        }
      }
    }
    return { schemaVersion: PR_TRIAGE_SETTINGS_SCHEMA_VERSION, repository, coreTeamLogins };
  } catch {
    return null;
  }
}

export function readPrTriageSettings(): PrTriageSettings {
  const raw = kvGet(PR_TRIAGE_SETTINGS_KV_KEY);
  if (raw === undefined || raw.length === 0) {
    return defaultPrTriageSettings();
  }
  return parsePrTriageSettingsJson(raw) ?? defaultPrTriageSettings();
}

export function writePrTriageSettings(settings: PrTriageSettings): void {
  kvSet(PR_TRIAGE_SETTINGS_KV_KEY, JSON.stringify(settings));
}

/** Renders the stored logins back into the comma-separated Settings field. */
export function formatCoreTeamLoginsField(logins: readonly string[]): string {
  return logins.join(", ");
}
