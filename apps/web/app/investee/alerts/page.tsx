import { PageHeader } from "@prudent/ui/components/page-header";
import { AllAlerts } from "@/features/risks/alert-list";

export const metadata = { title: "Alerts | Prudent Monitoring" };

export default function AlertsPage() {
  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Alerts"
        description="Risks raised by the rules, open first, with Prudent's recommendations."
      />
      <AllAlerts portal="investee" />
    </div>
  );
}
