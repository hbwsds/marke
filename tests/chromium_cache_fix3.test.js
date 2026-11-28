"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
// Release profile (replaces the FIX3 / RC isolated test profiles).
test('release uses the official %APPDATA%\\Open Knotes profile, set before ready', () => {
  assert.match(source, /const legacyUserData = path\.join\(app\.getPath\('appData'\), 'Open Knotes'\)/);
  assert.match(source, /app\.setPath\('userData', legacyUserData\)/);
  assert.ok(source.indexOf("app.setPath('userData'") < source.indexOf('app.whenReady()'), 'must set before ready');
});
test('release keeps IndexedDB next to the library and never deletes profile data', () => {
  assert.doesNotMatch(source, /app\.setPath\('sessionData'/);
  assert.doesNotMatch(source, /USERDATA_ONLY|Chromium_ONLY|TEST_ONLY_Chromium/);
  assert.doesNotMatch(source, /rmSync\(legacyUserData|rmdirSync\(legacyUserData/);
});
test('developer tools are only available when running from source', () => {
  assert.match(source, /devTools: !app\.isPackaged/);
});
