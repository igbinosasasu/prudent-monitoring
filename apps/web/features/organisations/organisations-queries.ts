import { api, connection } from "@prudent/api-client";
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

export type Organisation = Awaited<ReturnType<typeof api.organisations.read>>;
export type OrganisationKind = Organisation["kind"];
export type OrganisationDetails = api.organisations.update.Body;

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
