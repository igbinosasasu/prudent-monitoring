import { describe, expect, it } from "vitest";
import {
  reportPermissions,
  type UnfinishedVersion,
  type WorkflowActor,
} from "./report-workflow.js";

const analyst: WorkflowActor = { userId: "analyst", role: "prudent_analyst" };
const verifier: WorkflowActor = {
  userId: "verifier",
  role: "prudent_verifier",
};
const secondVerifier: WorkflowActor = {
  userId: "verifier-2",
  role: "prudent_verifier",
};
const byAnalyst = (status: UnfinishedVersion["status"]): UnfinishedVersion => ({
  version: 1,
  status,
  authorId: "analyst",
  authorName: "Tunde Bello",
});
const byVerifier = (
  status: UnfinishedVersion["status"],
): UnfinishedVersion => ({
  ...byAnalyst(status),
  authorId: "verifier",
  authorName: "Ngozi Eze",
});

describe("reportPermissions", () => {
  it("lets only the author change or submit a draft", () => {
    expect(
      reportPermissions(analyst, byAnalyst("draft"), false).submit,
    ).toEqual({ allowed: true });
    expect(reportPermissions(verifier, byAnalyst("draft"), false).edit).toEqual(
      {
        allowed: false,
        kind: "forbidden",
        reason:
          "Only Tunde Bello, who wrote this version, can change or submit it.",
      },
    );
  });

  it("refuses changes once submitted, and when there is no draft", () => {
    expect(
      reportPermissions(analyst, byAnalyst("in_review"), false).edit,
    ).toMatchObject({
      kind: "conflict",
      reason:
        "This version is in review, so it can no longer change. A verifier can send it back.",
    });
    expect(
      reportPermissions(analyst, byAnalyst("verified"), false).submit,
    ).toMatchObject({
      reason:
        "This version is verified, so it can no longer change. A verifier can send it back.",
    });
    expect(reportPermissions(analyst, null, true).edit).toMatchObject({
      kind: "conflict",
      reason:
        "There is no draft. Start an amendment to change a published report.",
    });
  });

  it("refuses an analyst who tries to verify", () => {
    expect(
      reportPermissions(analyst, byVerifier("in_review"), false).verify,
    ).toEqual({
      allowed: false,
      kind: "forbidden",
      reason: "Only a Prudent verifier can verify a report.",
    });
  });

  it("refuses a verifier who wrote the version, and allows another", () => {
    const own = reportPermissions(verifier, byVerifier("verified"), false);
    expect(own.publish).toMatchObject({
      kind: "forbidden",
      reason: "You wrote this version, so another verifier must publish it.",
    });
    expect(own.sendBack).toMatchObject({
      reason: "You wrote this version, so another verifier must send it back.",
    });
    expect(
      reportPermissions(verifier, byVerifier("in_review"), false).verify,
    ).toMatchObject({
      reason: "You wrote this version, so another verifier must verify it.",
    });
    const other = reportPermissions(
      secondVerifier,
      byVerifier("verified"),
      false,
    );
    expect(other.publish).toEqual({ allowed: true });
    expect(other.sendBack).toEqual({ allowed: true });
    expect(other.preview).toEqual({ allowed: true });
  });

  it("follows the stages", () => {
    const draft = reportPermissions(verifier, byAnalyst("draft"), false);
    expect(draft.verify).toMatchObject({
      reason: "Only a version in review can be verified.",
    });
    expect(draft.sendBack).toMatchObject({
      reason: "Only a version in review or verified can be sent back.",
    });
    expect(draft.publish).toMatchObject({
      reason: "Only a verified version can be published.",
    });
    expect(draft.preview).toMatchObject({
      reason: "The effect of publishing is shown once a version is verified.",
    });
    expect(
      reportPermissions(verifier, byAnalyst("in_review"), false).verify,
    ).toEqual({ allowed: true });
    expect(
      reportPermissions(analyst, byAnalyst("verified"), false).preview,
    ).toMatchObject({
      kind: "forbidden",
      reason: "Only a Prudent verifier can preview publishing.",
    });
  });

  it("allows an amendment only of a published report with nothing in progress", () => {
    expect(reportPermissions(analyst, null, true).amend).toEqual({
      allowed: true,
    });
    expect(reportPermissions(analyst, null, false).amend).toMatchObject({
      reason: "Only a published report can be amended.",
    });
    expect(
      reportPermissions(analyst, { ...byAnalyst("draft"), version: 2 }, true)
        .amend,
    ).toMatchObject({
      reason: "Version 2 is already in progress.",
    });
  });
});
