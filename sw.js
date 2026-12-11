'use strict';

// Recalcule o token e as integridades com sync-shell.mjs ao alterar arquivos do shell.
const VERSAO = 'ae25be6dca07852df818fc01e281dce14847762599b2d96591b0ea907183fbe2';
const ARQUIVOS = {
  'index.html': 'sha256-WyayQ/Z67XuieVJgDBqZZzfF3RMrMPiPC3fmC+donmc=',
  'styles.css': 'sha256-mD30hupGi4IMI+xkBA3ZMqF1J4Cmd1krzuVPsX5CH5w=',
  'vendor/fflate-0.8.2.umd.js': 'sha256-w7NPLp9edNTX1k4BysegwBlUxsQGQU1CGFx7U9aHXd8=',
  'vendor/jpeg-js-0.4.4.js': 'sha256-cVFkkhgWVSUoADIZ/zFnnPV6zC7/WMFM7w46UpxJupU=',
  'template/modelo.js': 'sha256-tAR1vd8Q4LUvdfMIBwrrMtNDzY8tMT+O/nWrryxSCg4=',
  'pptx.js': 'sha256-yp5n3nmchvA9p9sp5dsUX1qM7oIS3rbResRWm6S6O2M=',
  'offline.js': 'sha256-p/v8PBUk+v2g9EP1ehaVaH2z2I5mOWppbv0Feo81t9Q=',
  'app.js': 'sha256-3OSVMC9ASVdFMxc6gbuaX8wFdkFOyNIz5kaknqnJAIU=',
};
const escopo = self.registration.scope;
const prefixo = `fotos-alojamento:${escopo}:`;
const cacheNome = prefixo + VERSAO;
const estaticos = new Map(Object.entries(ARQUIVOS).map(([caminho, integridade]) => [
  new URL(caminho, escopo).href, integridade,
]));
const entrada = new URL('index.html', escopo).href;
const consultar = url => caches.match(url, { cacheName: cacheNome });

async function completo() {
  const respostas = await Promise.all([...estaticos.keys()].map(consultar));
  return respostas.every(resposta => resposta?.ok);
}

let preparacao;
function preparar() {
  // addAll é atômico e rejeita bytes divergentes, inclusive durante um deploy parcial.
  preparacao ??= (async () => {
    const cache = await caches.open(cacheNome);
    await cache.addAll([...estaticos].map(([url, integrity]) => new Request(url, {
      integrity, cache: 'reload', credentials: 'same-origin', redirect: 'error',
    })));
  })().finally(() => { preparacao = undefined; });
  return preparacao;
}

self.addEventListener('install', evento => evento.waitUntil(preparar()));
self.addEventListener('activate', evento => evento.waitUntil((async () => {
  // Só o ciclo natural pode ativar a versão nova; nenhuma aba é recarregada.
  const antigos = (await caches.keys()).filter(nome => nome.startsWith(prefixo) && nome !== cacheNome);
  await Promise.all(antigos.map(nome => caches.delete(nome)));
  await self.clients.claim();
})()));

self.addEventListener('message', evento => {
  const porta = evento.ports[0];
  if (evento.data?.tipo !== 'verificar-offline' || !porta) return;
  evento.waitUntil((async () => {
    const pronto = evento.data.versao === VERSAO && await completo().catch(() => false);
    porta.postMessage({ pronto });
  })());
});

async function navegar() {
  try {
    if (!await completo()) await preparar();
  } catch {
    // O HTML antigo, quando ainda presente, exibe a instrução de reconexão.
  }
  return await consultar(entrada).catch(() => undefined) ?? new Response(
    'Uso offline indisponível. Reconecte-se à internet, feche esta aba e reabra o mesmo endereço.',
    { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
  );
}

self.addEventListener('fetch', evento => {
  const { method, mode, url } = evento.request;
  if (method !== 'GET') return;
  if (mode === 'navigate') {
    if (url === escopo || url === entrada) evento.respondWith(navegar());
    return;
  }
  // Nunca completa uma versão com um recurso avulso da rede ou outro cache.
  if (estaticos.has(url)) evento.respondWith(consultar(url).then(resposta => resposta ?? Response.error()));
});
