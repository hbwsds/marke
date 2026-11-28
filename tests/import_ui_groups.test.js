'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.join(__dirname, '..');
const renderer = fs.readFileSync(path.join(base, 'renderer.js'), 'utf8');
const css = fs.readFileSync(path.join(base, 'styles.css'), 'utf8');

function createImportUI() {
  const helperStart = renderer.indexOf('// RC3.1 UI: group Import by real-world source;');
  const helperEnd = renderer.indexOf('// v0.13.9: keep the privacy', helperStart);
  const bodyStart = renderer.indexOf(" }else if(tab==='import'){");
  const bodyEnd = renderer.indexOf(" }else if(tab==='export'){", bodyStart);
  assert.ok(helperStart > 0 && helperEnd > helperStart && bodyStart > 0 && bodyEnd > bodyStart);
  const helpers = renderer.slice(helperStart, helperEnd);
  const importBranch = renderer.slice(bodyStart, bodyEnd).replace(/^\s*}else if\(tab==='import'\)\{/, '');
  const calls = [];
  function element(tag, className, textContent) {
    return {
      tag, className, textContent: textContent ?? '', children: [], attrs: {},
      append(...items) { this.children.push(...items); },
      setAttribute(key, value) { this.attrs[key] = value; }
    };
  }
  const host = element('main', '');
  const context = {
    host, el: element, library: [],
    kindleLocalDbLastResult: '10 本／25 畫線',
    lastNotebookResult: {time: '2026/11/20', heading: '匯入成功', detail: '1 本'},
    preferencesButton: (label, action, primary = false) => ({tag: 'button', label, action, primary}),
    preferencesRow(parent, label, control, description) {
      const row = element('div', 'preferences-row');
      row.label = label;
      row.control = control;
      row.description = description;
      parent.append(row);
      return row;
    },
    $: id => ({click() {calls.push(id);}}),
    window: { markeLabIntegration: {openAmazonNotebook(region) {calls.push(region==='us'?'amazon-site':'amazon-site:'+region);}} },
    amazonRegion: () => 'us',
    amazonRegionControl: () => ({tag: 'select', className: 'amazon-region-select'}),
    diagnoseMtpMobi() {calls.push('diagnostics');},
    importKindleSqliteFromFile() {calls.push('local-ksdk');},
    fillNotebookCovers() {calls.push('amazon-covers');},
    autoFillOnlineCovers() {calls.push('online-covers');}
  };
  vm.runInNewContext(helpers + '\n(function(host){' + importBranch + '\n})(host);', context);
  return {host, calls};
}
const rows = item => item.children.filter(child => child.className === 'preferences-row');
const button = (group, label) => {
  const row = rows(group).find(x => x.label === label);
  assert.ok(row, `Row not found: ${label}`);
  return row.control;
};

test('Import page shows three distinct everyday source groups', () => {
  const {host, calls} = createImportUI();
  const groups = host.children.filter(child => child.className === 'import-source-group');
  assert.equal(groups.length, 3);
  assert.deepEqual(groups.map(g => g.children[0].textContent), ['新版 Kindle', '舊版 Kindle', 'Amazon Notebook']);
  assert.equal(rows(groups[0]).length, 2);
  assert.equal(rows(groups[1]).length, 1);
  assert.equal(rows(groups[2]).length, 3);
  assert.equal(rows(groups[2])[0].label, 'Notebook 地區');
  assert.equal(rows(groups[2])[0].control.tag, 'select');
  assert.deepEqual(calls, [], 'render must never start a scan or write to the library');
});

test('existing import callbacks remain wired to their original handlers', () => {
  const {host,calls} = createImportUI();
  const groups = host.children.filter(child => child.className === 'import-source-group');
  button(groups[0], '連線 Kindle').action();
  button(groups[0], '本機 Kindle 資料庫副本').action();
  button(groups[1], '匯入 My Clippings／Knotes').action();
  button(groups[2], '打開 Notebook').action();
  button(groups[2], '匯入 Notebook 備份').action();
  assert.deepEqual(calls, ['kindle-scan','local-ksdk','import-files','amazon-site','notebook-files']);
});

test('development diagnostics and cover utilities default to collapsed without losing actions', () => {
  const {host,calls} = createImportUI();
  const extras = host.children.filter(child => child.tag === 'details');
  assert.equal(extras.length, 2);
  assert.ok(extras.every(e => !e.open && e.children[0].tag === 'summary'));
  assert.deepEqual(extras.map(e => e.children[0].textContent), ['其他檔案與封面工具','進階診斷']);
  button(extras[0].children[1], 'Kindle 封面').action();
  button(extras[0].children[1], 'Amazon 封面').action();
  button(extras[1].children[1], 'MTP／MOBI 一致性診斷').action();
  assert.deepEqual(calls, ['kindle-covers','amazon-covers','diagnostics']);
  // The Lab TEST_ONLY importer is a development tool and is not offered to readers.
  assert.ok(!extras[1].children[1].children?.some?.(row => JSON.stringify(row).includes('Lab')));
});

test('import grouping keeps previous status elements and responsive dark-theme styles', () => {
  const {host} = createImportUI();
  const groups = host.children.filter(child => child.className === 'import-source-group');
  const localStatus = groups[0].children.find(x => x.className === 'import-source-status');
  const notebookStatus = groups[2].children.find(x => x.className === 'import-source-status');
  assert.equal(localStatus.children[1].id, 'kindle-local-db-result');
  assert.match(notebookStatus.children[1].textContent, /匯入成功/);
  assert.match(css, /\[data-theme="dark"\] \.import-source-group/);
  assert.match(css, /@media\(max-width:840px\)/);
  assert.match(css, /\.import-extra-summary:focus-visible/);
});
