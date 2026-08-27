/**
 * Builds the PR triage view model: theme groups, their rows, the summary tiles, and the toolbar
 * filters. Pure so the whole view can be asserted without `gh`, SQLite, or Slint.
 *
 * Two axes meet here. Themes group vertically (see `pr-theme-resolve.ts`); the per-row triage
 * state computed in `pr-triage-classify.ts` becomes the badge, the group's "unanswered" pill, and
 * the tiles.
 */
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";
import {
  classifyPr,
  formatAge,
  type PrBadgeKind,
  type ViewerContext,
} from "./pr-triage-classify.ts";
import { resolvePrTheme } from "./pr-theme-resolve.ts";
import type { PrThemesConfig } from "./pr-themes.ts";

export type PrStatTone = "neutral" | "attention" | "success";

export type PrTriageRowView = {
  number: number;
  /** `#12823`, rendered in the leading monospace column. */
  numberLabel: string;
  title: string;
  url: string;
  authorLogin: string;
  /** `201d`, `8h`, `now`. */
  ageLabel: string;
  badge: PrBadgeKind;
  /** Empty when `badge` is `none`. */
  badgeLabel: string;
  isDraft: boolean;
  noResponse: boolean;
  isCoreTeam: boolean;
};

export type PrTriageGroupView = {
  id: string;
  label: string;
  count: number;
  /** Rows nobody outside the author has responded to. */
  unansweredCount: number;
  /** Set on the viewer's own pull requests, which the view highlights and pins first. */
  accent: boolean;
  rows: PrTriageRowView[];
};

export type PrTriageStatView = {
  value: string;
  label: string;
  tone: PrStatTone;
};

export type PrTriageViewInput = {
  rows: OpenPrRow[];
  themes: PrThemesConfig;
  viewer: ViewerContext;
  /** Logins treated as maintainers for the tiles and the "Hide core team" filter. */
  coreTeamLogins: string[];
  nowIso: string;
  filterText: string;
  onlyUnanswered: boolean;
  hideCoreTeam: boolean;
};

type PrTriageView = {
  groups: PrTriageGroupView[];
  stats: PrTriageStatView[];
  /** Open pull requests before filtering. */
  total: number;
  /** Rows surviving the filters. */
  shown: number;
};

/** Synthetic group id; it has no theme rules and is assembled from authorship. */
export const YOURS_GROUP_ID = "__yours";

const BADGE_LABELS: Record<PrBadgeKind, string> = {
  needsYourReview: "needs your review",
  authorResponded: "author replied",
  waitingOnAuthor: "waiting on author",
  noResponse: "no response",
  approved: "approved",
  draft: "draft",
  none: "",
};

export function badgeLabel(badge: PrBadgeKind): string {
  return BADGE_LABELS[badge];
}

/**
 * Matches the toolbar's "Filter by title, author, or PR number…" box. A leading `#` is optional so
 * both `12823` and `#12823` find the same pull request.
 */
export function rowMatchesFilter(row: PrTriageRowView, filterText: string): boolean {
  const needle = filterText.trim().toLowerCase();
  if (needle.length === 0) {
    return true;
  }
  if (row.title.toLowerCase().includes(needle)) {
    return true;
  }
  if (row.authorLogin.toLowerCase().includes(needle)) {
    return true;
  }
  const digits = needle.startsWith("#") ? needle.slice(1) : needle;
  return digits.length > 0 && String(row.number).includes(digits);
}

function toRowView(
  row: OpenPrRow,
  viewer: ViewerContext,
  coreTeam: ReadonlySet<string>,
  nowIso: string,
): PrTriageRowView {
  const state = classifyPr(row, viewer, nowIso);
  return {
    number: row.number,
    numberLabel: `#${row.number}`,
    title: row.title,
    url: row.url,
    authorLogin: row.authorLogin,
    ageLabel: formatAge(row.createdAt, nowIso),
    badge: state.badge,
    badgeLabel: badgeLabel(state.badge),
    isDraft: state.isDraft,
    noResponse: state.noResponse,
    isCoreTeam: coreTeam.has(row.authorLogin.toLowerCase()),
  };
}

/**
 * Tiles describe the repository as a whole, so they are computed before the toolbar filters are
 * applied — narrowing the list must not make the backlog look smaller than it is.
 */
function buildStats(
  all: PrTriageRowView[],
  drafts: number,
  viewerLogin: string,
): PrTriageStatView[] {
  const noResponse = all.filter((row) => row.noResponse);
  const external = noResponse.filter((row) => !row.isCoreTeam).length;
  const coreTeam = noResponse.filter((row) => row.isCoreTeam).length;
  const yours = all.filter(
    (row) => viewerLogin !== "" && row.authorLogin.toLowerCase() === viewerLogin.toLowerCase(),
  ).length;

  return [
    { value: String(all.length), label: "open PRs", tone: "neutral" },
    { value: String(drafts), label: "drafts / WIP", tone: "neutral" },
    { value: String(external), label: "external, zero response", tone: "attention" },
    { value: String(coreTeam), label: "core-team WIP, zero response", tone: "attention" },
    {
      value: String(yours),
      label: viewerLogin === "" ? "yours" : `yours (${viewerLogin})`,
      tone: "success",
    },
  ];
}

/**
 * Groups rows by theme, with the viewer's own pull requests pinned first in their own group.
 * A pull request appears exactly once: authorship wins over its theme.
 *
 * Empty groups are dropped so the view does not show a wall of zero-count headers.
 */
export function buildPrTriageView(input: PrTriageViewInput): PrTriageView {
  const coreTeam = new Set(input.coreTeamLogins.map((login) => login.toLowerCase()));
  const viewerLogin = input.viewer.login.toLowerCase();

  const allViews: PrTriageRowView[] = [];
  const themeOf = new Map<number, string>();
  let drafts = 0;
  for (const row of input.rows) {
    const view = toRowView(row, input.viewer, coreTeam, input.nowIso);
    allViews.push(view);
    themeOf.set(row.number, resolvePrTheme(row, input.themes));
    if (row.isDraft) {
      drafts += 1;
    }
  }

  const visible = allViews.filter((row) => {
    if (input.onlyUnanswered && !row.noResponse) {
      return false;
    }
    if (input.hideCoreTeam && row.isCoreTeam) {
      return false;
    }
    return rowMatchesFilter(row, input.filterText);
  });

  const yours: PrTriageRowView[] = [];
  const byTheme = new Map<string, PrTriageRowView[]>();
  for (const row of visible) {
    if (viewerLogin !== "" && row.authorLogin.toLowerCase() === viewerLogin) {
      yours.push(row);
      continue;
    }
    const themeId = themeOf.get(row.number) ?? "";
    const bucket = byTheme.get(themeId);
    if (bucket === undefined) {
      byTheme.set(themeId, [row]);
    } else {
      bucket.push(row);
    }
  }

  const groups: PrTriageGroupView[] = [];
  if (yours.length > 0) {
    groups.push({
      id: YOURS_GROUP_ID,
      label: input.viewer.login === "" ? "Your open PRs" : `Your open PRs (${input.viewer.login})`,
      count: yours.length,
      unansweredCount: yours.filter((row) => row.noResponse).length,
      accent: true,
      rows: yours,
    });
  }
  for (const theme of input.themes.themes) {
    const rows = byTheme.get(theme.id);
    if (rows === undefined || rows.length === 0) {
      continue;
    }
    groups.push({
      id: theme.id,
      label: theme.label,
      count: rows.length,
      unansweredCount: rows.filter((row) => row.noResponse).length,
      accent: false,
      rows,
    });
  }

  return {
    groups,
    stats: buildStats(allViews, drafts, input.viewer.login),
    total: allViews.length,
    shown: visible.length,
  };
}
