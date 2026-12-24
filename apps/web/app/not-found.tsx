import { NotFound } from "@/features/not-found/not-found";

export default function NotFoundPage() {
  return (
    <main className="mx-auto w-full max-w-content px-4 sm:px-6 lg:px-10">
      <NotFound
        title="Page not found"
        description="There is nothing at this address."
        back={{ href: "/", label: "Go to your portal" }}
      />
    </main>
  );
}
