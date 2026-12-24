import { Button } from "@prudent/ui/components/button";
import Link from "next/link";

/** The page for a missing record, and for one the person may not see: they look the same on purpose. */
export function NotFound({
  title,
  description,
  back,
}: {
  title: string;
  description: string;
  back: { href: string; label: string };
}) {
  return (
    <div className="flex flex-col items-start gap-4 py-16">
      <p className="text-label text-muted-foreground">404</p>
      <h1 className="text-page-title">{title}</h1>
      <p className="max-w-md text-body text-muted-foreground">{description}</p>
      <Button variant="secondary" render={<Link href={back.href} />}>
        {back.label}
      </Button>
    </div>
  );
}
