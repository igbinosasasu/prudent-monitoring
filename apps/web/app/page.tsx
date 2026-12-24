import { redirect } from "next/navigation";
import { portalFor } from "@/features/session/portals";
import { readCurrentUser } from "@/features/session/session";

export default async function HomePage() {
  const user = await readCurrentUser();
  redirect(user ? `/${portalFor(user.role)}` : "/login");
}
