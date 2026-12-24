import type { tags } from "typia";

export interface RepaymentInput {
  amountKobo: number & tags.Type<"int64"> & tags.Minimum<1>;
  /** YYYY-MM-DD, not in the future. */
  receivedOn: string & tags.Format<"date">;
  /** The bank or transfer reference, so the money can be traced. */
  reference: string & tags.MinLength<1> & tags.MaxLength<200>;
}

export interface ReversalInput {
  reason: string & tags.MinLength<1> & tags.MaxLength<2000>;
}
