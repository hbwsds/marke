'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('browser extension source lives in extension/ with its own manifest and license', () => {
  const manifest = JSON.parse(read('extension/manifest.json'));
  assert.equal(manifest.manifest_version, 3);
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'extension', 'LICENSE')));
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'extension', 'notebook_parser.js')));
});

test('the desktop installer does not ship the extension', () => {
  const pkg = require('../package.json');
  assert.ok(pkg.build.files.includes('!extension{,/**}'));
  assert.match(pkg.scripts['package:win'], /--ignore=\^\/extension/);
});

test('the release workflow attaches the extension ZIP next to the installer', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /Compress-Archive -Path extension -DestinationPath "dist\/Marke-Extension-\$version\.zip"/);
  assert.equal((workflow.match(/dist\/Marke-Extension-\*\.zip/g) || []).length, 2);
  assert.equal((workflow.match(/dist\/Marke-Setup-\*\.exe/g) || []).length, 2);
});
