// Service worker do App de Finanças.
// Publicar na raiz do site, junto do index.html (não dentro de uma pasta):
// é ele que permite ao Android instalar o app e abrir a tela mesmo sem
// internet. Os dados continuam vindo do Supabase — sem conexão, o app abre
// mas não carrega nem salva as finanças.
var CACHE = "app-financas-v1";
var ARQUIVOS = ["./", "favicon.png", "assets/icon-192.png", "assets/icon-512.png", "assets/apple-touch-icon.png"];

self.addEventListener("install", function(ev){
  ev.waitUntil(
    caches.open(CACHE).then(function(c){
      // Um arquivo faltando não pode impedir a instalação do app.
      return Promise.all(ARQUIVOS.map(function(u){
        return c.add(u).catch(function(){ return null; });
      }));
    }).then(function(){ return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function(ev){
  ev.waitUntil(
    caches.keys().then(function(keys){
      return Promise.all(keys.map(function(k){
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function(){ return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function(ev){
  var req = ev.request;
  if(req.method !== "GET") return;
  var url = new URL(req.url);
  // Supabase, fontes e CDN vão direto na rede, sem passar pelo cache.
  if(url.origin !== self.location.origin) return;
  // Rede primeiro: a versão nova do app aparece na hora em que é
  // publicada; o cache só entra se estiver sem internet.
  ev.respondWith(
    fetch(req).then(function(res){
      var copia = res.clone();
      caches.open(CACHE).then(function(c){ c.put(req, copia); });
      return res;
    }).catch(function(){
      return caches.match(req, { ignoreSearch: true }).then(function(hit){
        return hit || caches.match("./");
      });
    })
  );
});
