import { Button } from "@prudent/ui/components/button";
import Link from "next/link";
import { GoBackButton, StatusPage } from "@/features/status-page/status-page";

export const metadata = { title: "Page not found | Prudent Monitoring" };

export default function NotFoundPage() {
  return (
    <StatusPage
      code="404"
      title="Page not found"
      description="There is nothing at this address. It may have moved, or the link may be wrong."
      actions={
        <>
          <Button render={<Link href="/" />}>Go to your portal</Button>
          <GoBackButton />
        </>
      }
    />
  );
}
