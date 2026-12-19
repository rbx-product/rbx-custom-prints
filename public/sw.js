const cacheName='rbx-public-v1'
const offline='/offline.html'
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([offline,'/icon-192.png','/icon-512.png','/manifest.webmanifest']))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('rbx-public-')&&key!==cacheName).map(key=>caches.delete(key)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==location.origin||url.search||request.headers.has('authorization'))return
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(()=>caches.match(offline)))
    return
  }
  if(!/^\/(assets\/[^/]+\.(?:js|css|woff2?)|images\/[^/]+\.webp|icon-(?:192|512)\.png|manifest\.webmanifest)$/.test(url.pathname))return
  event.respondWith(caches.open(cacheName).then(async cache=>{
    const hit=await cache.match(request)
    if(hit)return hit
    const response=await fetch(request)
    if(response.ok)event.waitUntil(cache.put(request,response.clone()))
    return response
  }))
})
