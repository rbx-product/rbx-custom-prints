const scope=new URL(self.registration.scope)
const cachePrefix='rbx-public:'+scope.pathname+':'
const cacheName=cachePrefix+'v1'
const offline=new URL('offline.html',scope).href
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll([offline,...['icon-192.png','icon-512.png','manifest.webmanifest'].map(path=>new URL(path,scope).href)]))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>(key.startsWith(cachePrefix)&&key!==cacheName)||(scope.pathname==='/'&&key==='rbx-public-v1')).map(key=>caches.delete(key)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',event=>{
  const request=event.request
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)||url.search||request.headers.has('authorization'))return
  if(request.mode==='navigate'){
    event.respondWith(fetch(request).catch(()=>caches.match(offline)))
    return
  }
  if(!/^(assets\/[^/]+\.(?:js|css|woff2?)|images\/[^/]+\.webp|icon-(?:192|512)\.png|manifest\.webmanifest)$/.test(url.pathname.slice(scope.pathname.length)))return
  event.respondWith(caches.open(cacheName).then(async cache=>{
    const hit=await cache.match(request)
    if(hit)return hit
    const response=await fetch(request)
    if(response.ok)event.waitUntil(cache.put(request,response.clone()))
    return response
  }))
})
