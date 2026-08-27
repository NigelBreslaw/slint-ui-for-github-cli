/**
 * Derives per-pull-request triage state from an `OpenPrRow`.
 *
 * Everything here is pure and timestamp-driven so it can be unit tested without `gh`. "Activity"
 * always means a human other than the pull request author: bots (CI, Dependabot, review reminders)
 * and the author's own comments never count as somebody having looked at the change.
 */
import type { OpenPrRow, PrActorEvent } from "../schemas/gh-graphql-open-prs.ts";

/** Highest-priority state wins when a row can only show one badge. */
export type PrBadgeKind =
  | "needsYourReview"
  | "authorResponded"
  | "waitingOnAuthor"
  | "noResponse"
  | "approved"
  | "draft"
  | "none";

type PrTriageState = {
  /** Nobody but the author (and bots) has reviewed or commented. */
  noResponse: boolean;
  /** A reviewer spoke last; the author has not pushed or replied since. */
  waitingOnAuthor: boolean;
  /** The author pushed or replied after the last reviewer activity. */
  authorResponded: boolean;
  /** Review requested from the viewer (or one of their teams) and not yet submitted. */
  needsYourReview: boolean;
  /** The viewer has already submitted a review. */
  youReviewed: boolean;
  /** The viewer opened the pull request. */
  isYours: boolean;
  approved: boolean;
  changesRequested: boolean;
  isDraft: boolean;
  /** Whole days since `createdAt`. */
  ageDays: number;
  /** Whole days since `updatedAt`. */
  staleDays: number;
  /** ISO instant of the newest non-author, non-bot review or comment; empty when none. */
  lastReviewerActivityAt: string;
  /** ISO instant of the newest author push, comment, or reply; empty when none. */
  lastAuthorActivityAt: string;
  badge: PrBadgeKind;
};

export type ViewerContext = {
  login: string;
  /** Team slugs the viewer belongs to, for team review requests. */
  teamSlugs: string[];
};

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isHumanOther(event: PrActorEvent, authorLogin: string): boolean {
  return !event.isBot && event.login !== authorLogin;
}

/** Ignores unparseable instants rather than propagating `NaN` into comparisons. */
function maxInstant(instants: readonly string[]): string {
  let best = "";
  for (const instant of instants) {
    if (instant.length === 0 || Number.isNaN(Date.parse(instant))) {
      continue;
    }
    if (best === "" || Date.parse(instant) > Date.parse(best)) {
      best = instant;
    }
  }
  return best;
}

function wholeDaysSince(instant: string, nowMs: number): number {
  const then = Date.parse(instant);
  if (Number.isNaN(then)) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - then) / MS_PER_DAY));
}

/** Newest review or comment left by anyone other than the author and bots. */
export function lastReviewerActivityAt(row: OpenPrRow): string {
  const instants: string[] = [];
  for (const review of row.reviews) {
    if (isHumanOther(review, row.authorLogin)) {
      instants.push(review.at);
    }
  }
  for (const comment of row.comments) {
    if (isHumanOther(comment, row.authorLogin)) {
      instants.push(comment.at);
    }
  }
  return maxInstant(instants);
}

/**
 * Newest author activity: a pushed commit, an issue comment, or a review-thread reply.
 *
 * The head commit counts even when the author did not write it — a push is a response either way,
 * and `committedDate` is the only push-time signal in the selection.
 */
export function lastAuthorActivityAt(row: OpenPrRow): string {
  const instants: string[] = [row.lastCommitAt];
  for (const comment of row.comments) {
    if (comment.login === row.authorLogin) {
      instants.push(comment.at);
    }
  }
  return maxInstant(instants);
}

function pickBadge(state: Omit<PrTriageState, "badge">): PrBadgeKind {
  if (state.needsYourReview) {
    return "needsYourReview";
  }
  if (state.authorResponded) {
    return "authorResponded";
  }
  if (state.waitingOnAuthor) {
    return "waitingOnAuthor";
  }
  if (state.approved) {
    return "approved";
  }
  if (state.noResponse) {
    return "noResponse";
  }
  if (state.isDraft) {
    return "draft";
  }
  return "none";
}

export function classifyPr(row: OpenPrRow, viewer: ViewerContext, nowIso: string): PrTriageState {
  const nowMs = Date.parse(nowIso);
  const reviewerAt = lastReviewerActivityAt(row);
  const authorAt = lastAuthorActivityAt(row);

  const noResponse = reviewerAt === "";
  const authorRespondedSince =
    reviewerAt !== "" && authorAt !== "" && Date.parse(authorAt) > Date.parse(reviewerAt);

  const requestedFromViewer =
    row.requestedReviewers.includes(viewer.login) ||
    row.requestedReviewers.some((slug) => viewer.teamSlugs.includes(slug));
  const youReviewed = row.reviews.some((review) => review.login === viewer.login);

  const partial: Omit<PrTriageState, "badge"> = {
    noResponse,
    waitingOnAuthor: reviewerAt !== "" && !authorRespondedSince,
    authorResponded: authorRespondedSince,
    needsYourReview: requestedFromViewer && !youReviewed,
    youReviewed,
    isYours: row.authorLogin === viewer.login && viewer.login !== "",
    approved: row.reviewDecision === "APPROVED",
    changesRequested: row.reviewDecision === "CHANGES_REQUESTED",
    isDraft: row.isDraft,
    ageDays: wholeDaysSince(row.createdAt, nowMs),
    staleDays: wholeDaysSince(row.updatedAt, nowMs),
    lastReviewerActivityAt: reviewerAt,
    lastAuthorActivityAt: authorAt,
  };

  return { ...partial, badge: pickBadge(partial) };
}

/** `201d`, `9d`, `3h`, `now` — matches the compact age column in the triage view. */
export function formatAge(instant: string, nowIso: string): string {
  const then = Date.parse(instant);
  const now = Date.parse(nowIso);
  if (Number.isNaN(then) || Number.isNaN(now)) {
    return "";
  }
  const ms = Math.max(0, now - then);
  const days = Math.floor(ms / MS_PER_DAY);
  if (days > 0) {
    return `${days}d`;
  }
  const hours = Math.floor(ms / (60 * 60 * 1000));
  if (hours > 0) {
    return `${hours}h`;
  }
  return "now";
}
