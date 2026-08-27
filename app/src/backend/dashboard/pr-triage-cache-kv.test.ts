import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";
import {
  formatUpdatedLabel,
  parsePrTriageCacheJson,
  PR_TRIAGE_CACHE_SCHEMA_VERSION,
} from "./pr-triage-cache-kv.ts";

const REPO = "slint-ui/slint";

function row(overrides: Partial<OpenPrRow> = {}): OpenPrRow {
  return {
    number: 1,
    title: "Some change",
    url: "u",
    isDraft: false,
    createdAt: "2026-08-20T12:00:00Z",
    updatedAt: "2026-08-25T12:00:00Z",
    authorLogin: "someone",
    authorIsBot: false,
    repoLabel: REPO,
    labels: [],
    reviewDecision: "REVIEW_REQUIRED",
    requestedReviewers: [],
    reviews: [],
    comments: [],
    lastCommitAt: "",
    checksState: "",
    ...overrides,
  };
}

function blob(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    schemaVersion: PR_TRIAGE_CACHE_SCHEMA_VERSION,
    repository: REPO,
    fetchedAt: "2026-08-27T12:00:00Z",
    rows: [row()],
    ...overrides,
  });
}

describe("parsePrTriageCacheJson", () => {
  it("reads a well-formed blob", () => {
    const cache = parsePrTriageCacheJson(blob(), REPO);
    assert.equal(cache?.rows.length, 1);
    assert.equal(cache?.repository, REPO);
  });

  it("rejects invalid JSON and schema mismatches", () => {
    assert.equal(parsePrTriageCacheJson("{", REPO), null);
    assert.equal(parsePrTriageCacheJson(blob({ schemaVersion: 99 }), REPO), null);
  });

  it("refuses a cache belonging to another repository", () => {
    assert.equal(parsePrTriageCacheJson(blob(), "other/repo"), null);
  });

  it("rejects an unparseable timestamp", () => {
    assert.equal(parsePrTriageCacheJson(blob({ fetchedAt: "nope" }), REPO), null);
  });

  it("drops malformed rows and rejects a blob left with none", () => {
    const mixed = parsePrTriageCacheJson(blob({ rows: [row(), { nope: true }] }), REPO);
    assert.equal(mixed?.rows.length, 1);
    assert.equal(parsePrTriageCacheJson(blob({ rows: [{ nope: true }] }), REPO), null);
    assert.equal(parsePrTriageCacheJson(blob({ rows: [] }), REPO), null);
  });
});

describe("formatUpdatedLabel", () => {
  const now = "2026-08-27T12:00:00Z";

  it("says just now under a minute", () => {
    assert.equal(formatUpdatedLabel("2026-08-27T11:59:30Z", now), "Updated just now");
  });

  it("counts minutes, hours, and days", () => {
    assert.equal(formatUpdatedLabel("2026-08-27T11:56:00Z", now), "Updated 4 min ago");
    assert.equal(formatUpdatedLabel("2026-08-27T09:00:00Z", now), "Updated 3 h ago");
    assert.equal(formatUpdatedLabel("2026-08-25T12:00:00Z", now), "Updated 2 d ago");
  });

  it("is empty for an unparseable instant", () => {
    assert.equal(formatUpdatedLabel("nope", now), "");
  });
});
