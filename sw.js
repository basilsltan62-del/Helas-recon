// Retire the old offline cache for this project only.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 const key=new URL('app/',self.registration.scope).href;
 const cache=await caches.open('tool-page-v1');
 for(const entry of await cache.keys())if(entry.url.startsWith(key))await cache.delete(entry);
 await self.clients.claim();
 await self.registration.unregister();
})()));