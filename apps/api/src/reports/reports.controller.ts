import { TypedBody, TypedFormData, TypedParam, TypedRoute } from "@nestia/core";
import { Controller, Get, Res, UseGuards } from "@nestjs/common";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { EVIDENCE_MAX_BYTES } from "@prudent/domain";
import type { Response } from "express";
import multer from "multer";
import {
  ALL_ROLES,
  PRUDENT_ROLES,
  type AccessScope,
} from "../access/access-scope";
import {
  PrudentOnly,
  Roles,
  Scope,
  type PrudentScope,
} from "../access/access.decorators";
import { ONE_MINUTE_MS } from "../access/per-person-limit";
import { EvidenceService, type EvidenceFile } from "./evidence.service";
import type {
  AmendmentInput,
  AwaitingVerification,
  CreateReportInput,
  EvidenceUpload,
  PublishPreview,
  ReportDetail,
  ReportSummary,
  SendBackInput,
  UpdateDraftInput,
  Uuid,
} from "./report.types";
import { ReportsService } from "./reports.service";

// Kept in memory: the first bytes are checked before anything is stored. One
// byte over the limit is accepted here so the service can refuse it in words.
const upload = () =>
  multer({ limits: { fileSize: EVIDENCE_MAX_BYTES + 1, files: 1, fields: 0 } });

@Controller()
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly evidence: EvidenceService,
  ) {}

  /**
   * Lists the reports on a transaction that the caller may see, for anyone signed in.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("transactions/:id/reports")
  forTransaction(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportSummary[]> {
    return this.reports.forTransaction(scope, id);
  }

  /**
   * Starts a draft report on a transaction, for Prudent analysts and verifiers.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("transactions/:id/reports")
  create(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: CreateReportInput,
  ): Promise<ReportDetail> {
    return this.reports.create(scope, id, input);
  }

  /**
   * Lists reports in review or verified and not yet published, for Prudent analysts and verifiers.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get("reports/awaiting-verification")
  awaitingVerification(): Promise<AwaitingVerification[]> {
    return this.reports.awaitingVerification();
  }

  /**
   * Returns one report the caller may see, for anyone signed in.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @TypedRoute.Get("reports/:id")
  read(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.read(scope, id);
  }

  /**
   * Saves changes to a draft report, for the Prudent analyst or verifier who wrote it.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Patch("reports/:id/draft")
  updateDraft(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() changes: UpdateDraftInput,
  ): Promise<ReportDetail> {
    return this.reports.updateDraft(scope, id, changes);
  }

  /**
   * Submits a draft report for verification, for the Prudent analyst or verifier who wrote it.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/submit")
  submit(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.submit(scope, id);
  }

  /**
   * Verifies a report in review, for a verifier who did not write the version.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/verify")
  verify(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.verify(scope, id);
  }

  /**
   * Sends a report in review or verified back with a reason, for a verifier who did not write the version.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/send-back")
  sendBack(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: SendBackInput,
  ): Promise<ReportDetail> {
    return this.reports.sendBack(scope, id, input);
  }

  /**
   * Shows what publishing a verified version would change, for verifiers.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get("reports/:id/preview")
  preview(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<PublishPreview> {
    return this.reports.preview(scope, id);
  }

  /**
   * Publishes a verified version to investors, for a verifier who did not write it.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/publish")
  publish(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.publish(scope, id);
  }

  /**
   * Starts an amendment to a published report with no version in progress, for Prudent analysts and verifiers.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/amendments")
  amend(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: AmendmentInput,
  ): Promise<ReportDetail> {
    return this.reports.amend(scope, id, input);
  }

  /**
   * Adds one evidence file of up to 4 MB to a draft report, for the person who wrote the draft.
   *
   * Limited to 30 a minute per person.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: ONE_MINUTE_MS } })
  @TypedRoute.Post("reports/:id/evidence")
  addEvidence(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedFormData.Body(upload) body: EvidenceUpload,
  ): Promise<ReportDetail> {
    return this.evidence.add(scope, id, body.file);
  }

  /**
   * Removes an evidence file from a draft report, for the person who wrote the draft.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Delete("reports/:id/evidence/:evidenceId")
  removeEvidence(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedParam("evidenceId") evidenceId: Uuid,
  ): Promise<ReportDetail> {
    return this.evidence.remove(scope, id, evidenceId);
  }

  /**
   * Downloads an evidence file, for anyone signed in who may see its report.
   *
   * Served by the API, never from a public bucket link, so access is checked.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @Get("evidence/:id/file")
  async download(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: Uuid,
    @Res() response: Response,
  ): Promise<void> {
    send(response, await this.evidence.download(scope, id), "attachment");
  }

  /**
   * Shows an evidence file in the browser, for anyone signed in who may see its report.
   *
   * The same file and the same check, shown in the browser rather than saved.
   * Only the four types read from the file's own bytes are ever stored, and
   * nosniff stops a browser treating them as anything else.
   *
   * @tag Reports
   * @security cookie
   */
  @Roles(...ALL_ROLES)
  @Get("evidence/:id/view")
  async view(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: Uuid,
    @Res() response: Response,
  ): Promise<void> {
    send(response, await this.evidence.download(scope, id), "inline");
  }
}

function send(
  response: Response,
  file: EvidenceFile,
  disposition: "attachment" | "inline",
): void {
  const asciiName = file.fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
  response
    .status(200)
    .set({
      "Content-Type": file.contentType,
      "Content-Length": String(file.bytes.length),
      "Content-Disposition": `${disposition}; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    })
    .end(Buffer.from(file.bytes));
}
