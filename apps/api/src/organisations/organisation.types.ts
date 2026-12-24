import type { tags } from "typia";

export type OrganisationKind = "investor" | "investee";

export interface Organisation {
  id: string;
  kind: OrganisationKind;
  name: string;
  sector: string;
  location: string;
  contactName: string;
  contactEmail: string;
}

type Text<Longest extends number> = string &
  tags.MinLength<1> &
  tags.MaxLength<Longest>;

export interface OrganisationDetails {
  name: Text<120>;
  sector: Text<80>;
  location: Text<120>;
  contactName: Text<120>;
  contactEmail: string & tags.Format<"email"> & tags.MaxLength<254>;
}

export interface CreateOrganisationInput extends OrganisationDetails {
  /** Fixed once created: transactions point at an organisation by its kind. */
  kind: OrganisationKind;
}

export type UpdateOrganisationInput = Partial<OrganisationDetails>;

export interface OrganisationQuery {
  kind?: OrganisationKind;
}
