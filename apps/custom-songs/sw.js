const C='cb-songs-v2-gfm1',F=['./','index.html','manifest.json','../pay/logo.png','icons/icon-192.png','../mega-studio/icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)));});
self.addEventListener('fetch',e=>e.respondWith(caches.open(C).then(function(c){return c.match(e.request).then(function(r){return r||fetch(e.request);});})));

self.addEventListener('activate',function(e){var keep=(typeof C!=='undefined'&&C)||(typeof CACHE!=='undefined'&&CACHE)||(typeof K!=='undefined'&&K)||(typeof V!=='undefined'&&V)||'';if(!keep)return;var stem=String(keep).replace(/-gfm1$/,'');e.waitUntil(caches.keys().then(function(keys){return Promise.all(keys.filter(function(k){return k!==keep&&k.indexOf(stem)===0}).map(function(k){return caches.delete(k)}))}).then(function(){return self.clients.claim()}))});
