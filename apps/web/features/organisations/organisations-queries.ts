import { api, connection } from "@prudent/api-client";
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";

export type Organisation = Awaited<ReturnType<typeof api.organisations.read>>;
export type OrganisationKind = Organisation["kind"];
type OrganisationDetails = api.organisations.update.Body;

const ORGANISATIONS_KEY = "/api/organisations";

function organisationsQueryOptions(kind: OrganisationKind) {
  return queryOptions({
    queryKey: [ORGANISATIONS_KEY, kind],
    queryFn: () => api.organisations.list(connection, { kind }),
  });
}

export function useOrganisations(kind: OrganisationKind) {
  return useQuery(organisationsQueryOptions(kind));
}

/** Waits until typing pauses, so a search runs once per pause, not per key. */
const SEARCH_PAUSE_MS = 250;

function organisationSearchQueryOptions(kind: OrganisationKind, text: string) {
  return queryOptions({
    queryKey: [ORGANISATIONS_KEY, "search", kind, text],
    queryFn: () => api.organisations.search(connection, { kind, text }),
    placeholderData: keepPreviousData,
  });
}

/** The first 20 organisations of a kind whose name contains the text. */
export function useOrganisationSearch(kind: OrganisationKind, text: string) {
  const [settled, setSettled] = useState(text.trim());
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text.trim()), SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const query = useQuery(organisationSearchQueryOptions(kind, settled));
  return { ...query, searching: query.isFetching || settled !== text.trim() };
}

/** Saves a new organisation, or changes one when an id is given. */
export function useSaveOrganisation(kind: OrganisationKind) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      id: string | null;
      details: Required<OrganisationDetails>;
    }) =>
      input.id === null
        ? api.organisations.create(connection, { kind, ...input.details })
        : api.organisations.update(connection, input.id, input.details),
    // Names appear in transaction lists and details too.
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: [ORGANISATIONS_KEY] }),
        queryClient.invalidateQueries({ queryKey: ["/api/transactions"] }),
      ]),
  });
}
