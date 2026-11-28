'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { resolveProfileDir } = require('../profile_dir');

function tempAppData() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'marke-appdata-'));
}
function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

test('fresh install uses %APPDATA%\\Marke and creates nothing else', () => {
  const appData = tempAppData();
  const result = resolveProfileDir(appData);
  assert.equal(result.dir, path.join(appData, 'Marke'));
  assert.equal(result.migrated, false);
  assert.deepEqual(fs.readdirSync(appData), []);
});

test('an Open Knotes library is copied once; the old folder stays as a backup', () => {
  const appData = tempAppData();
  const legacy = path.join(appData, 'Open Knotes');
  write(path.join(legacy, 'IndexedDB', 'openknotes_local_0.indexeddb.leveldb', '000003.log'), 'books');
  write(path.join(legacy, 'Local State'), '{"os_crypt":{}}');
  write(path.join(legacy, 'marke-cloud-credentials.json'), 'encrypted');
  write(path.join(legacy, 'backups', 'open-knotes-auto-1.json'), '{}');
  write(path.join(legacy, 'Cache', 'Cache_Data', 'data_0'), 'cache');
  write(path.join(legacy, 'Code Cache', 'js', 'index'), 'cache');
  write(path.join(legacy, 'GPUCache', 'data_1'), 'cache');

  const result = resolveProfileDir(appData);
  const dir = path.join(appData, 'Marke');
  assert.equal(result.dir, dir);
  assert.equal(result.migrated, true);
  assert.equal(fs.readFileSync(path.join(dir, 'IndexedDB', 'openknotes_local_0.indexeddb.leveldb', '000003.log'), 'utf8'), 'books');
  assert.equal(fs.readFileSync(path.join(dir, 'Local State'), 'utf8'), '{"os_crypt":{}}');
  assert.ok(fs.existsSync(path.join(dir, 'marke-cloud-credentials.json')));
  assert.ok(fs.existsSync(path.join(dir, 'backups', 'open-knotes-auto-1.json')));
  for (const cache of ['Cache', 'Code Cache', 'GPUCache']) assert.ok(!fs.existsSync(path.join(dir, cache)), cache);
  // The original is untouched.
  assert.ok(fs.existsSync(path.join(legacy, 'IndexedDB', 'openknotes_local_0.indexeddb.leveldb', '000003.log')));
  assert.ok(fs.existsSync(path.join(legacy, 'Cache', 'Cache_Data', 'data_0')));
  assert.deepEqual(fs.readdirSync(appData).sort(), ['Marke', 'Open Knotes']);

  // Later starts use the new folder and never copy again.
  write(path.join(legacy, 'IndexedDB', 'openknotes_local_0.indexeddb.leveldb', '000003.log'), 'changed in old app');
  const again = resolveProfileDir(appData);
  assert.equal(again.migrated, false);
  assert.equal(fs.readFileSync(path.join(dir, 'IndexedDB', 'openknotes_local_0.indexeddb.leveldb', '000003.log'), 'utf8'), 'books');
});

test('an existing Marke folder is never overwritten', () => {
  const appData = tempAppData();
  write(path.join(appData, 'Marke', 'Local State'), 'new');
  write(path.join(appData, 'Open Knotes', 'Local State'), 'old');
  const result = resolveProfileDir(appData);
  assert.equal(result.migrated, false);
  assert.equal(fs.readFileSync(path.join(appData, 'Marke', 'Local State'), 'utf8'), 'new');
});

test('a failed copy falls back to the old folder and leaves no partial library', () => {
  const appData = tempAppData();
  write(path.join(appData, 'Open Knotes', 'Local State'), 'old');
  const failing = {
    ...fs,
    cpSync(source, target, options) { fs.cpSync(source, target, options); throw Error('disk full'); }
  };
  const result = resolveProfileDir(appData, failing);
  assert.equal(result.dir, path.join(appData, 'Open Knotes'));
  assert.equal(result.migrated, false);
  assert.match(result.error.message, /disk full/);
  assert.deepEqual(fs.readdirSync(appData), ['Open Knotes']);
  // Next start tries again and succeeds.
  const retry = resolveProfileDir(appData);
  assert.equal(retry.migrated, true);
  assert.equal(fs.readFileSync(path.join(appData, 'Marke', 'Local State'), 'utf8'), 'old');
});
