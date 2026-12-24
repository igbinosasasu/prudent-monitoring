export interface CurrentUser {
  name: string;
  email: string;
  role: "prudent_analyst" | "prudent_verifier" | "investor" | "investee";
  /** Null for Prudent staff, who belong to no client organisation. */
  organisationName: string | null;
}
