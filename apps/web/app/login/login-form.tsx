"use client";

import { Button } from "@prudent/ui/components/button";
import { Card } from "@prudent/ui/components/card";
import { Logo } from "@prudent/ui/components/logo";
import { TextField } from "@prudent/ui/components/text-field";
import { ThemeSwitch } from "@prudent/ui/components/theme-switch";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn } from "@/features/session/auth-requests";

// Demo accounts for reviewers. Choosing one fills in the email only; the
// password is shared separately with the test credentials.
// Grouped by who they are, each with what that person can do, so a reviewer
// knows which account to choose before signing in.
const DEMO_GROUPS = [
  {
    title: "Prudent",
    can: "Prudent staff. An analyst writes reports, records repayments and prices; a verifier checks and publishes them and raises risks. Nobody approves their own work.",
    accounts: [
      { label: "Analyst", email: "analyst@prudent.example" },
      { label: "Verifier", email: "verifier@prudent.example" },
      { label: "Second verifier", email: "second.verifier@prudent.example" },
    ],
  },
  {
    title: "Investor",
    can: "Reads the transactions it invested in, its own money only, and published reports.",
    accounts: [
      { label: "Investor A", email: "investor.a@capital.example" },
      { label: "Investor B", email: "investor.b@capital.example" },
    ],
  },
  {
    title: "Investee",
    can: "Reads its own transactions, what it owes and the actions Prudent asks of it.",
    accounts: [
      { label: "Alpha Commodities", email: "alpha@commodities.example" },
      { label: "Horizon Trading", email: "horizon@trading.example" },
      { label: "Meridian Minerals", email: "meridian@minerals.example" },
    ],
  },
] as const;

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const result = await signIn(email, password);
      if (result.ok) {
        // Cleared again here in case the last session ended without sign-out.
        queryClient.clear();
        router.replace("/");
        router.refresh();
        return;
      }
      setError(result.message);
      setPassword("");
    } catch {
      setError(
        "Prudent Monitoring could not be reached. Check your connection.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(28rem,36rem)]">
      <aside className="hidden flex-col justify-between bg-brand-muted p-12 lg:flex">
        <Logo />
        <div className="flex max-w-lg flex-col gap-4">
          <p className="text-headline text-foreground">
            Every financed trade, watched from purchase to repayment.
          </p>
          <ul className="flex flex-col gap-2 text-body text-muted-foreground">
            <li>
              Monitoring reports checked by a second person before anyone sees
              them.
            </li>
            <li>
              Stock valued at live market prices against what is still owed.
            </li>
            <li>
              Alerts raised by the rules themselves, with Prudent&apos;s
              recommendations.
            </li>
          </ul>
        </div>
        <p className="text-caption text-muted-foreground">
          Demo data only. Every organisation and figure is fictional.
        </p>
      </aside>
      <main className="mx-auto flex w-full max-w-md flex-col justify-center gap-6 px-4 py-12">
        <div className="flex items-center justify-between">
          <Logo className="lg:invisible" />
          <ThemeSwitch />
        </div>

        <Card>
          <form
            className="flex flex-col gap-5"
            onSubmit={handleSubmit}
            noValidate
          >
            <div className="flex flex-col gap-1">
              <h1 className="text-page-title">Sign in</h1>
              <p className="text-body text-muted-foreground">
                Prudent Monitoring, for Prudent, its investors and investees.
              </p>
            </div>
            <TextField
              label="Email"
              type="email"
              name="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <TextField
              label="Password"
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={error ?? undefined}
            />
            <Button
              type="submit"
              disabled={submitting || email === "" || password === ""}
            >
              {submitting ? "Signing in" : "Sign in"}
            </Button>
          </form>
        </Card>

        <section
          className="flex flex-col gap-5"
          aria-labelledby="demo-accounts"
        >
          <div className="flex flex-col gap-1">
            <h2 id="demo-accounts" className="text-label">
              Demo accounts
            </h2>
            <p className="text-caption text-muted-foreground">
              Choose one to fill in its email, then enter the demo password.
            </p>
          </div>
          {DEMO_GROUPS.map((group) => (
            <div key={group.title} className="flex flex-col gap-2">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-label">{group.title}</h3>
                <p className="text-caption text-muted-foreground">
                  {group.can}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {group.accounts.map((account) => (
                  <Button
                    key={account.email}
                    type="button"
                    variant="secondary"
                    className="aria-pressed:bg-brand-muted aria-pressed:text-brand"
                    aria-pressed={email === account.email}
                    onClick={() => {
                      setEmail(account.email);
                      setError(null);
                    }}
                  >
                    {account.label}
                  </Button>
                ))}
              </div>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
