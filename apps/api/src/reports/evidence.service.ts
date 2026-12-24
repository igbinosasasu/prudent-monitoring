import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { EVIDENCE_MAX_BYTES, evidenceContentType } from "@prudent/domain";
import type { EvidenceStorage } from "@prudent/storage";
import { createHash, randomUUID } from "node:crypto";
import type { AccessScope } from "../access/access-scope";
import type { PrudentScope } from "../access/access.decorators";
import { AuditService } from "../audit/audit.service";
import { DatabaseConnection } from "../database.connection";
import { InvalidFieldsException } from "../http/invalid-fields";
import { EVIDENCE_STORAGE } from "../tokens";
import type { ReportDetail } from "./report.types";
import { ReportsRepository } from "./reports.repository";
import { ReportsService } from "./reports.service";

const EVIDENCE_NOT_FOUND = "Evidence not found.";
const MAX_FILES_PER_VERSION = 20;

export interface EvidenceFile {
  fileName: string;
  contentType: string;
  bytes: Uint8Array;
}

@Injectable()
export class EvidenceService {
  constructor(
    private readonly connection: DatabaseConnection,
    private readonly reports: ReportsRepository,
    private readonly workflow: ReportsService,
    private readonly audit: AuditService,
    @Inject(EVIDENCE_STORAGE) private readonly storage: EvidenceStorage,
  ) {}

  async add(
    scope: PrudentScope,
    reportId: string,
    file: File,
  ): Promise<ReportDetail> {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.length === 0 || bytes.length > EVIDENCE_MAX_BYTES) {
      throw new InvalidFieldsException([
        { path: "file", message: "Choose a file of 4 MB or less." },
      ]);
    }
    const contentType = evidenceContentType(bytes);
    if (!contentType) {
      throw new InvalidFieldsException([
        { path: "file", message: "Upload a PDF, JPEG, PNG or WebP file." },
      ]);
    }
    const storageKey = `evidence/${randomUUID()}`;
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    const fileName = file.name.trim().slice(0, 200) || "evidence";

    // The file is stored before the row, so a row never names a missing file;
    // if saving the row fails, the file is removed again.
    await this.storage.put(storageKey, bytes, contentType);
    try {
      await this.workflow.inWorkflow(
        scope,
        reportId,
        "edit",
        async (tx, report, draft) => {
          if (
            (await this.reports.evidenceCount(tx, draft.id)) >=
            MAX_FILES_PER_VERSION
          ) {
            throw new BadRequestException(
              `A version can hold at most ${MAX_FILES_PER_VERSION} files.`,
            );
          }
          const id = await this.reports.addEvidence(tx, {
            reportVersionId: draft.id,
            fileName,
            contentType,
            sizeBytes: bytes.length,
            storageKey,
            sha256,
            uploadedBy: scope.userId,
          });
          await this.audit.record(tx, {
            actorId: scope.userId,
            action: "evidence.added",
            entityType: "evidence",
            entityId: id,
            transactionId: report.transaction.id,
            details: { reportId, version: draft.version, fileName, sha256 },
          });
        },
      );
    } catch (error) {
      await this.storage.remove(storageKey);
      throw error;
    }
    return this.workflow.read(scope, reportId);
  }

  async remove(
    scope: PrudentScope,
    reportId: string,
    evidenceId: string,
  ): Promise<ReportDetail> {
    await this.workflow.inWorkflow(
      scope,
      reportId,
      "edit",
      async (tx, report, draft) => {
        const file = await this.reports.findEvidence(tx, scope, evidenceId);
        if (!file || file.versionId !== draft.id) {
          throw new NotFoundException(EVIDENCE_NOT_FOUND);
        }
        await this.reports.removeEvidence(tx, evidenceId);
        await this.audit.record(tx, {
          actorId: scope.userId,
          action: "evidence.removed",
          entityType: "evidence",
          entityId: evidenceId,
          transactionId: report.transaction.id,
          details: {
            reportId,
            version: draft.version,
            fileName: file.fileName,
            sha256: file.sha256,
          },
        });
        // An amendment shares its files with the version it amends; the bytes
        // go only when no version uses them. Removed last, so any failure before
        // this rolls the row back and nothing is lost.
        if (
          !(await this.reports.storageKeyInUse(tx, file.storageKey, evidenceId))
        ) {
          await this.storage.remove(file.storageKey);
        }
      },
    );
    return this.workflow.read(scope, reportId);
  }

  /** Same rules as the report: investors and investees see published files only. */
  async download(
    scope: AccessScope,
    evidenceId: string,
  ): Promise<EvidenceFile> {
    const file = await this.reports.findEvidence(
      this.connection.db,
      scope,
      evidenceId,
    );
    if (!file) throw new NotFoundException(EVIDENCE_NOT_FOUND);
    return {
      fileName: file.fileName,
      contentType: file.contentType,
      bytes: await this.storage.get(file.storageKey),
    };
  }
}
