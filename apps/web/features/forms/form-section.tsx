import { Card } from "@prudent/ui/components/card";
import type { ReactNode } from "react";

/** One card of a long form: a titled group of fields. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <fieldset className="flex min-w-0 flex-col gap-5">
        <legend className="flex flex-col gap-1 pb-5">
          <span className="text-section-title">{title}</span>
          <span className="text-body text-muted-foreground">{description}</span>
        </legend>
        {children}
      </fieldset>
    </Card>
  );
}
