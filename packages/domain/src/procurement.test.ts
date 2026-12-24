import { describe, expect, it } from "vitest";
import {
  procurementShortfallAlertFires,
  procurementShortfallBps,
  unsoldVolumeKg,
} from "./procurement.js";

const tonnes = (amount: number) => amount * 1_000;
const TEN_PERCENT_BPS = 1_000;

describe("procurementShortfallAlertFires", () => {
  it("fires at exactly the threshold", () => {
    expect(
      procurementShortfallAlertFires(tonnes(100), tonnes(90), TEN_PERCENT_BPS),
    ).toBe(true);
  });

  it("does not fire at 9.99 percent", () => {
    // 100,000 kg planned, 90,010 kg procured: a shortfall of 9.99 percent.
    expect(
      procurementShortfallAlertFires(tonnes(100), 90_010, TEN_PERCENT_BPS),
    ).toBe(false);
  });

  it("does not fire one kilogram short of the threshold", () => {
    // 9,999 kg short of 100,000 kg is 9.999 percent, which would round to 10.
    expect(
      procurementShortfallAlertFires(tonnes(100), 90_001, TEN_PERCENT_BPS),
    ).toBe(false);
  });

  it("fires for Alpha's 20 percent shortfall", () => {
    expect(
      procurementShortfallAlertFires(tonnes(100), tonnes(80), TEN_PERCENT_BPS),
    ).toBe(true);
  });

  it("does not fire when procurement is above plan", () => {
    expect(
      procurementShortfallAlertFires(tonnes(100), tonnes(120), TEN_PERCENT_BPS),
    ).toBe(false);
  });

  it("refuses a plan of zero", () => {
    expect(() => procurementShortfallAlertFires(0, 0, TEN_PERCENT_BPS)).toThrow(
      RangeError,
    );
  });
});

describe("procurementShortfallBps", () => {
  it("is 2,000 bps for Alpha", () => {
    expect(procurementShortfallBps(tonnes(100), tonnes(80))).toBe(2_000);
  });

  it("rounds down for display", () => {
    expect(procurementShortfallBps(tonnes(100), 90_001)).toBe(999);
  });

  it("is zero above plan", () => {
    expect(procurementShortfallBps(tonnes(100), tonnes(101))).toBe(0);
  });
});

describe("unsoldVolumeKg", () => {
  it("is procured minus sold", () => {
    expect(unsoldVolumeKg(tonnes(80), tonnes(30))).toBe(tonnes(50));
  });
});
