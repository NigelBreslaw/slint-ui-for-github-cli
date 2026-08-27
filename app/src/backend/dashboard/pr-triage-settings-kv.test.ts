import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_TRIAGE_REPOSITORY,
  formatCoreTeamLoginsField,
  isValidRepository,
  parseCoreTeamLoginsField,
  parsePrTriageSettingsJson,
  PR_TRIAGE_SETTINGS_SCHEMA_VERSION,
} from "./pr-triage-settings-kv.ts";

describe("isValidRepository", () => {
  it("accepts owner/name", () => {
    assert.equal(isValidRepository("slint-ui/slint"), true);
    assert.equal(isValidRepository("  slint-ui/slint  "), true);
  });

  it("rejects anything else", () => {
    for (const bad of ["slint", "a/b/c", "a /b", "/b", "a/", ""]) {
      assert.equal(isValidRepository(bad), false, bad);
    }
  });
});

describe("parseCoreTeamLoginsField", () => {
  it("splits on commas and whitespace", () => {
    assert.deepEqual(parseCoreTeamLoginsField("alice, bob\n carol"), ["alice", "bob", "carol"]);
  });

  it("drops blanks and case-insensitive duplicates", () => {
    assert.deepEqual(parseCoreTeamLoginsField("alice,,  Alice , bob"), ["alice", "bob"]);
  });

  it("returns nothing for an empty field", () => {
    assert.deepEqual(parseCoreTeamLoginsField("   "), []);
  });
});

describe("parsePrTriageSettingsJson", () => {
  it("returns null for invalid JSON or schema", () => {
    assert.equal(parsePrTriageSettingsJson("{"), null);
    assert.equal(parsePrTriageSettingsJson(JSON.stringify({ schemaVersion: 9 })), null);
  });

  it("falls back to the default repository when the stored one is malformed", () => {
    const parsed = parsePrTriageSettingsJson(
      JSON.stringify({ schemaVersion: PR_TRIAGE_SETTINGS_SCHEMA_VERSION, repository: "nope" }),
    );
    assert.equal(parsed?.repository, DEFAULT_TRIAGE_REPOSITORY);
  });

  it("keeps valid logins and drops non-strings", () => {
    const parsed = parsePrTriageSettingsJson(
      JSON.stringify({
        schemaVersion: PR_TRIAGE_SETTINGS_SCHEMA_VERSION,
        repository: "slint-ui/slint",
        coreTeamLogins: ["alice", 7, "  ", " bob "],
      }),
    );
    assert.deepEqual(parsed?.coreTeamLogins, ["alice", "bob"]);
  });
});

describe("formatCoreTeamLoginsField", () => {
  it("round-trips through the parser", () => {
    const logins = parseCoreTeamLoginsField("alice, bob, carol");
    assert.equal(formatCoreTeamLoginsField(logins), "alice, bob, carol");
    assert.deepEqual(parseCoreTeamLoginsField(formatCoreTeamLoginsField(logins)), logins);
  });

  it("is empty for no logins", () => {
    assert.equal(formatCoreTeamLoginsField([]), "");
  });
});
