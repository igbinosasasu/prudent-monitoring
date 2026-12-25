import type { ReactNode } from "react";

/** Every full-page form sits in this one centred column. */
export function FormPage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-form flex-col gap-10">
      {children}
    </div>
  );
}
