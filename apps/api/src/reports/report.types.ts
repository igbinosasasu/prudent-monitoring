import type { tags } from "typia";
import type { RiskPicture } from "../risks/risk.types";

export type ReportStatus =
  "draft" | "in_review" | "verified" | "published" | "superseded";

export type Uuid = string & tags.Format<"uuid">;

type Kilograms = number & tags.Type<"int64"> & tags.Minimum<0>;

export interface CompletionInput {
  milestoneId: string & tags.Format<"uuid">;
  /** YYYY-MM-DD, not after the visit. */
  completedOn: string & tags.Format<"date">;
}

export interface ReportContentInput {
  findings: string & tags.MinLength<1> & tags.MaxLength<10000>;
  /** Total procured to date. */
  procuredVolumeKg: Kilograms;
  /** Total sold to date. */
  soldVolumeKg: Kilograms;
  /** Milestones this visit found completed. */
  milestones: CompletionInput[] & tags.MaxItems<50>;
}

export interface CreateReportInput extends ReportContentInput {
  title: string & tags.MinLength<1> & tags.MaxLength<200>;
  /** YYYY-MM-DD, not in the future. */
  visitedOn: string & tags.Format<"date">;
}

/** Title and visit date can change only while version 1 is a draft. */
export type UpdateDraftInput = Partial<CreateReportInput>;

export interface SendBackInput {
  /** What the author must change. */
  note: string & tags.MinLength<1> & tags.MaxLength<2000>;
}

export interface AmendmentInput {
  reason: string & tags.MinLength<1> & tags.MaxLength<2000>;
}

export interface EvidenceUpload {
  file: File;
}

export interface EvidenceView {
  id: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  /** Hex SHA-256 of the stored bytes, worked out by the server. */
  sha256: string;
  uploadedAt: string;
}

export interface CompletionView {
  milestoneId: string;
  title: string;
  dueOn: string;
  completedOn: string;
}

export interface Person {
  id: string;
  name: string;
}

export interface ReportVersionView {
  id: string;
  version: number;
  status: ReportStatus;
  findings: string;
  procuredVolumeKg: number;
  soldVolumeKg: number;
  amendmentReason: string | null;
  /** Why a verifier sent this version back. */
  returnNote: string | null;
  author: Person;
  verifier: Person | null;
  createdAt: string;
  updatedAt: string;
  verifiedAt: string | null;
  publishedAt: string | null;
  milestones: CompletionView[];
  evidence: EvidenceView[];
}

export interface ActionState {
  allowed: boolean;
  /** Why not, and who can, when it is not allowed. */
  reason: string | null;
}

export interface ReportActions {
  edit: ActionState;
  submit: ActionState;
  verify: ActionState;
  sendBack: ActionState;
  publish: ActionState;
  preview: ActionState;
  amend: ActionState;
}

export type ReportEventKind =
  | "created"
  | "amendment_started"
  | "submitted"
  | "resubmitted"
  | "sent_back"
  | "verified"
  | "published";

export interface ReportEvent {
  kind: ReportEventKind;
  version: number;
  at: string;
  /** Null when no one person did it, such as a publication shown outside Prudent. */
  by: Person | null;
  /** Which check of the version, for Prudent only. */
  round: number | null;
  /** The sent-back note (Prudent only) or the reason for an amendment. */
  note: string | null;
}

export interface ReportDetail {
  id: string;
  title: string;
  visitedOn: string;
  transaction: {
    id: string;
    reference: string;
    title: string;
    plannedVolumeKg: number;
    shortfallThresholdBps: number;
    milestones: { id: string; title: string; dueOn: string }[];
  };
  /** Whether this report's figures are the transaction's current ones. */
  current: boolean;
  /** Newest first. Investors and investees see published versions only. */
  versions: ReportVersionView[];
  /** For Prudent only: what the person asking can do now. */
  actions: ReportActions | null;
  /**
   * Oldest first. Investors and investees see only published facts: who
   * wrote and verified each published version, when it was published and
   * why it was amended.
   */
  history: ReportEvent[];
  /** For Prudent only: how many times the unfinished version has been submitted. */
  round: number | null;
}

export interface ReportSummary {
  id: string;
  title: string;
  visitedOn: string;
  current: boolean;
  /** The newest version the person asking may see. */
  latest: {
    version: number;
    status: ReportStatus;
    procuredVolumeKg: number;
    soldVolumeKg: number;
    author: string;
  };
}

export interface AwaitingVerification {
  reportId: string;
  title: string;
  visitedOn: string;
  version: number;
  status: "in_review" | "verified";
  author: string;
  /** When it last moved: submitted or verified. */
  movedAt: string;
  transaction: { id: string; reference: string; title: string };
}

export interface PublishPreview {
  before: RiskPicture;
  after: RiskPicture;
}
