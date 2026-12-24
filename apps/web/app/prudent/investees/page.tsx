import { OrganisationsPage } from "@/features/organisations/organisations-page";

export const metadata = { title: "Investees | Prudent Monitoring" };

export default function InvesteesPage() {
  return <OrganisationsPage kind="investee" />;
}
