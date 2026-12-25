import { TypedBody, TypedFormData, TypedParam, TypedRoute } from "@nestia/core";
import { Controller, Get, Res } from "@nestjs/common";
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

  @Roles(...ALL_ROLES)
  @TypedRoute.Get("transactions/:id/reports")
  forTransaction(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportSummary[]> {
    return this.reports.forTransaction(scope, id);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("transactions/:id/reports")
  create(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: CreateReportInput,
  ): Promise<ReportDetail> {
    return this.reports.create(scope, id, input);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get("reports/awaiting-verification")
  awaitingVerification(): Promise<AwaitingVerification[]> {
    return this.reports.awaitingVerification();
  }

  @Roles(...ALL_ROLES)
  @TypedRoute.Get("reports/:id")
  read(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.read(scope, id);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Patch("reports/:id/draft")
  updateDraft(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() changes: UpdateDraftInput,
  ): Promise<ReportDetail> {
    return this.reports.updateDraft(scope, id, changes);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/submit")
  submit(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.submit(scope, id);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/verify")
  verify(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.verify(scope, id);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/send-back")
  sendBack(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: SendBackInput,
  ): Promise<ReportDetail> {
    return this.reports.sendBack(scope, id, input);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get("reports/:id/preview")
  preview(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<PublishPreview> {
    return this.reports.preview(scope, id);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/publish")
  publish(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
  ): Promise<ReportDetail> {
    return this.reports.publish(scope, id);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/amendments")
  amend(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedBody() input: AmendmentInput,
  ): Promise<ReportDetail> {
    return this.reports.amend(scope, id, input);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post("reports/:id/evidence")
  addEvidence(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedFormData.Body(upload) body: EvidenceUpload,
  ): Promise<ReportDetail> {
    return this.evidence.add(scope, id, body.file);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Delete("reports/:id/evidence/:evidenceId")
  removeEvidence(
    @PrudentOnly() scope: PrudentScope,
    @TypedParam("id") id: Uuid,
    @TypedParam("evidenceId") evidenceId: Uuid,
  ): Promise<ReportDetail> {
    return this.evidence.remove(scope, id, evidenceId);
  }

  /** Served by the API, never from a public bucket link, so access is checked. */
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
   * The same file and the same check, shown in the browser rather than saved.
   * Only the four types read from the file's own bytes are ever stored, and
   * nosniff stops a browser treating them as anything else.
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
