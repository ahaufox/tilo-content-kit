/**
 * Derive public build entries and API snapshot coverage from package.json exports.
 * Every public code entry must expose matching ESM, CJS and declaration files.
 */
const ASSET_EXPORTS = new Map([
  ['./styles.css', './dist/styles.css'],
  ['./package.json', './package.json'],
]);
const DIST_ENTRY_RE = /^\.\/dist\/([A-Za-z0-9_-]+)\.(d\.ts|js|cjs)$/;
const SOURCE_OVERRIDES = {
  'compat-editor': 'src/compat/editor.ts',
};

export function getBuildEntries(exportsMap) {
  if (!exportsMap || typeof exportsMap !== 'object' || Array.isArray(exportsMap)) {
    throw new TypeError('package.json exports must be an object');
  }

  const entries = {};
  const outputOwners = new Map();
  for (const [exportPath, target] of Object.entries(exportsMap)) {
    if (ASSET_EXPORTS.has(exportPath)) {
      if (target !== ASSET_EXPORTS.get(exportPath)) {
        throw new Error(`unsupported asset export target: ${exportPath}`);
      }
      continue;
    }
    if (!exportPath.startsWith('./') || !target || typeof target !== 'object' || Array.isArray(target)) {
      throw new Error(`unsupported API export: ${exportPath}`);
    }

    const stems = {};
    for (const condition of ['types', 'import', 'require']) {
      const value = target[condition];
      const match = typeof value === 'string' ? DIST_ENTRY_RE.exec(value) : null;
      if (!match) {
        throw new Error(
          `unsupported API export: ${exportPath} (${condition} must target ./dist/<entry>)`,
        );
      }
      const [, stem, extension] = match;
      const expectedExtension = { types: 'd.ts', import: 'js', require: 'cjs' }[condition];
      if (extension !== expectedExtension) {
        throw new Error(
          `unsupported API export: ${exportPath} (${condition} must use .${expectedExtension})`,
        );
      }
      stems[condition] = stem;
    }

    if (stems.types !== stems.import || stems.types !== stems.require) {
      throw new Error(`inconsistent API export targets: ${exportPath}`);
    }
    const entry = stems.types;
    const expectedExportPath = entry === 'compat-editor' ? './editor' : `./${entry}`;
    if (exportPath !== expectedExportPath) {
      throw new Error(`API export path ${exportPath} must target ${expectedExportPath}`);
    }
    if (outputOwners.has(entry)) {
      throw new Error(`duplicate API build entry "${entry}" in ${outputOwners.get(entry)} and ${exportPath}`);
    }
    outputOwners.set(entry, exportPath);
    entries[entry] = SOURCE_OVERRIDES[entry] ?? `src/${entry}/index.ts`;
  }

  return Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)));
}

/** Compare API snapshot filenames against the entries inferred from package exports. */
export function getSnapshotCoverage(exportsMap, snapshotFiles) {
  const expected = new Set(Object.keys(getBuildEntries(exportsMap)).map((entry) => `${entry}.api.md`));
  const actual = new Set(snapshotFiles.filter((file) => file.endsWith('.api.md')));
  return {
    missing: [...expected].filter((file) => !actual.has(file)).sort(),
    stale: [...actual].filter((file) => !expected.has(file)).sort(),
  };
}
