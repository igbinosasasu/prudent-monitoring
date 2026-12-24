import { redirect } from "next/navigation";
import { portalFor } from "@/features/session/portals";
import { readCurrentUser } from "@/features/session/session";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in | Prudent Monitoring" };

export default async function LoginPage() {
  const user = await readCurrentUser();
  if (user) redirect(`/${portalFor(user.role)}`);
  return <LoginForm />;
}
