import { fromBig, requirePositive, toBig } from "./whole-numbers.js";

const BASIS_POINTS = 10_000n;

function shortfallKg(plannedKg: bigint, procuredKg: bigint): bigint {
  return procuredKg >= plannedKg ? 0n : plannedKg - procuredKg;
}

/** Shortfall in basis points, rounded down, for display only. */
export function procurementShortfallBps(
  plannedVolumeKg: number,
  procuredVolumeKg: number,
): number {
  const planned = requirePositive(plannedVolumeKg, "Planned volume");
  const shortfall = shortfallKg(planned, toBig(procuredVolumeKg));
  return fromBig((shortfall * BASIS_POINTS) / planned);
}

// Compared by cross multiplication so a shortfall of exactly the threshold
// fires and one a hair below does not, which a rounded percentage cannot
// guarantee.
export function procurementShortfallAlertFires(
  plannedVolumeKg: number,
  procuredVolumeKg: number,
  thresholdBps: number,
): boolean {
  const planned = requirePositive(plannedVolumeKg, "Planned volume");
  const shortfall = shortfallKg(planned, toBig(procuredVolumeKg));
  return shortfall * BASIS_POINTS >= toBig(thresholdBps) * planned;
}

export function unsoldVolumeKg(
  procuredVolumeKg: number,
  soldVolumeKg: number,
): number {
  return fromBig(toBig(procuredVolumeKg) - toBig(soldVolumeKg));
}
