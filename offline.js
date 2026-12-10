'use strict';

function iniciarOffline() {
  const status = document.querySelector('#offline-status');
  const versao = status.dataset.versao;
  const indisponivel = status.textContent;

  if (location.protocol === 'file:') {
    status.textContent = 'Cópia local. A preparação do link para uso offline não se aplica.';
    return;
  }
  if (!isSecureContext || !('serviceWorker' in navigator)) return;

  const workers = navigator.serviceWorker;
  const entrada = new URL('./', location.href);
  const script = new URL('sw.js', entrada).href;
  if (location.href.split('#')[0] !== entrada.href &&
      location.href.split('#')[0] !== new URL('index.html', entrada).href) return;

  let consulta = 0;
  function verificar() {
    const tentativa = ++consulta;
    const controller = workers.controller;
    if (controller?.scriptURL !== script) {
      status.textContent = indisponivel;
      return;
    }

    const { port1, port2 } = new MessageChannel();
    function concluir(pronto) {
      port1.close();
      if (tentativa !== consulta || controller !== workers.controller) return;
      status.textContent = pronto
        ? 'Pronto para uso offline. Reabra este endereço no mesmo navegador e perfil.'
        : indisponivel;
    }
    const limite = setTimeout(() => concluir(false), 3000);
    port1.onmessage = evento => {
      clearTimeout(limite);
      concluir(evento.data?.pronto === true);
    };
    controller.postMessage({ tipo: 'verificar-offline', versao }, [port2]);
  }

  workers.addEventListener('controllerchange', verificar);
  for (const evento of ['pageshow', 'focus', 'online', 'offline']) window.addEventListener(evento, verificar);
  verificar();
  workers.register(script, { updateViaCache: 'none' }).catch(verificar);
}
