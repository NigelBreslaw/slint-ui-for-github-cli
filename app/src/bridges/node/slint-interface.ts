/**
 * TypeScript view of the Slint `MainWindow` and globals (`AppState`, `DashboardState`,
 * `SettingsState`, `TimeReportingState`, `ProjectBoardListState`, `ShellDialogsState`) plus DataTable / Label wire enums in this module, wired from
 * [`ui/main.slint`](../../ui/main.slint) / [`bridges/slint/app-state.slint`](../slint/app-state.slint).
 * Slint enum cases use the same spelling as in `.slint` (camelCase here); wire values are defined
 * once via `slintEnumMembers` so call sites use dot access and unions stay in sync.
 */
import * as slint from "slint-ui";
import type { ImageData } from "slint-ui";
import { slintEnumMembers, type SlintEnumValues } from "slint-bridge-kit";
import type { SlintRgbaImage } from "../../backend/gh/avatar-image.ts";
import type { SlintProjectRow } from "../../backend/gh/slint-ui-org-projects-ui.ts";

/** Row shape must match `ReviewRequestRow` in `app-state.slint`. */
export type SlintReviewRequestRow = {
  title: string;
  url: string;
  repo_label: string;
  author_login: string;
};

/** Row shape must match `SecurityAlertRow` in `app-state.slint`. */
export type SlintSecurityAlertRow = {
  title: string;
  subtitle: string;
  url: string;
};

/** Maps to `PrBadgeKind` in `dashboard-state.slint`. */
export const prBadgeKind = slintEnumMembers([
  "none",
  "needsYourReview",
  "authorResponded",
  "waitingOnAuthor",
  "noResponse",
  "approved",
  "draft",
] as const);
export type PrBadgeKind = SlintEnumValues<typeof prBadgeKind>;

/** Maps to `PrStatTone` in `dashboard-state.slint`. */
export const prStatTone = slintEnumMembers(["neutral", "attention", "success"] as const);
export type PrStatTone = SlintEnumValues<typeof prStatTone>;

/** Row shape must match `PrTriageRow` in `dashboard-state.slint`. */
export type SlintPrTriageRow = {
  number: number;
  number_label: string;
  title: string;
  url: string;
  author_login: string;
  age_label: string;
  badge: PrBadgeKind;
  badge_label: string;
  is_draft: boolean;
  no_response: boolean;
};

/** Row shape must match `PrTriageGroup` in `dashboard-state.slint`. */
export type SlintPrTriageGroup = {
  id: string;
  label: string;
  count: number;
  unanswered_count: number;
  accent: boolean;
  expanded: boolean;
  rows: SlintPrTriageRow[];
};

/** Row shape must match `PrThemeChoice` in `dashboard-state.slint`. */
export type SlintPrThemeChoice = {
  id: string;
  label: string;
};

/** Row shape must match `PrTriageStat` in `dashboard-state.slint`. */
export type SlintPrTriageStat = {
  value: string;
  label: string;
  tone: PrStatTone;
};

export type DashboardStateHandle = {
  triage_data_ready: boolean;
  triage_loading: boolean;
  triage_load_status: string;
  triage_total: number;
  triage_shown: number;
  triage_stats: slint.ArrayModel<SlintPrTriageStat>;
  triage_groups: slint.ArrayModel<SlintPrTriageGroup>;
  triage_theme_choices: slint.ArrayModel<SlintPrThemeChoice>;
  triage_updated_label: string;
  move_dialog_open: boolean;
  move_dialog_pr_number: number;
  move_dialog_pr_title: string;
  triage_filter_text: string;
  triage_only_unanswered: boolean;
  triage_hide_core_team: boolean;
  triage_all_expanded: boolean;
  triage_refresh: () => void;
  triage_filter_changed: (text: string) => void;
  triage_only_unanswered_changed: (value: boolean) => void;
  triage_hide_core_team_changed: (value: boolean) => void;
  triage_toggle_group: (group_id: string) => void;
  triage_toggle_all: () => void;
  triage_row_activated: (url: string) => void;
  triage_move_to_group: (pr_number: number, theme_id: string) => void;
};

/** Maps to `DashboardTab` in `app-state.slint`. */
export const dashboardTab = slintEnumMembers(["itemsToReview", "securityAlerts"] as const);
export type DashboardTab = SlintEnumValues<typeof dashboardTab>;

/** Maps to `Authed` in `app-state.slint`. */
export const authed = slintEnumMembers([
  "loggedOut",
  "noGhCliInstalled",
  "ghCliVersionTooOld",
  "loggedIn",
  "authorizing",
] as const);
export type Authed = SlintEnumValues<typeof authed>;

/** Maps to `AppView` in `app-state.slint`. */
export const appView = slintEnumMembers([
  "dashboard",
  "settings",
  "timeReporting",
  "projectBoardList",
] as const);
export type AppView = SlintEnumValues<typeof appView>;

export type AppStateHandle = {
  auth: Authed;
  user_login: string;
  user_name: string;
  user_profile_url: string;
  user_status_message: string;
  user_status_emoji: string;
  avatar?: SlintRgbaImage;
  view: AppView;
  review_requests_data_ready: boolean;
  review_requests_total: number;
  review_requests_load_status: string;
  review_requests_model: slint.ArrayModel<SlintReviewRequestRow>;
  dashboard_active_tab: DashboardTab;
  security_alerts_data_ready: boolean;
  security_alerts_total: number;
  security_alerts_load_status: string;
  security_alerts_model: slint.ArrayModel<SlintSecurityAlertRow>;
  dashboard_tab_changed: (tab: DashboardTab) => void;
  projects_search: string;
  projects_load_status: string;
  projects_filtered_model: slint.ArrayModel<SlintProjectRow>;
  projects_picker_lines: slint.ArrayModel<SlintActionListLine>;
  projects_picker_options_count: number;
  projects_picker_selected_index: number;
  projects_filtered_count: number;
  projects_picker_page_index: number;
  projects_picker_page_size: number;
  project_search_changed: (query: string) => void;
  projects_picker_page_changed: (page_index: number) => void;
  sign_out: () => void;
  sign_in: () => void;
  open_project_url: (url: string) => void;
  dashboard_init: () => void;
};

/** Row shape must match `SelectOption` in `primer-select-common.slint`. */
export type SlintSelectOption = {
  value: string;
  label: string;
  enabled: boolean;
};

/** Row shape must match `ActionListLine` in `packages/primer-slint/ActionList/types.slint`. */
export type SlintActionListLine = {
  kind: string;
  label: string;
  row_variant: string;
  row_size: string;
  disabled: boolean;
  has_leading_avatar: boolean;
  avatar_source: ImageData;
  has_leading_visual: boolean;
  leading_icon: ImageData;
  description: string;
  description_layout: string;
  truncate_inline_description: boolean;
  trailing_text: string;
  inactive_text: string;
  show_trailing_loading: boolean;
  active: boolean;
  section_heading_variant: string;
};

export type SettingsStateHandle = {
  triage_repo_input: string;
  triage_repo_error: string;
  triage_repo_edited: (text: string) => void;
  triage_core_team_input: string;
  triage_core_team_edited: (text: string) => void;
  settings_init: () => void;
  settings_exited: () => void;
  primer_demo_select_options: slint.ArrayModel<SlintSelectOption>;
  primer_demo_select_changed: (value: number) => void;
  primer_demo_selected_index: number;
  security_alerts_repo_input: string;
  security_alerts_repo_error: string;
  security_alerts_repo_edited: (text: string) => void;
  settings_debug_gh_version: string;
  settings_debug_rate_limit: string;
  settings_debug_reset_at: string;
  settings_debug_countdown: string;
  settings_debug_commit_label: string;
  settings_debug_error: string;
  settings_debug_panel_loading: boolean;
};

/** Matches `TimeReportingWeekRow` in `time-reporting-state.slint` (Slint `item-id` → `item_id`). */
export type SlintTimeReportingWeekRow = {
  item_id: string;
  grid_week_key: string;
  title: string;
  url: string;
  mon: string;
  tue: string;
  wed: string;
  thu: string;
  fri: string;
  total: string;
};

/** Maps to `ProjectBoardItemKind` in `project-board-list-state.slint`. */
export const projectBoardItemKind = slintEnumMembers([
  "pullRequest",
  "issue",
  "draftIssue",
] as const);
export type ProjectBoardItemKind = SlintEnumValues<typeof projectBoardItemKind>;

/** Maps to `DataTableCellKind` in `DataTable/types.slint`. */
export const dataTableCellKind = slintEnumMembers(["text", "label", "iconText", "action"] as const);
export type DataTableCellKindWire = SlintEnumValues<typeof dataTableCellKind>;

/** Maps to `DataTableIconTint` in `DataTable/types.slint`. */
export const dataTableIconTint = slintEnumMembers(["default", "success", "done"] as const);
export type DataTableIconTintWire = SlintEnumValues<typeof dataTableIconTint>;

/** Maps to `LabelVariant` in `Label/types.slint` (cell placeholders). */
export const labelVariant = slintEnumMembers([
  "default",
  "primary",
  "secondary",
  "accent",
  "success",
  "attention",
  "severe",
  "danger",
  "done",
  "sponsors",
] as const);
export type LabelVariantWire = SlintEnumValues<typeof labelVariant>;

/** Maps to `LabelSize` in `Label/types.slint`. */
export const labelSize = slintEnumMembers(["small", "large"] as const);
export type LabelSizeWire = SlintEnumValues<typeof labelSize>;

/** Pixel buffer for Slint `image` on `DataTableCell` (Node bridge). */
export type SlintDataTableImage = {
  width: number;
  height: number;
  data: Buffer | Uint8Array;
};

/** Matches `DataTableCell` in `DataTable/types.slint` (Node uses `label_*` for hyphenated fields). */
export type SlintDataTableCell = {
  kind: DataTableCellKindWire;
  text: string;
  label_variant: LabelVariantWire;
  label_size: LabelSizeWire;
  /** Use **`ImageData`** from the slint-ui runtime (e.g. **`SlintImageData`**); plain `{ width, height, data }` breaks nested `ArrayModel` marshalling. */
  icon: ImageData;
  /** `iconText` icon tint; **`default`** for other kinds. */
  icon_tint: DataTableIconTintWire;
};

/** Matches `DataTableRow` in `DataTable/types.slint`. */
export type SlintDataTableRow = {
  id: string;
  cells: SlintDataTableCell[];
};

/** Matches `ProjectBoardListRow` in `project-board-list-state.slint`. */
export type SlintProjectBoardListRow = {
  kind: ProjectBoardItemKind;
  state: string;
  number: number;
  title: string;
  subtitle: string;
  url: string;
};

/** Matches `ImportCandidateRow` in `project-board-list-state.slint` (import dialog, PR6/7). */
export type SlintImportCandidateRow = {
  node_id: string;
  kind: ProjectBoardItemKind;
  number: number;
  title: string;
  url: string;
  selected: boolean;
};

export type ProjectBoardListStateHandle = {
  project_board_list_view_init: () => void;
  project_board_list_view_exited: () => void;
  project_board_list_refresh: () => void;
  project_board_list_open_row_url: (url: string) => void;
  project_board_page_changed: (page_index: number) => void;
  project_board_import_dialog_closed: () => void;
  project_board_import_dialog_opened: () => void;
  project_board_import_repos_search_changed: (query: string) => void;
  project_board_import_repo_selected_changed: (index: number) => void;
  project_board_import_candidates_search_changed: (query: string) => void;
  project_board_import_candidates_load_more: () => void;
  project_board_import_candidates_select_all_on_page: () => void;
  project_board_import_candidate_toggled: (node_id: string) => void;
  project_board_import_add_selected_to_project: () => void;
  project_board_import_success_dismissed: () => void;
  import_dialog_open: boolean;
  import_repos_search: string;
  import_repos_load_status: string;
  import_repo_options_count: number;
  import_repo_selected_index: number;
  import_repo_lines: slint.ArrayModel<SlintActionListLine>;
  import_candidates_load_status: string;
  import_candidate_count: number;
  import_candidate_rows: slint.ArrayModel<SlintImportCandidateRow>;
  import_candidates_search: string;
  import_candidates_has_more: boolean;
  import_candidates_load_more_busy: boolean;
  import_candidates_total_loaded: number;
  import_selected_count: number;
  import_add_selected_busy: boolean;
  import_add_selected_message: string;
  has_selected_project: boolean;
  selected_project_label: string;
  board_import_success_message: string;
  items_load_status: string;
  board_items_count: number;
  board_page_index: number;
  board_page_size: number;
  board_rows_model: slint.ArrayModel<SlintProjectBoardListRow>;
  board_data_table_rows: slint.ArrayModel<SlintDataTableRow>;
};

export type TimeReportingStateHandle = {
  time_reporting_view_init: () => void;
  time_reporting_view_exited: () => void;
  time_reporting_project_chosen: (index: number) => void;
  time_reporting_picker_cancel: () => void;
  time_reporting_open_change_project: () => void;
  time_reporting_week_prev: () => void;
  time_reporting_week_next: () => void;
  time_reporting_week_this: () => void;
  time_reporting_refresh: () => void;
  time_reporting_time_cell_clicked: (row_index: number, day_index: number) => void;
  time_reporting_open_row_url: (url: string) => void;
  time_reporting_detail_close: () => void;
  picker_allow_cancel: boolean;
  picker_open: boolean;
  has_selected_project: boolean;
  selected_project_label: string;
  week_rows_model: slint.ArrayModel<SlintTimeReportingWeekRow>;
  items_load_status: string;
  week_label: string;
  week_range_subtitle: string;
  week_hdr_mo: string;
  week_hdr_tu: string;
  week_hdr_we: string;
  week_hdr_th: string;
  week_hdr_fr: string;
  week_grid_hint: string;
  detail_open: boolean;
  detail_title: string;
  detail_body: string;
};

/** Matches [`shell-dialogs-state.slint`](../slint/shell-dialogs-state.slint) — install / version / device-flow modals. */
export type ShellDialogsStateHandle = {
  open_cli_install_page: () => void;
  open_github_device_clicked: () => void;
  no_gh_cli_dialog_open: boolean;
  gh_cli_version_dialog_open: boolean;
  auth_device_flow_open: boolean;
  gh_cli_version_block_detail: string;
  auth_device_code: string;
  auth_device_url: string;
};

/** Slint global from [`packages/primer-slint/assets/icons.slint`](../../../packages/primer-slint/assets/icons.slint) (bundled `@image-url` icons). */
export type SlintIconsGlobal = {
  pull_request: ImageData;
  issue_opened: ImageData;
  issue_closed: ImageData;
  issue_draft: ImageData;
  dot_fill: ImageData;
  sort_desc: ImageData;
  sort_asc: ImageData;
  select_chevron: ImageData;
  chevron_left: ImageData;
  chevron_right: ImageData;
  chevron_down: ImageData;
  chevron_up: ImageData;
  arrow_down: ImageData;
  arrow_up: ImageData;
  archive: ImageData;
  triangle_down: ImageData;
  alert: ImageData;
  check_circle: ImageData;
  stop: ImageData;
  info: ImageData;
  circle_check: ImageData;
  x: ImageData;
  git_pull_request_draft: ImageData;
  git_merge: ImageData;
  git_merge_queue: ImageData;
  git_pull_request_closed: ImageData;
  kebab_horizontal: ImageData;
  link: ImageData;
  link_external: ImageData;
  copy_icon: ImageData;
  gear_24: ImageData;
  moon: ImageData;
  sun: ImageData;
  inbox: ImageData;
  history: ImageData;
  layout_grid: ImageData;
  palette: ImageData;
  sign_out: ImageData;
  checkbox: ImageData;
  check: ImageData;
  search: ImageData;
  shield: ImageData;
  shield_check: ImageData;
  shield_slash: ImageData;
  shield_x: ImageData;
  skip: ImageData;
  checkbox_fill: ImageData;
  file_directory_fill: ImageData;
  file_directory_open_fill: ImageData;
  file: ImageData;
  diff_added: ImageData;
  diff_modified: ImageData;
  diff_removed: ImageData;
  diff_renamed: ImageData;
  grabber: ImageData;
  plus_circle: ImageData;
  book: ImageData;
  law: ImageData;
  location: ImageData;
  table: ImageData;
  star: ImageData;
  eye: ImageData;
  repo_forked: ImageData;
  repo: ImageData;
  toggle_switch_line: ImageData;
  toggle_switch_circle: ImageData;
};

/** Matches **`AppWindow`** in [`tokens.slint`](../../../packages/primer-slint/tokens.slint). */
export type AppWindowHandle = {
  window_width: number;
  window_height: number;
};

export type MainWindowInstance = {
  run(): Promise<void>;
  show(): void;
  hide(): void;
  window: import("slint-ui").Window;
  Icons: SlintIconsGlobal;
  AppWindow: AppWindowHandle;
  AppState: AppStateHandle;
  DashboardState: DashboardStateHandle;
  SettingsState: SettingsStateHandle;
  TimeReportingState: TimeReportingStateHandle;
  ProjectBoardListState: ProjectBoardListStateHandle;
  ShellDialogsState: ShellDialogsStateHandle;
  login_clicked?: () => void;
  viewport_changed: () => void;
  status_message: string;
};

export type MainWindowOpts = {
  status_message?: string;
};

/** Result shape of `slint.loadFile(…/main.slint)` for the exported `MainWindow` component. */
export type MainWindowModule = {
  MainWindow: new (opts: MainWindowOpts) => MainWindowInstance;
};
