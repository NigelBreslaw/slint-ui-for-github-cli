/**
 * Resolves a pull request to a theme id: explicit override, then the first matching theme rule,
 * then the catch-all. Pure so the ordering rules can be unit tested without `gh` or SQLite.
 */
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";
import {
  OTHER_THEME_ID,
  type PrTheme,
  type PrThemeMatch,
  type PrThemesConfig,
} from "./pr-themes.ts";

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Word-boundary match so short keywords behave: `gl` must not fire on "toggle", `tab` must not
 * fire on "table". A trailing `s` or `es` is allowed so a singular keyword still matches the
 * plural — `glyph` finds "glyphs", `image` finds "images". Boundaries are only applied on sides
 * that start or end with a word character, which keeps keywords like `slint-sc` and `node.js`
 * matching as written.
 */
export function matchesKeyword(haystack: string, keyword: string): boolean {
  const needle = keyword.trim();
  if (needle.length === 0) {
    return false;
  }
  const leading = /^\w/.test(needle) ? "\\b" : "";
  const trailing = /\w$/.test(needle) ? "(?:e?s)?\\b" : "";
  return new RegExp(`${leading}${escapeRegExp(needle)}${trailing}`, "i").test(haystack);
}

function matchIsEmpty(match: PrThemeMatch): boolean {
  return (
    (match.titleAny === undefined || match.titleAny.length === 0) &&
    (match.labelsAny === undefined || match.labelsAny.length === 0) &&
    (match.authorAny === undefined || match.authorAny.length === 0) &&
    match.authorIsBot === undefined
  );
}

/**
 * A theme matches when any one of its populated conditions matches; an empty rule set never
 * matches, so the catch-all theme is only ever reached as a fallback.
 */
export function themeMatchesPr(theme: PrTheme, row: OpenPrRow): boolean {
  const match = theme.match;
  if (matchIsEmpty(match)) {
    return false;
  }
  if (match.authorIsBot === true && row.authorIsBot) {
    return true;
  }
  if (match.authorAny !== undefined) {
    const author = row.authorLogin.toLowerCase();
    if (match.authorAny.some((login) => login.toLowerCase() === author)) {
      return true;
    }
  }
  if (match.labelsAny !== undefined) {
    const labels = row.labels.map((label) => label.toLowerCase());
    if (match.labelsAny.some((label) => labels.includes(label.toLowerCase()))) {
      return true;
    }
  }
  if (match.titleAny !== undefined) {
    if (match.titleAny.some((keyword) => matchesKeyword(row.title, keyword))) {
      return true;
    }
  }
  return false;
}

/**
 * Returns the theme id for `row`. Falls back to `OTHER_THEME_ID`, which callers can rely on being
 * present in `config.themes`; an override pointing at an unknown theme is ignored.
 */
export function resolvePrTheme(row: OpenPrRow, config: PrThemesConfig): string {
  const override = config.overrides[String(row.number)];
  if (override !== undefined && config.themes.some((theme) => theme.id === override)) {
    return override;
  }
  for (const theme of config.themes) {
    if (themeMatchesPr(theme, row)) {
      return theme.id;
    }
  }
  return OTHER_THEME_ID;
}
