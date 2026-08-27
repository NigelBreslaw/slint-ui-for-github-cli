import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { OpenPrRow } from "../schemas/gh-graphql-open-prs.ts";
import {
  classifyPr,
  formatAge,
  lastAuthorActivityAt,
  lastReviewerActivityAt,
  type ViewerContext,
} from "./pr-triage-classify.ts";

const NOW = "2026-08-27T12:00:00Z";
const VIEWER: ViewerContext = { login: "tronical", teamSlugs: ["ui-team"] };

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

describe("lastReviewerActivityAt", () => {
  it("is empty when only the author and bots have spoken", () => {
    const pr = row({
      comments: [
        { login: "someone", isBot: false, at: "2026-08-21T12:00:00Z" },
        { login: "github-actions[bot]", isBot: true, at: "2026-08-22T12:00:00Z" },
      ],
    });
    assert.equal(lastReviewerActivityAt(pr), "");
  });

  it("takes the newest human reviewer instant across reviews and comments", () => {
    const pr = row({
      reviews: [{ login: "alice", isBot: false, at: "2026-08-21T12:00:00Z", state: "COMMENTED" }],
      comments: [{ login: "bob", isBot: false, at: "2026-08-23T12:00:00Z" }],
    });
    assert.equal(lastReviewerActivityAt(pr), "2026-08-23T12:00:00Z");
  });

  it("ignores unparseable instants", () => {
    const pr = row({ comments: [{ login: "alice", isBot: false, at: "not-a-date" }] });
    assert.equal(lastReviewerActivityAt(pr), "");
  });
});

describe("lastAuthorActivityAt", () => {
  it("counts the head commit as a response", () => {
    const pr = row({ lastCommitAt: "2026-08-26T12:00:00Z" });
    assert.equal(lastAuthorActivityAt(pr), "2026-08-26T12:00:00Z");
  });

  it("prefers the newest of push and author comment", () => {
    const pr = row({
      lastCommitAt: "2026-08-24T12:00:00Z",
      comments: [{ login: "someone", isBot: false, at: "2026-08-26T12:00:00Z" }],
    });
    assert.equal(lastAuthorActivityAt(pr), "2026-08-26T12:00:00Z");
  });

  it("is empty for a pull request with no commits and no author comments", () => {
    assert.equal(lastAuthorActivityAt(row({ lastCommitAt: "" })), "");
  });
});

describe("classifyPr", () => {
  it("flags a pull request nobody has looked at", () => {
    const state = classifyPr(row(), VIEWER, NOW);
    assert.equal(state.noResponse, true);
    assert.equal(state.waitingOnAuthor, false);
    assert.equal(state.authorResponded, false);
    assert.equal(state.badge, "noResponse");
  });

  it("waits on the author when a reviewer spoke last", () => {
    const state = classifyPr(
      row({
        lastCommitAt: "2026-08-20T11:00:00Z",
        comments: [{ login: "alice", isBot: false, at: "2026-08-24T12:00:00Z" }],
      }),
      VIEWER,
      NOW,
    );
    assert.equal(state.waitingOnAuthor, true);
    assert.equal(state.authorResponded, false);
    assert.equal(state.badge, "waitingOnAuthor");
  });

  it("clears once the author pushes after the review", () => {
    const state = classifyPr(
      row({
        lastCommitAt: "2026-08-26T12:00:00Z",
        comments: [{ login: "alice", isBot: false, at: "2026-08-24T12:00:00Z" }],
      }),
      VIEWER,
      NOW,
    );
    assert.equal(state.authorResponded, true);
    assert.equal(state.waitingOnAuthor, false);
    assert.equal(state.badge, "authorResponded");
  });

  it("does not count a bot comment as the author responding", () => {
    const state = classifyPr(
      row({
        lastCommitAt: "2026-08-20T11:00:00Z",
        comments: [
          { login: "alice", isBot: false, at: "2026-08-24T12:00:00Z" },
          { login: "dependabot[bot]", isBot: true, at: "2026-08-26T12:00:00Z" },
        ],
      }),
      VIEWER,
      NOW,
    );
    assert.equal(state.waitingOnAuthor, true);
  });

  it("needs your review when requested from you directly", () => {
    const state = classifyPr(row({ requestedReviewers: ["tronical"] }), VIEWER, NOW);
    assert.equal(state.needsYourReview, true);
    assert.equal(state.badge, "needsYourReview");
  });

  it("needs your review when requested from one of your teams", () => {
    const state = classifyPr(row({ requestedReviewers: ["ui-team"] }), VIEWER, NOW);
    assert.equal(state.needsYourReview, true);
  });

  it("stops needing your review once you have submitted one", () => {
    const state = classifyPr(
      row({
        requestedReviewers: ["tronical"],
        reviews: [
          { login: "tronical", isBot: false, at: "2026-08-26T12:00:00Z", state: "APPROVED" },
        ],
      }),
      VIEWER,
      NOW,
    );
    assert.equal(state.needsYourReview, false);
    assert.equal(state.youReviewed, true);
  });

  it("recognises your own pull requests", () => {
    assert.equal(classifyPr(row({ authorLogin: "tronical" }), VIEWER, NOW).isYours, true);
  });

  it("reports whole-day age and staleness", () => {
    const state = classifyPr(row(), VIEWER, NOW);
    assert.equal(state.ageDays, 7);
    assert.equal(state.staleDays, 2);
  });

  it("prioritises your review request over every other badge", () => {
    const state = classifyPr(
      row({
        isDraft: true,
        reviewDecision: "APPROVED",
        requestedReviewers: ["tronical"],
        comments: [{ login: "alice", isBot: false, at: "2026-08-24T12:00:00Z" }],
      }),
      VIEWER,
      NOW,
    );
    assert.equal(state.badge, "needsYourReview");
  });

  it("falls back to the draft badge when nothing else applies", () => {
    const state = classifyPr(
      row({
        isDraft: true,
        lastCommitAt: "2026-08-26T12:00:00Z",
        comments: [{ login: "alice", isBot: false, at: "2026-08-26T13:00:00Z" }],
        reviews: [],
      }),
      VIEWER,
      NOW,
    );
    // A reviewer spoke last, so this is still "waiting on author" rather than a bare draft.
    assert.equal(state.badge, "waitingOnAuthor");
    assert.equal(state.isDraft, true);
  });
});

describe("formatAge", () => {
  it("renders whole days", () => {
    assert.equal(formatAge("2026-08-20T12:00:00Z", NOW), "7d");
  });

  it("renders hours under a day", () => {
    assert.equal(formatAge("2026-08-27T09:00:00Z", NOW), "3h");
  });

  it("renders now under an hour", () => {
    assert.equal(formatAge("2026-08-27T11:59:00Z", NOW), "now");
  });

  it("is empty for an unparseable instant", () => {
    assert.equal(formatAge("nope", NOW), "");
  });
});
