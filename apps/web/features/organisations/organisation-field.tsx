"use client";

import { SearchField } from "@prudent/ui/components/search-field";
import { useState } from "react";
import {
  useOrganisationSearch,
  type OrganisationKind,
} from "./organisations-queries";

/** What a form keeps of a chosen organisation; an edit knows only the name. */
export type ChosenOrganisation = {
  id: string;
  name: string;
  sector?: string;
  location?: string;
};

/** Finds an investee or investor by typing part of its name. */
export function OrganisationField({
  kind,
  label,
  help,
  error,
  value,
  onChange,
  unavailable,
  disabled,
}: {
  kind: OrganisationKind;
  label: string;
  help?: string;
  error?: string;
  value: ChosenOrganisation | null;
  onChange: (value: ChosenOrganisation | null) => void;
  unavailable?: (organisation: ChosenOrganisation) => string | null;
  disabled?: boolean;
}) {
  const [text, setText] = useState(value?.name ?? "");
  const search = useOrganisationSearch(kind, text === value?.name ? "" : text);

  return (
    <SearchField<ChosenOrganisation>
      label={label}
      help={help}
      error={error}
      placeholder={`Type part of the ${kind}'s name`}
      value={value}
      onValueChange={onChange}
      text={text}
      onTextChange={setText}
      results={search.data?.matches ?? []}
      total={search.data?.total ?? 0}
      searching={search.searching}
      itemLabel={(organisation) => organisation.name}
      itemDetail={(organisation) =>
        [organisation.sector, organisation.location].filter(Boolean).join(" · ")
      }
      unavailable={unavailable}
      disabled={disabled}
    />
  );
}
