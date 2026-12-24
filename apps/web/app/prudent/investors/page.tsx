import { OrganisationsPage } from "@/features/organisations/organisations-page";

export const metadata = { title: "Investors | Prudent Monitoring" };

export default function InvestorsPage() {
  return <OrganisationsPage kind="investor" />;
}
