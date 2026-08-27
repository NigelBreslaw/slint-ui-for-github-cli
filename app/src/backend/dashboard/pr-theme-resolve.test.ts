import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";
import { matchesKeyword, resolvePrTheme, themeMatchesPr } from "./pr-theme-resolve.ts";
import {
  defaultPrThemesConfig,
  OTHER_THEME_ID,
  type PrTheme,
  type PrThemesConfig,
} from "./pr-themes.ts";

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

describe("matchesKeyword", () => {
  it("is case insensitive", () => {
    assert.equal(matchesKeyword("Add WGPU surface", "wgpu"), true);
  });

  it("respects word boundaries for short keywords", () => {
    assert.equal(matchesKeyword("Toggle the switch", "gl"), false);
    assert.equal(matchesKeyword("Use the GL backend", "gl"), true);
  });

  it("matches the plural of a singular keyword", () => {
    assert.equal(matchesKeyword("Skip drawing glyphs", "glyph"), true);
    assert.equal(matchesKeyword("Add support for Gray8 images", "image"), true);
    assert.equal(matchesKeyword("Compiler matches the arm", "match"), true);
  });

  it("does not let the plural rule widen a short keyword", () => {
    assert.equal(matchesKeyword("Fix the toggle", "gl"), false);
    assert.equal(matchesKeyword("Fix table layout", "tab"), false);
    assert.equal(matchesKeyword("Fix tabs order", "tab"), true);
  });

  it("does not fire tab on table", () => {
    assert.equal(matchesKeyword("Fix table layout", "tab"), false);
    assert.equal(matchesKeyword("Fix tab order", "tab"), true);
  });

  it("matches keywords containing punctuation as written", () => {
    assert.equal(matchesKeyword("Port slint-sc runtime", "slint-sc"), true);
    assert.equal(matchesKeyword("Update Node.js bindings", "node.js"), true);
  });

  it("does not treat the keyword as a regular expression", () => {
    assert.equal(matchesKeyword("literal a.c text", "a.c"), true);
    assert.equal(matchesKeyword("literal abc text", "a.c"), false);
  });

  it("ignores an empty keyword", () => {
    assert.equal(matchesKeyword("anything", "   "), false);
  });
});

describe("themeMatchesPr", () => {
  const theme: PrTheme = {
    id: "t",
    label: "T",
    match: { titleAny: ["wgpu"], labelsAny: ["gpu"], authorAny: ["alice"] },
  };

  it("matches on title", () => {
    assert.equal(themeMatchesPr(theme, row({ title: "Add WGPU surface" })), true);
  });

  it("matches on label regardless of case", () => {
    assert.equal(themeMatchesPr(theme, row({ labels: ["GPU"] })), true);
  });

  it("matches on author", () => {
    assert.equal(themeMatchesPr(theme, row({ authorLogin: "Alice" })), true);
  });

  it("matches bot authors when the rule asks for them", () => {
    const bots: PrTheme = { id: "b", label: "B", match: { authorIsBot: true } };
    assert.equal(themeMatchesPr(bots, row({ authorIsBot: true })), true);
    assert.equal(themeMatchesPr(bots, row({ authorIsBot: false })), false);
  });

  it("never matches an empty rule set", () => {
    assert.equal(themeMatchesPr({ id: "x", label: "X", match: {} }, row()), false);
  });
});

describe("resolvePrTheme", () => {
  const config: PrThemesConfig = {
    schemaVersion: 1,
    themes: [
      { id: "gpu", label: "GPU", match: { titleAny: ["wgpu", "skia"] } },
      { id: "images", label: "Images", match: { titleAny: ["image"] } },
      { id: OTHER_THEME_ID, label: "Other", match: {} },
    ],
    overrides: {},
  };

  it("takes the first matching theme in order", () => {
    assert.equal(resolvePrTheme(row({ title: "Skia image upload" }), config), "gpu");
  });

  it("falls back to the catch-all", () => {
    assert.equal(resolvePrTheme(row({ title: "Tidy up" }), config), OTHER_THEME_ID);
  });

  it("lets an override win over the rules", () => {
    const pinned = { ...config, overrides: { "7": "images" } };
    assert.equal(resolvePrTheme(row({ number: 7, title: "Skia upload" }), pinned), "images");
  });

  it("ignores an override pointing at an unknown theme", () => {
    const pinned = { ...config, overrides: { "7": "nope" } };
    assert.equal(resolvePrTheme(row({ number: 7, title: "Skia upload" }), pinned), "gpu");
  });
});

describe("defaultPrThemesConfig", () => {
  it("ends with the catch-all theme", () => {
    const config = defaultPrThemesConfig();
    assert.equal(config.themes[config.themes.length - 1]?.id, OTHER_THEME_ID);
  });

  it("has unique theme ids", () => {
    const ids = defaultPrThemesConfig().themes.map((theme) => theme.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("routes a representative pull request to the expected theme", () => {
    const config = defaultPrThemesConfig();
    assert.equal(
      resolvePrTheme(row({ title: "Restructure the safety manual" }), config),
      "safety-docs",
    );
    assert.equal(
      resolvePrTheme(row({ title: "Route all backend input through dispatch_event" }), config),
      "input-dispatch",
    );
  });

  it("seeds overrides that all point at a real theme", () => {
    const config = defaultPrThemesConfig();
    const ids = new Set(config.themes.map((theme) => theme.id));
    const entries = Object.entries(config.overrides);
    assert.ok(entries.length > 0);
    for (const [prNumber, themeId] of entries) {
      assert.match(prNumber, /^\d+$/);
      assert.ok(ids.has(themeId), `override ${prNumber} points at unknown theme ${themeId}`);
      assert.notEqual(themeId, OTHER_THEME_ID, `override ${prNumber} pins the catch-all`);
    }
  });

  it("lets a seeded override beat a rule that would claim the pull request", () => {
    const config = defaultPrThemesConfig();
    // #12009 "Flickable Snapping" is pinned nowhere, so the widgets rule claims it...
    assert.equal(
      resolvePrTheme(row({ number: 12009, title: "Flickable Snapping" }), config),
      "widgets-api",
    );
    // ...while #12483, pinned to text input, stays there despite mentioning the winit backend.
    assert.equal(
      resolvePrTheme(
        row({
          number: 12483,
          title: "Add public Window API to drive copy/cut/paste; winit web backend",
        }),
        config,
      ),
      "text-input",
    );
  });

  it("is a deep copy so callers cannot mutate the seed", () => {
    const first = defaultPrThemesConfig();
    first.themes[0]!.match.titleAny = ["mutated"];
    first.overrides["12823"] = "mutated";
    assert.notDeepEqual(defaultPrThemesConfig().themes[0]?.match.titleAny, ["mutated"]);
    assert.notEqual(defaultPrThemesConfig().overrides["12823"], "mutated");
  });
});
