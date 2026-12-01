export function getBuildEntries(exportsMap: Record<string, unknown>): Record<string, string>;

export function getSnapshotCoverage(
  exportsMap: Record<string, unknown>,
  snapshotFiles: string[],
): { missing: string[]; stale: string[] };
