import { TypedParam, TypedRoute } from "@nestia/core";
import { Controller } from "@nestjs/common";
import type { tags } from "typia";
import { ALL_ROLES, type AccessScope } from "../access/access-scope";
import { Roles, Scope } from "../access/access.decorators";
import type {
  TransactionDetail,
  TransactionSummary,
} from "./transaction.types";
import { TransactionsService } from "./transactions.service";

@Controller("transactions")
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Roles(...ALL_ROLES)
  @TypedRoute.Get()
  list(@Scope() scope: AccessScope): Promise<TransactionSummary[]> {
    return this.transactions.list(scope);
  }

  @Roles(...ALL_ROLES)
  @TypedRoute.Get(":id")
  read(
    @Scope() scope: AccessScope,
    @TypedParam("id") id: string & tags.Format<"uuid">,
  ): Promise<TransactionDetail> {
    return this.transactions.read(scope, id);
  }
}
