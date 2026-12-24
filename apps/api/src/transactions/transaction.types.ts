export interface TransactionSummary {
  id: string;
  reference: string;
  title: string;
  investee: { id: string; name: string };
  commodity: { slug: string; name: string };
  status: "active" | "completed" | "cancelled";
  /**
   * Principal still owed, in kobo. For an investor, its own investment only;
   * for Prudent and the investee, the total across every investor.
   */
  outstandingPrincipalKobo: number;
}

export interface TransactionDetail extends TransactionSummary {
  activity: string;
  location: string;
  /** YYYY-MM-DD */
  startsOn: string;
  /** YYYY-MM-DD */
  endsOn: string;
}
