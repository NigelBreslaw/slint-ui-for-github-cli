/**
 * Runtime shape for `gh api graphql` with `search(type: ISSUE, …)` over every open pull request
 * in one repository, selecting the fields the dashboard needs to derive triage state.
 *
 * The search also matches issues when a caller forgets `is:pr`; those nodes come back as `{}`
 * because the selection is a single `... on PullRequest` fragment, so nodes are validated one at
 * a time and non-matching ones are skipped rather than failing the whole page.
 */
import { type } from "arktype";

const pageInfoSchema = type({
  hasNextPage: "boolean",
  endCursor: "string | null",
});

/** `User`, `Bot`, `Organization`, or `Mannequin`; null for deleted accounts. */
const actorSchema = type({
  login: "string",
  __typename: "string",
});

const nullableActor = actorSchema.or(type.null);

const reviewSchema = type({
  state: "string",
  submittedAt: "string | null",
  author: nullableActor.optional(),
});

const commentSchema = type({
  createdAt: "string",
  author: nullableActor.optional(),
});

const requestedReviewerSchema = type({
  login: "string",
})
  .or(
    type({
      slug: "string",
    }),
  )
  .or(type({}));

const pullRequestSchema = type({
  number: "number",
  title: "string",
  url: "string",
  isDraft: "boolean",
  createdAt: "string",
  updatedAt: "string",
  author: nullableActor.optional(),
  repository: type({ nameWithOwner: "string" }),
  labels: type({ nodes: type({ name: "string" }).or(type.null).array() }).or(type.null),
  /** `APPROVED` / `CHANGES_REQUESTED` / `REVIEW_REQUIRED`; null before any review is required. */
  reviewDecision: "string | null",
  reviewRequests: type({
    nodes: type({ requestedReviewer: requestedReviewerSchema.or(type.null) })
      .or(type.null)
      .array(),
  }).or(type.null),
  latestReviews: type({ nodes: reviewSchema.or(type.null).array() }).or(type.null),
  comments: type({
    totalCount: "number",
    nodes: commentSchema.or(type.null).array(),
  }).or(type.null),
  reviewThreads: type({
    nodes: type({ comments: type({ nodes: commentSchema.or(type.null).array() }) })
      .or(type.null)
      .array(),
  }).or(type.null),
  commits: type({
    nodes: type({
      commit: type({
        committedDate: "string",
        statusCheckRollup: type({ state: "string" }).or(type.null),
      }),
    })
      .or(type.null)
      .array(),
  }).or(type.null),
});

const searchConnectionSchema = type({
  issueCount: "number",
  pageInfo: pageInfoSchema,
  nodes: "unknown[]",
});

/** One actor on a review or comment, flattened so callers never re-check for bots. */
export type PrActorEvent = {
  login: string;
  isBot: boolean;
  at: string;
};

export type OpenPrRow = {
  number: number;
  title: string;
  url: string;
  isDraft: boolean;
  createdAt: string;
  updatedAt: string;
  /** Empty when the author account is deleted. */
  authorLogin: string;
  authorIsBot: boolean;
  repoLabel: string;
  labels: string[];
  /** `APPROVED` / `CHANGES_REQUESTED` / `REVIEW_REQUIRED`, or empty. */
  reviewDecision: string;
  /** User logins and team slugs with an outstanding review request. */
  requestedReviewers: string[];
  /** Latest review per reviewer, in API order. */
  reviews: (PrActorEvent & { state: string })[];
  /** Issue-level comments (last 20) plus the last comment of each review thread. */
  comments: PrActorEvent[];
  /** `committedDate` of the newest commit; empty when the PR has no commits. */
  lastCommitAt: string;
  /** `SUCCESS` / `FAILURE` / `PENDING` / …, or empty when no checks ran. */
  checksState: string;
};

/** GitHub marks App actors with `__typename: "Bot"`; older payloads only carry the suffix. */
export function isBotLogin(login: string, typename: string): boolean {
  return typename === "Bot" || login.endsWith("[bot]");
}

function actorEvent(
  author: { login: string; __typename: string } | null | undefined,
  at: string | null,
): PrActorEvent | null {
  if (author === null || author === undefined || at === null) {
    return null;
  }
  return { login: author.login, isBot: isBotLogin(author.login, author.__typename), at };
}

function mapPullRequest(node: typeof pullRequestSchema.infer): OpenPrRow {
  const author = node.author ?? null;
  const reviews: (PrActorEvent & { state: string })[] = [];
  for (const review of node.latestReviews?.nodes ?? []) {
    if (review === null) {
      continue;
    }
    const event = actorEvent(review.author, review.submittedAt);
    if (event !== null) {
      reviews.push({ ...event, state: review.state });
    }
  }

  const comments: PrActorEvent[] = [];
  for (const comment of node.comments?.nodes ?? []) {
    if (comment === null) {
      continue;
    }
    const event = actorEvent(comment.author, comment.createdAt);
    if (event !== null) {
      comments.push(event);
    }
  }
  for (const thread of node.reviewThreads?.nodes ?? []) {
    if (thread === null) {
      continue;
    }
    for (const comment of thread.comments.nodes) {
      if (comment === null) {
        continue;
      }
      const event = actorEvent(comment.author, comment.createdAt);
      if (event !== null) {
        comments.push(event);
      }
    }
  }

  const requestedReviewers: string[] = [];
  for (const request of node.reviewRequests?.nodes ?? []) {
    if (request === null || request.requestedReviewer === null) {
      continue;
    }
    const reviewer = request.requestedReviewer;
    if ("login" in reviewer) {
      requestedReviewers.push(reviewer.login);
    } else if ("slug" in reviewer) {
      requestedReviewers.push(reviewer.slug);
    }
  }

  const labels: string[] = [];
  for (const label of node.labels?.nodes ?? []) {
    if (label !== null) {
      labels.push(label.name);
    }
  }

  const headCommit = node.commits?.nodes?.[0] ?? null;

  return {
    number: node.number,
    title: node.title,
    url: node.url,
    isDraft: node.isDraft,
    createdAt: node.createdAt,
    updatedAt: node.updatedAt,
    authorLogin: author?.login ?? "",
    authorIsBot: author === null ? false : isBotLogin(author.login, author.__typename),
    repoLabel: node.repository.nameWithOwner,
    labels,
    reviewDecision: node.reviewDecision ?? "",
    requestedReviewers,
    reviews,
    comments,
    lastCommitAt: headCommit?.commit.committedDate ?? "",
    checksState: headCommit?.commit.statusCheckRollup?.state ?? "",
  };
}

function graphqlErrorMessage(errors: unknown): string {
  if (!Array.isArray(errors) || errors.length === 0) {
    return "GraphQL error";
  }
  const first: unknown = errors[0];
  if (
    first !== null &&
    typeof first === "object" &&
    "message" in first &&
    typeof (first as { message: unknown }).message === "string"
  ) {
    return (first as { message: string }).message;
  }
  return "GraphQL error";
}

type OpenPrsPage = {
  issueCount: number;
  hasNextPage: boolean;
  endCursor: string | null;
  rows: OpenPrRow[];
  /** Nodes that were neither a pull request nor a recognisable shape. */
  skipped: number;
};

/**
 * Validates one page of `data.search` from the open-pull-requests GraphQL query.
 */
export function parseOpenPrsSearchPage(
  value: unknown,
): { ok: true; page: OpenPrsPage } | { ok: false; message: string } {
  if (value === null || typeof value !== "object") {
    return { ok: false, message: "gh: graphql response was not an object" };
  }
  const root = value as Record<string, unknown>;
  const data = root.data;
  if (data === null || typeof data !== "object" || !("search" in data)) {
    const hint =
      Array.isArray(root.errors) && root.errors.length > 0
        ? graphqlErrorMessage(root.errors)
        : "graphql response missing data.search";
    return { ok: false, message: `gh: ${hint}` };
  }
  const search = (data as { search: unknown }).search;
  if (search === null || search === undefined) {
    const hint =
      Array.isArray(root.errors) && root.errors.length > 0
        ? graphqlErrorMessage(root.errors)
        : "data.search was null";
    return { ok: false, message: `gh: ${hint}` };
  }

  const connection = searchConnectionSchema(search);
  if (connection instanceof type.errors) {
    const detail = connection.summary.trim();
    return {
      ok: false,
      message:
        detail.length > 0
          ? `gh: search shape (${detail})`
          : "gh: search shape did not match GraphQL selection",
    };
  }

  const rows: OpenPrRow[] = [];
  let skipped = 0;
  for (const node of connection.nodes) {
    const pr = pullRequestSchema(node);
    if (pr instanceof type.errors) {
      skipped += 1;
      continue;
    }
    rows.push(mapPullRequest(pr));
  }

  return {
    ok: true,
    page: {
      issueCount: connection.issueCount,
      hasNextPage: connection.pageInfo.hasNextPage,
      endCursor: connection.pageInfo.endCursor,
      rows,
      skipped,
    },
  };
}

export const OPEN_PRS_SEARCH_GRAPHQL = `
query OpenPullRequests($searchQuery: String!, $first: Int!, $after: String) {
  search(query: $searchQuery, type: ISSUE, first: $first, after: $after) {
    issueCount
    pageInfo { hasNextPage endCursor }
    nodes {
      ... on PullRequest {
        number
        title
        url
        isDraft
        createdAt
        updatedAt
        author { login __typename }
        repository { nameWithOwner }
        labels(first: 10) { nodes { name } }
        reviewDecision
        reviewRequests(first: 10) {
          nodes { requestedReviewer { ... on User { login } ... on Team { slug } } }
        }
        latestReviews(first: 20) {
          nodes { state submittedAt author { login __typename } }
        }
        comments(last: 20) {
          totalCount
          nodes { createdAt author { login __typename } }
        }
        reviewThreads(first: 20) {
          nodes { comments(last: 1) { nodes { createdAt author { login __typename } } } }
        }
        commits(last: 1) {
          nodes { commit { committedDate statusCheckRollup { state } } }
        }
      }
    }
  }
}
`
  .replace(/\s+/g, " ")
  .trim();

/** The dashboard is scoped to one repository; see `dashboard/pr-triage-repo-kv.ts`. */
export function openPrsSearchQueryString(nameWithOwner: string): string {
  return `is:open is:pr repo:${nameWithOwner}`;
}
