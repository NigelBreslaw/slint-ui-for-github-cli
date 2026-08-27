/**
 * Settings fields for the PR triage view: the repository to triage and the core-team login list.
 *
 * Mirrors `settings-security-alerts-repo.ts` — validate, persist to SQLite KV, then tell the
 * dashboard what changed so it can refetch or merely re-count.
 */
import { assignProperties } from "slint-bridge-kit";
import type { MainWindowInstance } from "../../bridges/node/slint-interface.ts";
import {
  formatCoreTeamLoginsField,
  isValidRepository,
  parseCoreTeamLoginsField,
  readPrTriageSettings,
  writePrTriageSettings,
} from "../dashboard/pr-triage-settings-kv.ts";
import { onPrTriageSettingsChanged } from "../dashboard/dashboard-ui.ts";

export function hydratePrTriageSettings(window: MainWindowInstance): void {
  const settings = readPrTriageSettings();
  assignProperties(window.SettingsState, {
    triage_repo_input: settings.repository,
    triage_repo_error: "",
    triage_core_team_input: formatCoreTeamLoginsField(settings.coreTeamLogins),
  });
}

export function applyPrTriageRepoEdited(window: MainWindowInstance, text: string): void {
  const trimmed = text.trim();
  if (!isValidRepository(trimmed)) {
    window.SettingsState.triage_repo_error = "Enter a repository as owner/name.";
    return;
  }
  const settings = readPrTriageSettings();
  if (settings.repository === trimmed) {
    assignProperties(window.SettingsState, { triage_repo_error: "" });
    return;
  }
  writePrTriageSettings({ ...settings, repository: trimmed });
  assignProperties(window.SettingsState, {
    triage_repo_error: "",
    triage_repo_input: trimmed,
  });
  onPrTriageSettingsChanged(window, true);
}

export function applyPrTriageCoreTeamEdited(window: MainWindowInstance, text: string): void {
  const logins = parseCoreTeamLoginsField(text);
  const settings = readPrTriageSettings();
  writePrTriageSettings({ ...settings, coreTeamLogins: logins });
  assignProperties(window.SettingsState, {
    triage_core_team_input: formatCoreTeamLoginsField(logins),
  });
  onPrTriageSettingsChanged(window, false);
}
