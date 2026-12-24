import { Injectable } from "@nestjs/common";
import { auditEvents, type DatabaseExecutor } from "@prudent/db";

export interface AuditEvent {
  /** Null when the system acts on its own. */
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  transactionId?: string;
  /** Never passwords, tokens or anything typed into a sign-in form. */
  details?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  // Takes the caller's transaction, so the event is written if and only if
  // the change it describes is.
  async record(executor: DatabaseExecutor, event: AuditEvent): Promise<void> {
    await executor.insert(auditEvents).values({
      actorId: event.actorId,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      transactionId: event.transactionId ?? null,
      details: event.details ?? {},
    });
  }
}
