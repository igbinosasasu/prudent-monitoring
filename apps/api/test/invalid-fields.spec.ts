import { describe, expect, it } from "vitest";
import { typiaFieldProblems } from "../dist/http/invalid-fields.js";

// What Nestia's typia check reports for one field, and what a person sees.
describe("typiaFieldProblems", () => {
  it.each([
    [
      "a missing field",
      "$input.title",
      "string",
      undefined,
      "title",
      "This is required.",
    ],
    [
      "a field the route does not take",
      "$input.secret",
      "undefined",
      "x",
      "secret",
      "This cannot be set here.",
    ],
    [
      "a list position",
      "$input.investments[0].principalKobo",
      'number & Type<"int64"> & Minimum<1>',
      0,
      "investments.0.principalKobo",
      "Enter an amount above zero.",
    ],
    [
      "a nested list position",
      "$input.milestones[12].dueOn",
      'string & Format<"date">',
      "31/12/2027",
      "milestones.12.dueOn",
      "Enter a real date.",
    ],
    [
      "an id from a list",
      "$input.commodityId",
      'string & Format<"uuid">',
      "sesame",
      "commodityId",
      "Choose one from the list.",
    ],
    [
      "an email",
      "$input.contactEmail",
      'string & Format<"email">',
      "ada",
      "contactEmail",
      "Enter an email address, like name@example.com.",
    ],
    [
      "text over its limit",
      "$input.title",
      "string & MaxLength<200>",
      "x".repeat(201),
      "title",
      "Use 200 characters or fewer.",
    ],
    [
      "empty text",
      "$input.title",
      "string & MinLength<1>",
      "",
      "title",
      "This is required.",
    ],
    [
      "an empty list",
      "$input.investments",
      "Array<InvestmentInput> & MinItems<1>",
      [],
      "investments",
      "Add at least one.",
    ],
    [
      "a list over its limit",
      "$input.milestones",
      "Array<Milestone> & MaxItems<50>",
      new Array(51).fill({}),
      "milestones",
      "Add no more than 50.",
    ],
    [
      "a fraction",
      "$input.plannedVolumeKg",
      'number & Type<"int64">',
      1.5,
      "plannedVolumeKg",
      "Enter a whole number.",
    ],
    [
      "a number under its minimum",
      "$input.shortfallThresholdBps",
      "number & Minimum<100>",
      50,
      "shortfallThresholdBps",
      "Enter 100 or more.",
    ],
    [
      "a number over its maximum",
      "$input.shortfallThresholdBps",
      "number & Maximum<5000>",
      6000,
      "shortfallThresholdBps",
      "Enter 5000 or less.",
    ],
    [
      "anything else",
      "$input.status",
      '("active" | "completed")',
      "open",
      "status",
      "This value is not valid.",
    ],
  ])("explains %s", (_case, path, expected, value, field, message) => {
    expect(typiaFieldProblems({ path, expected, value })).toEqual([
      { path: field, message },
    ]);
  });

  it("lists every problem when typia reports several", () => {
    expect(
      typiaFieldProblems({
        errors: [
          { path: "$input.title", expected: "string", value: undefined },
          { path: "$input.location", expected: "string", value: undefined },
        ],
      }),
    ).toEqual([
      { path: "title", message: "This is required." },
      { path: "location", message: "This is required." },
    ]);
  });

  it("finds nothing in a reply that is not typia's", () => {
    expect(typiaFieldProblems("Bad request")).toEqual([]);
    expect(typiaFieldProblems({ message: "Bad request" })).toEqual([]);
  });
});
