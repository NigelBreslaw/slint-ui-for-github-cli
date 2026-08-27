/**
 * `DashboardState` callbacks and model assembly for the PR triage view.
 *
 * Fetched rows are cached in module state so the toolbar filters, group expansion, and
 * "Move to group…" all re-render from memory; only `triage-refresh` and a settings change go back
 * to `gh`.
 */
import * as slint from "slint-ui";
import { assignProperties, type ExhaustiveAllCallbacks } from "slint-bridge-kit";
import { fetchAllOpenPrs } from "../gh/graphql-open-prs.ts";
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";
import { openUrlInBrowser } from "../utils/open-url.ts";
import type {
  DashboardStateHandle,
  MainWindowInstance,
  SlintPrThemeChoice,
  SlintPrTriageGroup,
  SlintPrTriageRow,
  SlintPrTriageStat,
} from "../../bridges/node/slint-interface.ts";
import { prBadgeKind, prStatTone } from "../../bridges/node/slint-interface.ts";
import type { ViewerContext } from "./pr-triage-classify.ts";
import {
  clearPrTriageCache as clearPrTriageCacheKv,
  formatUpdatedLabel,
  readPrTriageCache,
  writePrTriageCache,
} from "./pr-triage-cache-kv.ts";
import { readPrThemesKv, setPrThemeOverride, writePrThemesKv } from "./pr-themes-kv.ts";
import type { PrThemesConfig } from "./pr-themes.ts";
import { readPrTriageSettings } from "./pr-triage-settings-kv.ts";
import {
  buildPrTriageView,
  type PrTriageGroupView,
  type PrTriageStatView,
} from "./pr-triage-groups.ts";

type TriageCache = {
  rows: OpenPrRow[];
  themes: PrThemesConfig;
  coreTeamLogins: string[];
  /** ISO instant the rows were fetched, for the "Updated …" label. */
  fetchedAt: string;
};

let cache: TriageCache | null = null;

/** Group ids the user has toggled away from the default (collapsed, or expanded when all are). */
const toggledGroups = new Set<string>();
let allExpanded = false;

/** Guards against an in-flight fetch applying after a newer one. */
let fetchGeneration = 0;

function viewerContext(window: MainWindowInstance): ViewerContext {
  // Team review requests need the viewer's team slugs; the minimal viewer query does not fetch
  // them yet, so a team-only request currently shows as "no response" rather than "needs review".
  return { login: window.AppState.user_login, teamSlugs: [] };
}

function isExpanded(group: PrTriageGroupView): boolean {
  const toggled = toggledGroups.has(group.id);
  // Your own pull requests start open, mirroring the triage snapshot this view is modelled on.
  const byDefault = allExpanded || group.accent;
  return toggled ? !byDefault : byDefault;
}

function toSlintRows(group: PrTriageGroupView): SlintPrTriageRow[] {
  return group.rows.map((row) => ({
    number: row.number,
    number_label: row.numberLabel,
    title: row.title,
    url: row.url,
    author_login: row.authorLogin,
    age_label: row.ageLabel,
    badge: prBadgeKind[row.badge],
    badge_label: row.badgeLabel,
    is_draft: row.isDraft,
    no_response: row.noResponse,
  }));
}

function toSlintStats(stats: PrTriageStatView[]): SlintPrTriageStat[] {
  return stats.map((stat) => ({
    value: stat.value,
    label: stat.label,
    tone: prStatTone[stat.tone],
  }));
}

/** Rebuilds the view model from the cache; cheap enough to run on every keystroke. */
function applyPrTriageToWindow(window: MainWindowInstance): void {
  if (cache === null) {
    return;
  }
  const view = buildPrTriageView({
    rows: cache.rows,
    themes: cache.themes,
    viewer: viewerContext(window),
    coreTeamLogins: cache.coreTeamLogins,
    nowIso: new Date().toISOString(),
    filterText: window.DashboardState.triage_filter_text,
    onlyUnanswered: window.DashboardState.triage_only_unanswered,
    hideCoreTeam: window.DashboardState.triage_hide_core_team,
  });

  const groups: SlintPrTriageGroup[] = view.groups.map((group) => ({
    id: group.id,
    label: group.label,
    count: group.count,
    unanswered_count: group.unansweredCount,
    accent: group.accent,
    expanded: isExpanded(group),
    rows: toSlintRows(group),
  }));

  assignProperties(window.DashboardState, {
    triage_total: view.total,
    triage_shown: view.shown,
    triage_stats: new slint.ArrayModel<SlintPrTriageStat>(toSlintStats(view.stats)),
    triage_groups: new slint.ArrayModel<SlintPrTriageGroup>(groups),
    triage_theme_choices: new slint.ArrayModel<SlintPrThemeChoice>(
      cache.themes.themes.map((theme) => ({ id: theme.id, label: theme.label })),
    ),
    triage_all_expanded: allExpanded,
    triage_updated_label: formatUpdatedLabel(cache.fetchedAt, new Date().toISOString()),
  });
}

/**
 * Paints the last successful fetch from SQLite, then refreshes behind it.
 *
 * The GraphQL walk takes several seconds, so showing a stale list immediately beats an empty view;
 * the "Updated …" label says how old it is while the refresh runs.
 */
export function initPrTriage(window: MainWindowInstance): void {
  if (cache === null) {
    const settings = readPrTriageSettings();
    const stored = readPrTriageCache(settings.repository);
    if (stored !== null) {
      cache = {
        rows: stored.rows,
        themes: readPrThemesKv(),
        coreTeamLogins: settings.coreTeamLogins,
        fetchedAt: stored.fetchedAt,
      };
      assignProperties(window.DashboardState, { triage_data_ready: true });
      applyPrTriageToWindow(window);
    }
  } else {
    applyPrTriageToWindow(window);
  }
  void refreshPrTriage(window);
}

async function refreshPrTriage(window: MainWindowInstance): Promise<void> {
  const generation = ++fetchGeneration;
  const settings = readPrTriageSettings();
  const hadRows = cache !== null;

  assignProperties(window.DashboardState, {
    triage_loading: true,
    triage_load_status: hadRows ? "" : `Loading pull requests from ${settings.repository}…`,
    triage_updated_label: "Updating…",
  });
  if (!hadRows) {
    // With nothing cached there is nothing to keep on screen, so clear the stale models too.
    assignProperties(window.DashboardState, {
      triage_data_ready: false,
      triage_groups: new slint.ArrayModel<SlintPrTriageGroup>([]),
      triage_stats: new slint.ArrayModel<SlintPrTriageStat>([]),
      triage_total: 0,
      triage_shown: 0,
    });
  }

  const res = await fetchAllOpenPrs(settings.repository);
  if (generation !== fetchGeneration) {
    // A newer fetch is in flight and owns the spinner; leave its state alone.
    return;
  }
  if (!res.ok) {
    assignProperties(window.DashboardState, {
      triage_load_status: res.error,
      triage_data_ready: cache !== null,
      triage_loading: false,
      triage_updated_label:
        cache === null ? "" : formatUpdatedLabel(cache.fetchedAt, new Date().toISOString()),
    });
    return;
  }

  const fetchedAt = new Date().toISOString();
  writePrTriageCache(settings.repository, res.rows, fetchedAt);
  cache = {
    rows: res.rows,
    themes: readPrThemesKv(),
    coreTeamLogins: settings.coreTeamLogins,
    fetchedAt,
  };
  assignProperties(window.DashboardState, {
    triage_load_status: "",
    triage_data_ready: true,
    triage_loading: false,
  });
  applyPrTriageToWindow(window);
}

export function buildDashboardStateCallbacks(
  window: MainWindowInstance,
): ExhaustiveAllCallbacks<DashboardStateHandle> {
  return {
    triage_refresh: () => {
      void refreshPrTriage(window);
    },
    triage_filter_changed: (text: string) => {
      assignProperties(window.DashboardState, { triage_filter_text: text });
      applyPrTriageToWindow(window);
    },
    triage_only_unanswered_changed: (value: boolean) => {
      assignProperties(window.DashboardState, { triage_only_unanswered: value });
      applyPrTriageToWindow(window);
    },
    triage_hide_core_team_changed: (value: boolean) => {
      assignProperties(window.DashboardState, { triage_hide_core_team: value });
      applyPrTriageToWindow(window);
    },
    triage_toggle_group: (groupId: string) => {
      if (toggledGroups.has(groupId)) {
        toggledGroups.delete(groupId);
      } else {
        toggledGroups.add(groupId);
      }
      applyPrTriageToWindow(window);
    },
    triage_toggle_all: () => {
      allExpanded = !allExpanded;
      // Per-group toggles are relative to the default, so a global switch clears them.
      toggledGroups.clear();
      applyPrTriageToWindow(window);
    },
    triage_row_activated: (url: string) => {
      openUrlInBrowser(url);
    },
    triage_move_to_group: (prNumber: number, themeId: string) => {
      if (cache === null) {
        return;
      }
      const themes = setPrThemeOverride(cache.themes, prNumber, themeId);
      writePrThemesKv(themes);
      cache = { ...cache, themes };
      applyPrTriageToWindow(window);
    },
  };
}

/** Drops in-memory and persisted rows plus view state; call on sign-out. */
export function clearPrTriageCache(): void {
  cache = null;
  toggledGroups.clear();
  allExpanded = false;
  fetchGeneration += 1;
  clearPrTriageCacheKv();
}

/**
 * Applies a Settings change. A new repository invalidates the rows and refetches; a core-team
 * edit only changes how existing rows are counted, so it re-renders from memory.
 */
export function onPrTriageSettingsChanged(
  window: MainWindowInstance,
  repositoryChanged: boolean,
): void {
  const settings = readPrTriageSettings();
  if (repositoryChanged) {
    cache = null;
    clearPrTriageCacheKv();
    void refreshPrTriage(window);
    return;
  }
  if (cache !== null) {
    cache = { ...cache, coreTeamLogins: settings.coreTeamLogins };
    applyPrTriageToWindow(window);
  }
}
