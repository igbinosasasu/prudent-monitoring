import { PageHeader } from "@prudent/ui/components/page-header";
import { InvesteeHome } from "@/features/portfolio/portfolio-homes";

export const metadata = { title: "Overview | Prudent Monitoring" };

export default function InvesteeHomePage() {
  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Overview"
        description="What you owe and when, your next milestone and what Prudent has asked of you."
      />
      <InvesteeHome />
    </div>
  );
}
