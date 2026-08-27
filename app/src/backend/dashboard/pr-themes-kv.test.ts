import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parsePrThemesJson, setPrThemeOverride } from "./pr-themes-kv.ts";
import { defaultPrThemesConfig, OTHER_THEME_ID, PR_THEMES_SCHEMA_VERSION } from "./pr-themes.ts";

function serialized(partial: Record<string, unknown>): string {
  return JSON.stringify({ schemaVersion: PR_THEMES_SCHEMA_VERSION, ...partial });
}

describe("parsePrThemesJson", () => {
  it("returns null for invalid JSON", () => {
    assert.equal(parsePrThemesJson("{nope"), null);
  });

  it("returns null for a mismatched schema version", () => {
    assert.equal(parsePrThemesJson(JSON.stringify({ schemaVersion: 99, themes: [] })), null);
  });

  it("returns null when there are no usable themes", () => {
    assert.equal(parsePrThemesJson(serialized({ themes: [] })), null);
    assert.equal(parsePrThemesJson(serialized({ themes: [{ id: "" }] })), null);
  });

  it("keeps well-formed themes and drops malformed ones", () => {
    const config = parsePrThemesJson(
      serialized({
        themes: [
          { id: "a", label: "A", match: { titleAny: ["x"] } },
          { id: "", label: "bad" },
          { id: "b", label: "B" },
        ],
      }),
    );
    assert.ok(config !== null);
    assert.deepEqual(
      config.themes.map((theme) => theme.id),
      ["a", "b", OTHER_THEME_ID],
    );
  });

  it("drops duplicate theme ids", () => {
    const config = parsePrThemesJson(
      serialized({
        themes: [
          { id: "a", label: "A" },
          { id: "a", label: "Again" },
        ],
      }),
    );
    assert.ok(config !== null);
    assert.equal(config.themes.filter((theme) => theme.id === "a").length, 1);
  });

  it("always ends with a rule-free catch-all", () => {
    const config = parsePrThemesJson(
      serialized({
        themes: [
          { id: OTHER_THEME_ID, label: "Other", match: { titleAny: ["everything"] } },
          { id: "a", label: "A" },
        ],
      }),
    );
    assert.ok(config !== null);
    const last = config.themes[config.themes.length - 1];
    assert.equal(last?.id, OTHER_THEME_ID);
    assert.deepEqual(last?.match, {});
  });

  it("keeps only numeric override keys", () => {
    const config = parsePrThemesJson(
      serialized({
        themes: [{ id: "a", label: "A" }],
        overrides: { "12": "a", nope: "a", "13": 7 },
      }),
    );
    assert.ok(config !== null);
    assert.deepEqual(config.overrides, { "12": "a" });
  });

  it("round-trips the seed", () => {
    const config = parsePrThemesJson(JSON.stringify(defaultPrThemesConfig()));
    assert.ok(config !== null);
    assert.deepEqual(
      config.themes.map((theme) => theme.id),
      defaultPrThemesConfig().themes.map((theme) => theme.id),
    );
  });
});

describe("setPrThemeOverride", () => {
  it("adds a pin without mutating the input", () => {
    const before = defaultPrThemesConfig();
    const snapshot = { ...before.overrides };
    const after = setPrThemeOverride(before, 99999, "docs-or-anything");
    assert.deepEqual(before.overrides, snapshot);
    assert.equal(after.overrides["99999"], "docs-or-anything");
  });

  it("repins a pull request the seed already assigned", () => {
    const before = defaultPrThemesConfig();
    assert.equal(before.overrides["12823"], "input-dispatch");
    assert.equal(setPrThemeOverride(before, 12823, "images").overrides["12823"], "images");
  });

  it("clears a pin when the theme id is empty", () => {
    const pinned = setPrThemeOverride(defaultPrThemesConfig(), 12823, "input-dispatch");
    assert.equal(setPrThemeOverride(pinned, 12823, "").overrides["12823"], undefined);
  });

  it("keeps seeded overrides through a store round-trip", () => {
    const restored = parsePrThemesJson(JSON.stringify(defaultPrThemesConfig()));
    assert.equal(restored?.overrides["12823"], "input-dispatch");
    assert.equal(Object.keys(restored?.overrides ?? {}).length, 82);
  });
});
