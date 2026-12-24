import type { ReportStatus } from "./reports.js";

export type ReportAction =
  "edit" | "submit" | "verify" | "sendBack" | "publish" | "preview" | "amend";

export type Permission =
  | { allowed: true }
  | {
      allowed: false;
      /** forbidden: someone else can. conflict: nobody can, at this stage. */
      kind: "forbidden" | "conflict";
      reason: string;
    };

export interface WorkflowActor {
  userId: string;
  role: "prudent_analyst" | "prudent_verifier";
}

export interface UnfinishedVersion {
  version: number;
  status: Extract<ReportStatus, "draft" | "in_review" | "verified">;
  authorId: string;
  authorName: string;
}

const ALLOWED: Permission = { allowed: true };
const conflict = (reason: string): Permission => ({
  allowed: false,
  kind: "conflict",
  reason,
});
const forbidden = (reason: string): Permission => ({
  allowed: false,
  kind: "forbidden",
  reason,
});

/**
 * Who may move a report, and why not. Four eyes: the author writes and
 * submits; a verifier who did not write the version verifies, sends back and
 * publishes it.
 */
export function reportPermissions(
  actor: WorkflowActor,
  unfinished: UnfinishedVersion | null,
  hasPublishedVersion: boolean,
): Record<ReportAction, Permission> {
  const isAuthor = unfinished?.authorId === actor.userId;
  const isVerifier = actor.role === "prudent_verifier";
  const status = unfinished?.status ?? null;

  const authorOnly = (): Permission => {
    if (status === null) {
      return conflict(
        "There is no draft. Start an amendment to change a published report.",
      );
    }
    if (status !== "draft") {
      return conflict(
        `This version is ${status === "in_review" ? "in review" : "verified"}, so it can no longer change. A verifier can send it back.`,
      );
    }
    return isAuthor
      ? ALLOWED
      : forbidden(
          `Only ${unfinished?.authorName}, who wrote this version, can change or submit it.`,
        );
  };

  const verifierOnly = (
    stages: readonly (typeof status)[],
    stageRule: string,
    verb: string,
    verbIt: string,
  ): Permission => {
    if (status === null || !stages.includes(status)) return conflict(stageRule);
    if (!isVerifier) {
      return forbidden(`Only a Prudent verifier can ${verb} a report.`);
    }
    return isAuthor
      ? forbidden(`You wrote this version, so another verifier must ${verbIt}.`)
      : ALLOWED;
  };

  return {
    edit: authorOnly(),
    submit: authorOnly(),
    verify: verifierOnly(
      ["in_review"],
      "Only a version in review can be verified.",
      "verify",
      "verify it",
    ),
    sendBack: verifierOnly(
      ["in_review", "verified"],
      "Only a version in review or verified can be sent back.",
      "send back",
      "send it back",
    ),
    publish: verifierOnly(
      ["verified"],
      "Only a verified version can be published.",
      "publish",
      "publish it",
    ),
    preview:
      status !== "verified"
        ? conflict(
            "The effect of publishing is shown once a version is verified.",
          )
        : isVerifier
          ? ALLOWED
          : forbidden("Only a Prudent verifier can preview publishing."),
    amend: unfinished
      ? conflict(`Version ${unfinished.version} is already in progress.`)
      : hasPublishedVersion
        ? ALLOWED
        : conflict("Only a published report can be amended."),
  };
}
