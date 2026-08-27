import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  isBotLogin,
  openPrsSearchQueryString,
  parseOpenPrsSearchPage,
} from "./gh-graphql-open-prs.ts";

const fixturesDir = join(dirname(fileURLToPath(import.meta.url)), "../test/fixtures/graphql");

function load(name: string): unknown {
  return JSON.parse(readFileSync(join(fixturesDir, name), "utf8")) as unknown;
}

describe("isBotLogin", () => {
  it("detects the Bot typename", () => {
    assert.equal(isBotLogin("dependabot", "Bot"), true);
  });

  it("detects the [bot] login suffix", () => {
    assert.equal(isBotLogin("github-actions[bot]", "User"), true);
  });

  it("leaves humans alone", () => {
    assert.equal(isBotLogin("tronical", "User"), false);
  });
});

describe("openPrsSearchQueryString", () => {
  it("scopes the search to one repository", () => {
    assert.equal(openPrsSearchQueryString("slint-ui/slint"), "is:open is:pr repo:slint-ui/slint");
  });
});

describe("parseOpenPrsSearchPage", () => {
  it("rejects a non-object response", () => {
    const res = parseOpenPrsSearchPage(null);
    assert.equal(res.ok, false);
  });

  it("surfaces the first GraphQL error when data.search is missing", () => {
    const res = parseOpenPrsSearchPage({ errors: [{ message: "Bad credentials" }] });
    assert.equal(res.ok, false);
    assert.match(res.ok ? "" : res.message, /Bad credentials/);
  });

  it("skips nodes that are not pull requests instead of failing the page", () => {
    const res = parseOpenPrsSearchPage(load("dashboard-open-prs-page.json"));
    assert.equal(res.ok, true);
    if (!res.ok) {
      return;
    }
    assert.equal(res.page.skipped, 1);
    assert.ok(res.page.rows.length >= 4);
  });

  it("flattens review-thread comments in with issue comments", () => {
    const res = parseOpenPrsSearchPage(load("dashboard-open-prs-page.json"));
    assert.equal(res.ok, true);
    if (!res.ok) {
      return;
    }
    const withThreads = res.page.rows.find((row) => row.comments.length > 0);
    assert.ok(withThreads !== undefined);
    for (const comment of withThreads.comments) {
      assert.equal(typeof comment.login, "string");
      assert.equal(typeof comment.isBot, "boolean");
      assert.ok(!Number.isNaN(Date.parse(comment.at)));
    }
  });

  it("marks bot authors", () => {
    const res = parseOpenPrsSearchPage(load("dashboard-open-prs-page.json"));
    assert.equal(res.ok, true);
    if (!res.ok) {
      return;
    }
    const bot = res.page.rows.find((row) => row.authorIsBot);
    assert.ok(bot !== undefined, "fixture should contain one bot-authored pull request");
  });

  it("reports the page cursor", () => {
    const res = parseOpenPrsSearchPage(load("dashboard-open-prs-page.json"));
    assert.equal(res.ok, true);
    if (!res.ok) {
      return;
    }
    assert.equal(res.page.hasNextPage, false);
    assert.equal(res.page.endCursor, null);
  });
});
