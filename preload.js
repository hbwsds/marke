'use strict';
// The renderer can request only one narrowly scoped action: read My Clippings.txt
// on connected drive letters. No general filesystem access is exposed.
const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('openKnotesKindle', {
  scan: () => ipcRenderer.invoke('kindle:scan'),
  importSqliteFile: () => ipcRenderer.invoke('kindle:import-sqlite-file'),
  diagnoseMobi: () => ipcRenderer.invoke('kindle:diagnose-mtp-mobi'),
  saveMobiReport: () => ipcRenderer.invoke('kindle:save-mtp-mobi-report'),
  covers: (drive,books) => ipcRenderer.invoke('kindle:covers',drive,books),
  onlineCover: book => ipcRenderer.invoke('covers:online-lookup',book),
  amazonCover: urlOrAsin => ipcRenderer.invoke('covers:amazon-lookup',urlOrAsin)
});

contextBridge.exposeInMainWorld('markeLabIntegration', {
  chooseReviewedDb: () => ipcRenderer.invoke('lab:test-library:open'),
  openAmazonNotebook: region => ipcRenderer.invoke('amazon:open-notebook', typeof region === 'string' ? region.slice(0, 8) : undefined)
});

contextBridge.exposeInMainWorld('openKnotesNotebook', {
  cover: (asin, coverUrl) => ipcRenderer.invoke('notebook:cover', asin, coverUrl)
});

contextBridge.exposeInMainWorld('openKnotesBackups', {
  save: value => ipcRenderer.invoke('backups:write', value),
  openFolder: () => ipcRenderer.invoke('backups:open')
});

// v0.8: narrow native image export bridge. No cloud/network access or general file write.
contextBridge.exposeInMainWorld('openKnotesShare', {
  savePNG: (pngDataUrl, suggestedName) => ipcRenderer.invoke('share:save-png', pngDataUrl, suggestedName),
  copyPNG: pngDataUrl => ipcRenderer.invoke('share:copy-png', pngDataUrl)
});

// Notion integration: encrypted credentials reside in Electron main process.
contextBridge.exposeInMainWorld('openKnotesNotion', {
  status: () => ipcRenderer.invoke('notion:status'),
  oauthStart: () => ipcRenderer.invoke('notion:oauth-start'),
  oauthFinish: parent => ipcRenderer.invoke('notion:oauth-finish',parent),
  oauthComplete: page => ipcRenderer.invoke('notion:oauth-complete',page),
  oauthCancel: () => ipcRenderer.invoke('notion:oauth-cancel'),
  connect: (token,parent) => ipcRenderer.invoke('notion:connect',{token,parent}),
  enable: on => ipcRenderer.invoke('notion:enable',on),
  disconnect: () => ipcRenderer.invoke('notion:disconnect'),
  syncSingle: (book,mode) => ipcRenderer.invoke('notion:sync-single',book,mode),
  sync: (books,manual=false,mode='api') => ipcRenderer.invoke('notion:sync',books,manual,mode)
});

// Desktop PDF export: only a selected book, no arbitrary paths or HTML.
contextBridge.exposeInMainWorld('openKnotesExport', {savePDF:(book,name)=>ipcRenderer.invoke('book:save-pdf',book,name)});

// v0.13.1: native image picker, scoped to a user-selected image only.
contextBridge.exposeInMainWorld('openKnotesProfile', {
  chooseImage: () => ipcRenderer.invoke('profile:choose-image')
});

// v0.14.0: native selection of an author photo, validated locally.
contextBridge.exposeInMainWorld('openKnotesAuthor', {chooseImage: () => ipcRenderer.invoke('author:choose-image')});

// v0.13.4: user-selected poster background, read-only and local.
contextBridge.exposeInMainWorld('openKnotesPoster', {chooseImage: () => ipcRenderer.invoke('poster:choose-image')});

// v0.15.0: narrowly scoped cloud backup commands. OAuth tokens never reach the renderer.
contextBridge.exposeInMainWorld('markeCloud', {
  status: () => ipcRenderer.invoke('cloud:status'),
  connect: (provider, clientId, clientSecret) => ipcRenderer.invoke('cloud:connect', provider, clientId, clientSecret),
  reuseExisting: provider => ipcRenderer.invoke('cloud:reuse-existing', provider),
  connectGoogleDesktopJson: () => ipcRenderer.invoke('cloud:connect-google-desktop-json'),
  disconnect: provider => ipcRenderer.invoke('cloud:disconnect', provider),
  list: provider => ipcRenderer.invoke('cloud:list', provider),
  upload: (provider, serialized) => ipcRenderer.invoke('cloud:upload', provider, serialized),
  read: (provider, fileId) => ipcRenderer.invoke('cloud:read', provider, fileId),
  download: (provider, fileId) => ipcRenderer.invoke('cloud:download', provider, fileId)
});
