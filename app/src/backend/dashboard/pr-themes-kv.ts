/**
 * Persisted PR triage theme configuration (SQLite KV).
 *
 * Stored as one JSON blob so themes, their rules, and the per-pull-request overrides stay
 * consistent with each other. A missing or unparseable value falls back to the seed rather than
 * leaving the dashboard ungrouped.
 */
import { kvGet, kvSet } from "../db/app-db.ts";
import {
  defaultPrThemesConfig,
  OTHER_THEME_ID,
  PR_THEMES_SCHEMA_VERSION,
  type PrTheme,
  type PrThemeMatch,
  type PrThemesConfig,
} from "./pr-themes.ts";

const PR_THEMES_KV_KEY = "dashboard/pr_themes_v1";

function parseStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string" && entry.length > 0) {
      out.push(entry);
    }
  }
  return out;
}

function parseMatch(value: unknown): PrThemeMatch {
  if (value === null || typeof value !== "object") {
    return {};
  }
  const o = value as Record<string, unknown>;
  const match: PrThemeMatch = {};
  const titleAny = parseStringArray(o.titleAny);
  if (titleAny !== undefined) {
    match.titleAny = titleAny;
  }
  const labelsAny = parseStringArray(o.labelsAny);
  if (labelsAny !== undefined) {
    match.labelsAny = labelsAny;
  }
  const authorAny = parseStringArray(o.authorAny);
  if (authorAny !== undefined) {
    match.authorAny = authorAny;
  }
  if (typeof o.authorIsBot === "boolean") {
    match.authorIsBot = o.authorIsBot;
  }
  return match;
}

function parseThemes(value: unknown): PrTheme[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const themes: PrTheme[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (entry === null || typeof entry !== "object") {
      continue;
    }
    const o = entry as Record<string, unknown>;
    if (typeof o.id !== "string" || o.id.length === 0 || seen.has(o.id)) {
      continue;
    }
    if (typeof o.label !== "string" || o.label.length === 0) {
      continue;
    }
    seen.add(o.id);
    themes.push({ id: o.id, label: o.label, match: parseMatch(o.match) });
  }
  return themes.length > 0 ? themes : null;
}

function parseOverrides(value: unknown): Record<string, string> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [key, themeId] of Object.entries(value as Record<string, unknown>)) {
    if (!/^\d+$/.test(key) || typeof themeId !== "string" || themeId.length === 0) {
      continue;
    }
    out[key] = themeId;
  }
  return out;
}

/** Guarantees the catch-all theme exists and is last, so resolution always has a home. */
function withCatchAllLast(themes: PrTheme[]): PrTheme[] {
  const rest = themes.filter((theme) => theme.id !== OTHER_THEME_ID);
  const existing = themes.find((theme) => theme.id === OTHER_THEME_ID);
  const catchAll: PrTheme = existing ?? {
    id: OTHER_THEME_ID,
    label: "Other — one-off features & fixes",
    match: {},
  };
  return [...rest, { ...catchAll, match: {} }];
}

export function parsePrThemesJson(raw: string): PrThemesConfig | null {
  try {
    const v = JSON.parse(raw) as unknown;
    if (v === null || typeof v !== "object") {
      return null;
    }
    const o = v as Record<string, unknown>;
    if (o.schemaVersion !== PR_THEMES_SCHEMA_VERSION) {
      return null;
    }
    const themes = parseThemes(o.themes);
    if (themes === null) {
      return null;
    }
    return {
      schemaVersion: PR_THEMES_SCHEMA_VERSION,
      themes: withCatchAllLast(themes),
      overrides: parseOverrides(o.overrides),
    };
  } catch {
    return null;
  }
}

export function writePrThemesKv(config: PrThemesConfig): void {
  kvSet(PR_THEMES_KV_KEY, JSON.stringify(config));
}

/** Reads the stored configuration, falling back to the seed when absent or unparseable. */
export function readPrThemesKv(): PrThemesConfig {
  const raw = kvGet(PR_THEMES_KV_KEY);
  if (raw === undefined || raw.length === 0) {
    return defaultPrThemesConfig();
  }
  return parsePrThemesJson(raw) ?? defaultPrThemesConfig();
}

/** Pins one pull request to a theme (or clears the pin when `themeId` is empty). */
export function setPrThemeOverride(
  config: PrThemesConfig,
  prNumber: number,
  themeId: string,
): PrThemesConfig {
  const overrides = { ...config.overrides };
  if (themeId.length === 0) {
    delete overrides[String(prNumber)];
  } else {
    overrides[String(prNumber)] = themeId;
  }
  return { ...config, overrides };
}
