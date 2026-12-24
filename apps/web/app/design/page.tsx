import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignPreview } from "./design-preview";

export const metadata: Metadata = {
  title: "Design system preview",
  robots: { index: false },
};

// A development aid only. Removed in the finishing phase.
export default function DesignPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <DesignPreview />;
}
