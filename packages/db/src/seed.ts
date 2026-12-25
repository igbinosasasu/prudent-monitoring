import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq } from "drizzle-orm";
import { createDatabase, type DatabaseExecutor } from "./client.js";
import { readEnv } from "./env.js";
import { account, commodities, organisations, user } from "./schema/index.js";

// Reference data and people only. Transactions, reports and repayments are
// created later through the real services, so the seed never bypasses a rule.

type OrganisationSeed = typeof organisations.$inferInsert;
type PersonSeed = {
  email: string;
  name: string;
  role: (typeof user.$inferInsert)["role"];
  organisation: string | null;
};

const organisationSeeds: OrganisationSeed[] = [
  {
    kind: "investor",
    name: "Investor A",
    sector: "Asset management",
    location: "Lagos",
    contactName: "Kemi Adeyemi",
    contactEmail: "investor.a@capital.example",
  },
  {
    kind: "investor",
    name: "Investor B",
    sector: "Private credit",
    location: "Abuja",
    contactName: "Musa Danladi",
    contactEmail: "investor.b@capital.example",
  },
  {
    kind: "investee",
    name: "Alpha Commodities",
    sector: "Agriculture",
    location: "Kano",
    contactName: "Halima Sani",
    contactEmail: "alpha@commodities.example",
  },
  {
    kind: "investee",
    name: "Horizon Trading",
    sector: "Commodities trading",
    location: "Lagos",
    contactName: "Chidi Okeke",
    contactEmail: "horizon@trading.example",
  },
  {
    kind: "investee",
    name: "Meridian Minerals",
    sector: "Mining",
    location: "Nasarawa",
    contactName: "Grace Audu",
    contactEmail: "meridian@minerals.example",
  },
];

const commoditySeeds: (typeof commodities.$inferInsert)[] = [
  {
    slug: "sesame",
    name: "Sesame",
    priceSource: "manual",
    staleAfterDays: 45,
  },
  {
    slug: "soybeans",
    name: "Soybeans",
    priceSource: "imf",
    externalId: "G001.PSOYB.USD.M",
    // The IMF publishes about two weeks after a month ends, and the figure is
    // dated at month end, so a current price is often over 45 days old.
    staleAfterDays: 60,
  },
  {
    slug: "lithium",
    name: "Lithium",
    priceSource: "manual",
    staleAfterDays: 45,
  },
];

const people: PersonSeed[] = [
  {
    email: "analyst@prudent.example",
    name: "Tolu Bello",
    role: "prudent_analyst",
    organisation: null,
  },
  {
    email: "verifier@prudent.example",
    name: "Amaka Nwosu",
    role: "prudent_verifier",
    organisation: null,
  },
  {
    email: "second.verifier@prudent.example",
    name: "Ibrahim Yusuf",
    role: "prudent_verifier",
    organisation: null,
  },
  {
    email: "investor.a@capital.example",
    name: "Kemi Adeyemi",
    role: "investor",
    organisation: "Investor A",
  },
  {
    email: "investor.b@capital.example",
    name: "Musa Danladi",
    role: "investor",
    organisation: "Investor B",
  },
  {
    email: "alpha@commodities.example",
    name: "Halima Sani",
    role: "investee",
    organisation: "Alpha Commodities",
  },
  {
    email: "horizon@trading.example",
    name: "Chidi Okeke",
    role: "investee",
    organisation: "Horizon Trading",
  },
  {
    email: "meridian@minerals.example",
    name: "Grace Audu",
    role: "investee",
    organisation: "Meridian Minerals",
  },
];

async function ensureOrganisation(
  db: DatabaseExecutor,
  seed: OrganisationSeed,
): Promise<{ id: string; kind: OrganisationSeed["kind"]; created: boolean }> {
  // Organisation names are not unique in the schema, so the seed looks them up
  // by name and kind before inserting.
  const [existing] = await db
    .select({ id: organisations.id, kind: organisations.kind })
    .from(organisations)
    .where(
      and(eq(organisations.name, seed.name), eq(organisations.kind, seed.kind)),
    );
  if (existing) return { ...existing, created: false };
  const [created] = await db
    .insert(organisations)
    .values(seed)
    .returning({ id: organisations.id, kind: organisations.kind });
  if (!created) throw new Error(`Could not create ${seed.name}`);
  return { ...created, created: true };
}

const SEED_PASSWORD_MINIMUM_LENGTH = 12;

/**
 * Creates the reference data and people. Anything already present is left as
 * it is, including passwords, so running it twice changes nothing.
 */
export async function seed(
  db: DatabaseExecutor,
  password: string,
): Promise<{ created: number; present: number }> {
  let created = 0;
  let present = 0;
  const count = (wasCreated: boolean) => {
    if (wasCreated) created += 1;
    else present += 1;
  };

  const organisationIds = new Map<
    string,
    { id: string; kind: OrganisationSeed["kind"] }
  >();
  for (const organisation of organisationSeeds) {
    const result = await ensureOrganisation(db, organisation);
    organisationIds.set(organisation.name, result);
    count(result.created);
  }

  for (const commodity of commoditySeeds) {
    const inserted = await db
      .insert(commodities)
      .values(commodity)
      .onConflictDoNothing({ target: commodities.slug })
      .returning({ id: commodities.id });
    count(inserted.length > 0);
  }

  for (const person of people) {
    const organisation =
      person.organisation === null
        ? null
        : organisationIds.get(person.organisation);
    if (organisation === undefined) {
      throw new Error(`${person.email} names an unknown organisation`);
    }
    const userId = randomUUID();
    const inserted = await db
      .insert(user)
      .values({
        id: userId,
        name: person.name,
        email: person.email,
        emailVerified: true,
        role: person.role,
        organisationId: organisation?.id ?? null,
        organisationKind: organisation?.kind ?? null,
      })
      .onConflictDoNothing({ target: user.email })
      .returning({ id: user.id });
    count(inserted.length > 0);
    if (inserted.length === 0) continue;

    // The same row Better Auth writes for an email and password sign-up,
    // hashed with Better Auth's own scrypt settings and a salt per person.
    await db.insert(account).values({
      id: randomUUID(),
      accountId: userId,
      providerId: "credential",
      userId,
      password: await hashPassword(password),
    });
  }

  return { created, present };
}

async function main(): Promise<void> {
  const { DATABASE_URL, SEED_PASSWORD } = readEnv(
    "DATABASE_URL",
    "SEED_PASSWORD",
  );
  if (SEED_PASSWORD.length < SEED_PASSWORD_MINIMUM_LENGTH) {
    throw new Error(
      `SEED_PASSWORD must be at least ${SEED_PASSWORD_MINIMUM_LENGTH} characters.`,
    );
  }
  const { db, pool } = createDatabase(DATABASE_URL);
  try {
    const result = await db.transaction((tx) => seed(tx, SEED_PASSWORD));
    console.log(
      `Seed finished: ${result.created} created, ${result.present} already present.`,
    );
  } finally {
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
