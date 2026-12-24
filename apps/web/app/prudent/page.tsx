import { PageHeader } from "@prudent/ui/components/page-header";
import { PrudentHome } from "@/features/portfolio/portfolio-homes";

export const metadata = { title: "Overview | Prudent Monitoring" };

export default function PrudentHomePage() {
  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Overview"
        description="What needs Prudent today: reports to verify, open alerts and the money still owed."
      />
      <PrudentHome />
    </div>
  );
}
