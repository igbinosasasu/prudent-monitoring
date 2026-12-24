// Better Auth's two endpoints in use. They are not Nest routes, so they are not
// in the generated client; plain fetch on the same origin is all they need.

export type SignInResult = { ok: true } | { ok: false; message: string };

export async function signIn(
  email: string,
  password: string,
): Promise<SignInResult> {
  const response = await fetch("/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (response.ok) return { ok: true };
  if (response.status === 429) {
    return {
      ok: false,
      message: "Too many attempts. Wait a minute, then try again.",
    };
  }
  if (response.status === 401) {
    return { ok: false, message: "That email and password do not match." };
  }
  return {
    ok: false,
    message: "Sign-in is not available right now. Try again shortly.",
  };
}

export async function signOut(): Promise<void> {
  const response = await fetch("/api/auth/sign-out", { method: "POST" });
  if (!response.ok) throw new Error(`Sign-out failed with ${response.status}`);
}
