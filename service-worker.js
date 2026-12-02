const CACHE_NAME = 'dotsixtwoo-v351-overview';
const ASSETS = [
  './', './index.html', './css/style.css', './js/config.js', './js/api.js', './js/app.js',
  './js/operations.js', './js/overview.js', './js/push-config.js', './js/push.js', './manifest.json',
  './assets/fonts/plus-jakarta-sans-latin.woff2', './assets/fonts/plus-jakarta-sans-latin-ext.woff2',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/inbox.svg'
];
try{
  importScripts('./js/push-config.js');
  if(self.PUSH_CONFIG&&self.PUSH_CONFIG.ENABLED){
    importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
    importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
    if(!firebase.apps.length)firebase.initializeApp(self.PUSH_CONFIG.FIREBASE);
    const messaging=firebase.messaging();
    messaging.onBackgroundMessage(payload=>{
      const d=(payload&&payload.data)||{};
      const count=Number(d.unreadCount||1);
      const tasks=[];
      if(self.navigator&&'setAppBadge' in self.navigator){tasks.push(count>0?self.navigator.setAppBadge(count):self.navigator.clearAppBadge())}
      tasks.push(self.registration.showNotification('DOTSIXTWOO',{body:'Buka aplikasi untuk melihat notifikasi.',icon:'./assets/icons/icon-192.png',badge:'./assets/icons/icon-192.png',tag:d.notificationId||('d2-'+Date.now()),renotify:true,silent:false,data:{route:d.route||'notifications',recordId:d.recordId||'',notificationId:d.notificationId||'',unreadCount:count}}));
      tasks.push(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>Promise.all(list.map(c=>c.postMessage({type:'D2_PUSH_RECEIVED',notificationId:d.notificationId||'',route:d.route||'notifications',recordId:d.recordId||'',unreadCount:count})))));
      return Promise.all(tasks);
    });
  }
}catch(e){/* Push config failure must never break the existing PWA. */}

const SHELL_URLS=new Set(ASSETS.map(path=>new URL(path,self.registration.scope).href));
const shellIndex=new URL('./index.html',self.registration.scope).href;

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})))));
});
self.addEventListener('message',event=>{
  if(event.data?.type==='D2_ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>{
  event.waitUntil(Promise.all([
    caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('dotsixtwoo-')&&key!==CACHE_NAME).map(key=>caches.delete(key)))),
    self.clients.claim()
  ]));
});
async function networkFirst(request, asset, canCache) {
  let response;
  try {
    response = await fetch(request, {cache: 'no-store'});
    if (response.ok && !response.redirected && canCache) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(asset, response.clone());
      } catch {
        // The network response is still usable when Cache Storage is unavailable.
      }
    }
    if (response.status < 500) return response;
  } catch {
    // Fall back to the previously installed public app shell when offline.
  }
  return await caches.match(asset, {cacheName: CACHE_NAME}) || response || Response.error();
}

self.addEventListener('fetch', event => {
  const {request} = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Public assets have exact cache keys. Navigation parameters are for client routing.
  const isShellNavigation = request.mode === 'navigate' &&
    (url.pathname === new URL(self.registration.scope).pathname || url.pathname === new URL(shellIndex).pathname);
  const asset = isShellNavigation ? shellIndex : url.href;
  if (!SHELL_URLS.has(asset)) return;
  event.respondWith(networkFirst(request, asset, !url.search));
});

self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const d=e.notification.data||{},route=d.route||'notifications',recordId=d.recordId||'',url='./?pushRoute='+encodeURIComponent(route)+'&recordId='+encodeURIComponent(recordId)+'&notificationId='+encodeURIComponent(d.notificationId||'');
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(async list=>{
    for(const c of list){
      if('focus' in c){await c.focus();c.postMessage({type:'D2_NOTIFICATION_CLICK',route,recordId,notificationId:d.notificationId||''});return}
    }
    return clients.openWindow?clients.openWindow(url):null;
  }));
});
