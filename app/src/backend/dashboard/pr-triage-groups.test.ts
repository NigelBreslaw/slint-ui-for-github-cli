import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";
import type { ViewerContext } from "./pr-triage-classify.ts";
import {
  badgeLabel,
  buildPrTriageView,
  rowMatchesFilter,
  YOURS_GROUP_ID,
  type PrTriageRowView,
  type PrTriageViewInput,
} from "./pr-triage-groups.ts";
import { OTHER_THEME_ID, type PrThemesConfig } from "./pr-themes.ts";

const NOW = "2026-08-27T12:00:00Z";
const VIEWER: ViewerContext = { login: "tronical", teamSlugs: [] };

const THEMES: PrThemesConfig = {
  schemaVersion: 1,
  themes: [
    { id: "gpu", label: "GPU", match: { titleAny: ["wgpu"] } },
    { id: "docs", label: "Docs", match: { titleAny: ["docs"] } },
    { id: OTHER_THEME_ID, label: "Other", match: {} },
  ],
  overrides: {},
};

function row(overrides: Partial<OpenPrRow> = {}): OpenPrRow {
  return {
    number: 1,
    title: "Some change",
    url: "https://github.com/slint-ui/slint/pull/1",
    isDraft: false,
    createdAt: "2026-08-20T12:00:00Z",
    updatedAt: "2026-08-25T12:00:00Z",
    authorLogin: "someone",
    authorIsBot: false,
    repoLabel: "slint-ui/slint",
    labels: [],
    reviewDecision: "REVIEW_REQUIRED",
    requestedReviewers: [],
    reviews: [],
    comments: [],
    lastCommitAt: "2026-08-20T11:00:00Z",
    checksState: "SUCCESS",
    ...overrides,
  };
}

function input(overrides: Partial<PrTriageViewInput> = {}): PrTriageViewInput {
  return {
    rows: [],
    themes: THEMES,
    viewer: VIEWER,
    coreTeamLogins: [],
    nowIso: NOW,
    filterText: "",
    onlyUnanswered: false,
    hideCoreTeam: false,
    ...overrides,
  };
}

function rowView(overrides: Partial<PrTriageRowView> = {}): PrTriageRowView {
  return {
    number: 12823,
    numberLabel: "#12823",
    title: "Route input through dispatch",
    url: "u",
    authorLogin: "alice",
    ageLabel: "8d",
    badge: "noResponse",
    badgeLabel: "no response",
    isDraft: false,
    noResponse: true,
    isCoreTeam: false,
    ...overrides,
  };
}

describe("badgeLabel", () => {
  it("is empty for no badge", () => {
    assert.equal(badgeLabel("none"), "");
  });

  it("labels every other badge", () => {
    for (const badge of [
      "needsYourReview",
      "authorResponded",
      "waitingOnAuthor",
      "noResponse",
      "approved",
      "draft",
    ] as const) {
      assert.ok(badgeLabel(badge).length > 0, badge);
    }
  });
});

describe("rowMatchesFilter", () => {
  it("keeps everything for an empty filter", () => {
    assert.equal(rowMatchesFilter(rowView(), "   "), true);
  });

  it("matches the title case-insensitively", () => {
    assert.equal(rowMatchesFilter(rowView(), "DISPATCH"), true);
  });

  it("matches the author", () => {
    assert.equal(rowMatchesFilter(rowView(), "ali"), true);
  });

  it("matches the number with or without a leading hash", () => {
    assert.equal(rowMatchesFilter(rowView(), "12823"), true);
    assert.equal(rowMatchesFilter(rowView(), "#12823"), true);
  });

  it("rejects a non-match", () => {
    assert.equal(rowMatchesFilter(rowView(), "zzz"), false);
  });
});

describe("buildPrTriageView", () => {
  it("pins the viewer's own pull requests first with an accent", () => {
    const view = buildPrTriageView(
      input({
        rows: [
          row({ number: 1, title: "Add wgpu surface", authorLogin: "alice" }),
          row({ number: 2, title: "Fix docs", authorLogin: "tronical" }),
        ],
      }),
    );
    assert.equal(view.groups[0]?.id, YOURS_GROUP_ID);
    assert.equal(view.groups[0]?.label, "Your open PRs (tronical)");
    assert.equal(view.groups[0]?.accent, true);
    assert.equal(view.groups[0]?.count, 1);
  });

  it("puts each pull request in exactly one group", () => {
    const view = buildPrTriageView(
      input({ rows: [row({ number: 2, title: "Fix docs", authorLogin: "tronical" })] }),
    );
    const ids = view.groups.flatMap((group) => group.rows.map((r) => r.number));
    assert.deepEqual(ids, [2]);
  });

  it("orders theme groups as configured and drops empty ones", () => {
    const view = buildPrTriageView(
      input({
        rows: [
          row({ number: 1, title: "Fix docs", authorLogin: "alice" }),
          row({ number: 2, title: "Add wgpu surface", authorLogin: "bob" }),
        ],
      }),
    );
    assert.deepEqual(
      view.groups.map((group) => group.id),
      ["gpu", "docs"],
    );
  });

  it("counts unanswered rows per group", () => {
    const answered = row({
      number: 1,
      title: "Fix docs",
      authorLogin: "alice",
      comments: [{ login: "bob", isBot: false, at: "2026-08-26T12:00:00Z" }],
    });
    const view = buildPrTriageView(
      input({ rows: [answered, row({ number: 2, title: "More docs", authorLogin: "alice" })] }),
    );
    const docs = view.groups.find((group) => group.id === "docs");
    assert.equal(docs?.count, 2);
    assert.equal(docs?.unansweredCount, 1);
  });

  it("filters by text without changing the tiles", () => {
    const view = buildPrTriageView(
      input({
        rows: [
          row({ number: 1, title: "Fix docs", authorLogin: "alice" }),
          row({ number: 2, title: "Add wgpu surface", authorLogin: "bob" }),
        ],
        filterText: "wgpu",
      }),
    );
    assert.equal(view.shown, 1);
    assert.equal(view.total, 2);
    assert.equal(view.stats[0]?.value, "2");
  });

  it("keeps only unanswered rows when asked", () => {
    const answered = row({
      number: 1,
      title: "Fix docs",
      authorLogin: "alice",
      comments: [{ login: "bob", isBot: false, at: "2026-08-26T12:00:00Z" }],
    });
    const view = buildPrTriageView(
      input({
        rows: [answered, row({ number: 2, title: "More docs", authorLogin: "alice" })],
        onlyUnanswered: true,
      }),
    );
    assert.equal(view.shown, 1);
    assert.deepEqual(
      view.groups.flatMap((group) => group.rows.map((r) => r.number)),
      [2],
    );
  });

  it("hides core-team authors when asked", () => {
    const view = buildPrTriageView(
      input({
        rows: [
          row({ number: 1, title: "Fix docs", authorLogin: "alice" }),
          row({ number: 2, title: "More docs", authorLogin: "bob" }),
        ],
        coreTeamLogins: ["Alice"],
        hideCoreTeam: true,
      }),
    );
    assert.equal(view.shown, 1);
    assert.deepEqual(
      view.groups.flatMap((group) => group.rows.map((r) => r.number)),
      [2],
    );
  });

  it("splits zero-response tiles by core-team membership", () => {
    const view = buildPrTriageView(
      input({
        rows: [
          row({ number: 1, title: "Fix docs", authorLogin: "alice" }),
          row({ number: 2, title: "More docs", authorLogin: "outsider" }),
          row({ number: 3, title: "Even more docs", authorLogin: "outsider" }),
        ],
        coreTeamLogins: ["alice"],
      }),
    );
    const byLabel = new Map(view.stats.map((stat) => [stat.label, stat.value]));
    assert.equal(byLabel.get("external, zero response"), "2");
    assert.equal(byLabel.get("core-team WIP, zero response"), "1");
  });

  it("counts drafts across the whole repository", () => {
    const view = buildPrTriageView(
      input({
        rows: [
          row({ number: 1, title: "Fix docs", isDraft: true, authorLogin: "alice" }),
          row({ number: 2, title: "More docs", authorLogin: "alice" }),
        ],
        filterText: "More",
      }),
    );
    assert.equal(view.stats[1]?.value, "1");
  });

  it("labels the yours tile with the viewer login", () => {
    const view = buildPrTriageView(input({ rows: [row({ authorLogin: "tronical" })] }));
    assert.equal(view.stats[4]?.label, "yours (tronical)");
    assert.equal(view.stats[4]?.value, "1");
  });

  it("omits the yours group when signed out", () => {
    const view = buildPrTriageView(
      input({ rows: [row({ authorLogin: "" })], viewer: { login: "", teamSlugs: [] } }),
    );
    assert.ok(view.groups.every((group) => group.id !== YOURS_GROUP_ID));
  });

  it("returns no groups but real tiles when everything is filtered out", () => {
    const view = buildPrTriageView(input({ rows: [row()], filterText: "nothing-matches" }));
    assert.deepEqual(view.groups, []);
    assert.equal(view.shown, 0);
    assert.equal(view.total, 1);
  });
});
