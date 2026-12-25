import { TypedBody, TypedParam, TypedQuery, TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
import type { tags } from "typia";
import {
  ALL_ROLES,
  PRUDENT_ROLES,
  type AccessScope,
} from "../access/access-scope";
import { Roles, Scope } from "../access/access.decorators";
import type {
  CreateTransactionInput,
  PastDeal,
  PastDealQuery,
  TransactionDetail,
  TransactionSummary,
  UpdateTransactionInput,
} from "./transaction.types";
import { TransactionsService } from "./transactions.service";
import type { AlertView } from "../risks/risk.types";

@Controller("transactions")
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Roles(...ALL_ROLES)
  @TypedRoute.Get()
  list(@Scope() scope: AccessScope): Promise<TransactionSummary[]> {
    return this.transactions.list(scope);
  }

  // Declared before :id, so "past-deals" is never read as an id.
  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Get("past-deals")
  pastDeals(@TypedQuery() query: PastDealQuery): Promise<PastDeal[]> {
    return this.transactions.pastDeals(query.investeeId);
  }

  @Roles(...ALL_ROLES)
  @TypedRoute.Get(":id")
  read(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: string & tags.Format<"uuid">,
  ): Promise<TransactionDetail> {
    return this.transactions.read(scope, id);
  }

  @Roles(...ALL_ROLES)
  @TypedRoute.Get(":id/alerts")
  alerts(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: string & tags.Format<"uuid">,
  ): Promise<AlertView[]> {
    return this.transactions.alerts(scope, id);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Post()
  create(
    @Scope() scope: AccessScope,
    @TypedBody() input: CreateTransactionInput,
  ): Promise<TransactionDetail> {
    return this.transactions.create(scope, input);
  }

  @Roles(...PRUDENT_ROLES)
  @TypedRoute.Patch(":id")
  update(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: string & tags.Format<"uuid">,
    @TypedBody() changes: UpdateTransactionInput,
  ): Promise<TransactionDetail> {
    return this.transactions.update(scope, id, changes);
  }
}
