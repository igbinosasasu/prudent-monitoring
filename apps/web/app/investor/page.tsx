import { PageHeader } from "@prudent/ui/components/page-header";
import { InvestorHome } from "@/features/portfolio/portfolio-homes";

export const metadata = { title: "Portfolio | Prudent Monitoring" };

export default function InvestorHomePage() {
  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        title="Portfolio"
        description="What you are owed, what you deployed and how each transaction is doing."
      />
      <InvestorHome />
    </div>
  );
}
