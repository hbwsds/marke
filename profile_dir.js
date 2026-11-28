'use strict';
// Where Märke keeps the reader's library: %APPDATA%\Marke.
//
// Builds before 0.18.0 were called Open Knotes and used %APPDATA%\Open Knotes.
// On the first start of 0.18.0 that folder is copied to the new location; the
// original is left untouched as a backup and is never deleted. Chromium caches
// are skipped because they are rebuilt automatically. The copy goes to a
// temporary folder first and is renamed only when complete, so an interrupted
// copy never leaves a half-filled library behind. If anything goes wrong the
// old folder is used for this session and the copy is retried on the next start.
const path = require('node:path');
const nodeFs = require('node:fs');

const PROFILE_FOLDER = 'Marke';
const LEGACY_FOLDER = 'Open Knotes';
const SKIPPED = new Set([
  'cache', 'code cache', 'gpucache', 'dawncache', 'dawngraphitecache', 'dawnwebgpucache',
  'grshadercache', 'graphitedawncache', 'shadercache', 'crashpad', 'blob_storage',
  'lockfile', 'singletonlock', 'singletoncookie', 'singletonsocket'
]);

function skipped(relative) {
  const top = relative.split(/[\\/]/)[0].toLowerCase();
  return SKIPPED.has(top);
}

function resolveProfileDir(appData, fs = nodeFs) {
  const dir = path.join(appData, PROFILE_FOLDER);
  const legacy = path.join(appData, LEGACY_FOLDER);
  if (fs.existsSync(dir) || !fs.existsSync(legacy)) return { dir, migrated: false };
  const temp = `${dir}.migrating-${process.pid}`;
  try {
    fs.rmSync(temp, { recursive: true, force: true });
    fs.cpSync(legacy, temp, {
      recursive: true,
      filter: source => {
        const relative = path.relative(legacy, source);
        return !relative || !skipped(relative);
      }
    });
    fs.renameSync(temp, dir);
    return { dir, migrated: true, legacy };
  } catch (error) {
    try { fs.rmSync(temp, { recursive: true, force: true }); } catch {}
    return { dir: legacy, migrated: false, error };
  }
}

module.exports = { resolveProfileDir, PROFILE_FOLDER, LEGACY_FOLDER };
