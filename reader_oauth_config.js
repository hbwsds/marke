'use strict';
// PUBLISHER SETUP — NOT user settings. Both IDs must be officially registered.
// Set only the desktop OAuth app IDs issued to the Marke publisher.
// An OAuth desktop client is a public client; do not put server-side secrets here.
// Leave the fields empty until an officially registered app is ready.
window.MarkeReaderOAuthConfig=Object.freeze({
  google:Object.freeze({clientId:'',clientSecret:''}),
  onedrive:Object.freeze({clientId:''})
});
