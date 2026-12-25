/*
  Makes the app open without internet, such as in a gym basement.

  A service worker is a script the browser runs beside the page. It sees every file the
  page asks for, and can answer with a saved copy.

  This one tries the network first, so you always get the newest version when online.
  If that fails or takes too long, it uses the copy saved last time.

  It only saves the app's own files. Your log is in localStorage, handled by src/storage.js.
*/

const CACHE_NAME = 'lift-log-files';
const NETWORK_WAIT_MILLISECONDS = 2000;

// Every file the app needs. A test checks that no script from index.html is missing.
const APP_FILES = [
  './',
  'manifest.webmanifest',
  'styles/main.css',
  'data/exercises.json',
  'assets/icon.svg',
  'assets/icon-180.png',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'src/app.js',
  'src/catalog.js',
  'src/charts.js',
  'src/config.js',
  'src/exercise-list.js',
  'src/exercise-picker.js',
  'src/exercises.js',
  'src/helpers.js',
  'src/page-helpers.js',
  'src/parser.js',
  'src/progression.js',
  'src/sample-data.js',
  'src/session-list.js',
  'src/sessions.js',
  'src/split-editor.js',
  'src/splits.js',
  'src/storage.js',
  'src/time-parser.js',
  'src/tracking.js',
];

const APP_URLS = APP_FILES.map(file => new URL(file, self.location).href);

async function saveAppFiles() {
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll(APP_URLS.map(url => new Request(url, { cache: 'reload' })));
}

async function fetchAndSave(url) {
  // 'no-cache' asks the server whether the browser's own copy is still current.
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Could not load ${url}`);
  }
  const cache = await caches.open(CACHE_NAME);
  await cache.put(url, response.clone());
  return response;
}

function waitTooLong() {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('The network is too slow.')), NETWORK_WAIT_MILLISECONDS);
  });
}

async function getFile(url, download) {
  try {
    return await Promise.race([download, waitTooLong()]);
  } catch {
    const cache = await caches.open(CACHE_NAME);
    const savedCopy = await cache.match(url);
    return savedCopy || download;
  }
}

self.addEventListener('install', event => {
  event.waitUntil(saveAppFiles());
});

self.addEventListener('fetch', event => {
  // "index.html" and "./?something" are the same page as "./".
  const url = event.request.url.replace(/[?#].*$/, '').replace(/index\.html$/, '');
  if (event.request.method !== 'GET' || !APP_URLS.includes(url)) {
    return; // Not one of the app's files, so the browser handles it as usual.
  }
  const download = fetchAndSave(url);
  event.respondWith(getFile(url, download));
  // Let a slow download finish, so the next visit has the new version.
  event.waitUntil(download.catch(() => {}));
});
