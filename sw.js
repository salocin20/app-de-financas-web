// Service worker do App de Finanças.
// Publicar na raiz do site, junto do index.html (não dentro de uma pasta):
// é ele que permite ao Android instalar o app e abrir a tela mesmo sem
// internet. Os dados em si ficam guardados pelo próprio app neste
// aparelho (a última cópia carregada) e sincronizam com o Supabase
// quando a conexão volta — aqui só guardamos a "casca" do app: a
// página, os ícones e as bibliotecas que ela carrega de fora, para a
// tela abrir offline em vez de mostrar erro do navegador.
var CACHE = "app-financas-v3";
var ARQUIVOS = ["./", "manifest.json", "favicon.png", "assets/icon-192.png", "assets/icon-512.png", "assets/apple-touch-icon.png"];
// Bibliotecas e fontes carregadas de fora: sem guardar, o app não
// abriria sem internet. Os dados (Supabase) nunca passam pelo cache.
var HOSTS_BIBLIOTECAS = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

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
  if(url.origin !== self.location.origin){
    if(HOSTS_BIBLIOTECAS.indexOf(url.hostname) === -1) return;
    // Biblioteca/fonte: cache primeiro (abre sem internet) e atualiza
    // por trás quando houver conexão.
    ev.respondWith(
      caches.match(req).then(function(hit){
        var rede = fetch(req).then(function(res){
          if(res && (res.ok || res.type === "opaque")){
            var copia = res.clone();
            caches.open(CACHE).then(function(c){ c.put(req, copia); });
          }
          return res;
        }).catch(function(){ return hit; });
        return hit || rede;
      })
    );
    return;
  }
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

// Aviso no celular quando vencer: quando o servidor de push estiver
// publicado (chave VAPID + função agendada no Supabase), é este trecho
// que mostra o aviso na tela mesmo com o app fechado, e o toque no
// aviso abre o app. Sem o servidor, ele simplesmente nunca é chamado.
self.addEventListener("push", function(ev){
  var dados = {};
  try { dados = ev.data ? ev.data.json() : {}; } catch(e){
    dados = { body: ev.data ? ev.data.text() : "" };
  }
  var titulo = dados.title || "Vencimento chegando";
  ev.waitUntil(self.registration.showNotification(titulo, {
    body: dados.body || "Uma fatura ou boleto está para vencer.",
    icon: "assets/icon-192.png",
    badge: "assets/icon-192.png",
    tag: "financas-vencimento",
    data: { url: dados.url || "./" }
  }));
});

self.addEventListener("notificationclick", function(ev){
  ev.notification.close();
  var destino = (ev.notification.data && ev.notification.data.url) || "./";
  ev.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true })
      .then(function(janelas){
        for(var i = 0; i < janelas.length; i++){
          if("focus" in janelas[i]) return janelas[i].focus();
        }
        return self.clients.openWindow(destino);
      })
  );
});
