'use strict';

const buscar = seletor => document.querySelector(seletor);
const formulario = buscar('#vistoria');
const empresa = formulario.elements.company;
const botaoAdicionar = buscar('#adicionar-slide');
const statusGeracao = buscar('#status');
const lista = buscar('#layers');
const editor = buscar('#layer-dialog');
const formLayer = buscar('#layer-form');
const { tipo, place, fotos: seletorFotos } = formLayer.elements;
const listaFotos = buscar('#fotos-lista');
const contagemFotos = buscar('#fotos-contagem');
const statusFotos = buscar('#fotos-status');
const erroLayer = buscar('#erro-layer');
const salvarLayer = buscar('#salvar-layer');
const exclusao = buscar('#excluir-dialog');
const layers = [];
const limiteFotos = 14;
let proximoId = 1;
let selecionada;
let edicao;
let excluirId;

function avisarAoSair(evento) {
  evento.preventDefault();
  evento.returnValue = true;
}

function acompanharRascunho() {
  const temRascunho = empresa.value || layers.length || (edicao && (tipo.value || place.value || edicao.leitura || edicao.fotos.length));
  if (temRascunho) window.addEventListener('beforeunload', avisarAoSair);
  else window.removeEventListener('beforeunload', avisarAoSair);
}

function indicarErro(campo, status, mensagem) {
  campo.setAttribute('aria-invalid', 'true');
  status.textContent = mensagem;
  campo.focus();
}

// XML 1.0 não representa estes controles, não caracteres e substitutos isolados.
const controleXml = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u;

async function lerFoto(arquivo) {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte);
  if (!jpeg && !png) throw new Error('Formato incompatível.');
  const final = jpeg ? [0xff, 0xd9] : [0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130];
  if (!final.every((byte, i) => bytes.at(i - final.length) === byte)) throw new Error('Imagem incompleta.');
  // O navegador pode completar um scan interrompido com pixels cinza, mesmo com EOI válido.
  if (jpeg) window['jpeg-js'].decode(bytes, { tolerantDecoding: false, scanOnly: true });
  const formato = jpeg ? 'jpeg' : 'png';
  const blob = new Blob([bytes], { type: `image/${formato}` });
  const imagem = await createImageBitmap(blob);
  const foto = { bytes, blob, formato, largura: imagem.width, altura: imagem.height, nome: arquivo.name };
  imagem.close();
  return foto;
}

function montarPrevia(seletor) {
  const painel = buscar(seletor);
  painel.append(buscar('#modelo-previa').content.cloneNode(true));
  const slide = painel.firstElementChild;
  const legenda = painel.lastElementChild;
  const [tipoLegivel, localLegivel, totalLegivel] = legenda.children;
  const textoTipo = slide.querySelector('.previa-tipo');
  const local = slide.querySelector('.previa-localizacao');
  const galeria = slide.querySelector('.previa-fotos');
  const semFoto = slide.querySelector('.previa-sem-foto');
  const total = slide.querySelector('.previa-total');
  const imagens = new Map();
  let fotosAtuais;
  const ajustarLegenda = () => legenda.toggleAttribute('data-local-truncada', local.scrollWidth > local.clientWidth);
  new ResizeObserver(ajustarLegenda).observe(local);

  return layer => {
    painel.hidden = !layer;
    const fotos = layer?.fotos;
    if (fotos !== fotosAtuais) {
      const exibidas = new Set(fotos);
      for (const [foto, imagem] of imagens) {
        if (exibidas.has(foto)) continue;
        URL.revokeObjectURL(imagem.src);
        imagens.delete(foto);
      }
      galeria.replaceChildren(...(fotos || []).map(foto => {
        if (!imagens.has(foto)) {
          const imagem = document.createElement('img');
          imagem.alt = foto.nome;
          imagem.draggable = false;
          imagem.src = URL.createObjectURL(foto.blob);
          imagens.set(foto, imagem);
        }
        return imagens.get(foto);
      }));
      fotosAtuais = fotos;
    }
    semFoto.hidden = !!fotos?.length;
    slide.dataset.tipo = layer?.tipo || '';
    tipoLegivel.textContent = textoTipo.textContent = rotulos[layer?.tipo] || 'Classificação';
    localLegivel.textContent = local.textContent = layer?.localizacao || 'Localização';
    totalLegivel.textContent = total.textContent = totalFotos(layer?.fotos || []);
    ajustarLegenda();
    return imagens;
  };
}

const previaSalva = montarPrevia('#previa');
const previaEdicao = montarPrevia('#previa-edicao');
const posicao = buscar('#posicao');
const anterior = buscar('#anterior');
const proxima = buscar('#proxima');

function botaoLayer(acao, texto, indice, desabilitado = false) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'secundario';
  botao.dataset.acao = acao;
  botao.textContent = texto;
  const nomeAcao = acao === 'selecionar' ? `Ver layer: ${texto}` : `${texto} layer`;
  botao.setAttribute('aria-label', `${nomeAcao} (${indice + 1})`);
  botao.disabled = desabilitado;
  return botao;
}

function atualizarSelecao() {
  const indice = layers.findIndex(layer => layer.id === selecionada);
  for (const linha of lista.children) {
    const ativa = Number(linha.dataset.id) === selecionada;
    linha.querySelector('[data-acao="selecionar"]').setAttribute('aria-current', ativa ? 'true' : 'false');
  }
  previaSalva(layers[indice]);
  buscar('#previa-vazio').hidden = indice !== -1;
  buscar('#navegacao').hidden = indice === -1;
  posicao.textContent = indice === -1 ? '' : `Layer ${indice + 1} de ${layers.length}`;
  anterior.setAttribute('aria-disabled', String(indice <= 0));
  proxima.setAttribute('aria-disabled', String(indice >= layers.length - 1));
}

function criarAlca() {
  const alca = document.createElement('span');
  alca.className = 'alca';
  alca.draggable = true;
  alca.setAttribute('aria-hidden', 'true');
  alca.textContent = '⠿';
  return alca;
}

function renderizarLayers() {
  const linhas = document.createDocumentFragment();
  layers.forEach((layer, indice) => {
    const linha = document.createElement('li');
    linha.dataset.id = layer.id;
    const classificacao = document.createElement('p');
    classificacao.dataset.tipo = layer.tipo;
    classificacao.className = 'classificacao';
    classificacao.textContent = rotulos[layer.tipo];
    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    acoes.append(
      botaoLayer('editar', 'Editar', indice),
      botaoLayer('excluir', 'Excluir', indice),
      botaoLayer('subir', 'Subir', indice, indice === 0),
      botaoLayer('descer', 'Descer', indice, indice === layers.length - 1),
    );
    linha.append(criarAlca(), classificacao, botaoLayer('selecionar', layer.localizacao, indice), acoes);
    linhas.append(linha);
  });
  lista.replaceChildren(linhas);
  buscar('#layers-vazio').hidden = layers.length > 0;
  buscar('#ordem-ajuda').hidden = layers.length < 2;
  atualizarSelecao();
}

function focarLayer(id, acao) {
  const linha = lista.querySelector(`[data-id="${id}"]`);
  (linha?.querySelector(`[data-acao="${acao}"]:enabled`) || linha?.querySelector('[data-acao="selecionar"]') || botaoAdicionar).focus();
}

function navegar(passos) {
  const indice = layers.findIndex(layer => layer.id === selecionada) + passos;
  if (!layers[indice]) return;
  selecionada = layers[indice].id;
  atualizarSelecao();
}

function moverLayer(id, destino, acao = 'selecionar') {
  const origem = layers.findIndex(layer => layer.id === id);
  if (origem === -1 || origem === destino || destino < 0 || destino >= layers.length) return;
  const [layer] = layers.splice(origem, 1);
  layers.splice(destino, 0, layer);
  selecionada = id;
  renderizarLayers();
  focarLayer(id, acao);
  buscar('#ordem-status').textContent = `Layer movida para a posição ${destino + 1} de ${layers.length}.`;
}

function atualizarEdicao() {
  const imagens = previaEdicao({ tipo: tipo.value, localizacao: place.value, fotos: edicao.fotos });
  acompanharRascunho();
  return imagens;
}

function renderizarFotos() {
  const imagens = atualizarEdicao();
  listaFotos.replaceChildren(...edicao.fotos.map((foto, indice) => {
    const item = document.createElement('li');
    const miniatura = imagens.get(foto).cloneNode();
    miniatura.alt = '';
    const nome = document.createElement('span');
    nome.className = 'nome-foto';
    nome.textContent = foto.nome;
    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    for (const [acao, icone, passo] of [['Adiantar', '↑', -1], ['Atrasar', '↓', 1], ['Remover', '×', 0]]) {
      const destino = indice + passo;
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'secundario';
      botao.dataset.passo = passo;
      botao.textContent = icone;
      botao.setAttribute('aria-label', `${acao} foto ${indice + 1}: ${foto.nome}`);
      botao.disabled = destino < 0 || destino >= edicao.fotos.length;
      botao.addEventListener('click', () => {
        if (passo) return moverFoto(indice, destino, passo);
        edicao.fotos = edicao.fotos.filter((_, i) => i !== indice);
        seletorFotos.removeAttribute('aria-invalid');
        if (!edicao.leitura) erroLayer.textContent = '';
        renderizarFotos();
        statusFotos.textContent = `Foto removida da posição ${indice + 1}.`;
        seletorFotos.focus();
      });
      acoes.append(botao);
    }
    item.append(criarAlca(), miniatura, nome, acoes);
    return item;
  }));
  contagemFotos.textContent = `${edicao.fotos.length} de ${limiteFotos} fotos`;
}

function focarFoto(foto, passo) {
  const linha = listaFotos.children[edicao.fotos.indexOf(foto)];
  (linha.querySelector(`[data-passo="${passo}"]:enabled`) || linha.querySelector('button:enabled')).focus();
}

function moverFoto(origem, destino, passo) {
  if (!edicao || origem === destino) return;
  const fotos = [...edicao.fotos];
  const [foto] = fotos.splice(origem, 1);
  fotos.splice(destino, 0, foto);
  edicao.fotos = fotos;
  renderizarFotos();
  focarFoto(foto, passo);
  statusFotos.textContent = `Foto movida para a posição ${destino + 1} de ${fotos.length}.`;
}

function abrirEditor(layer) {
  edicao = { id: layer?.id, fotos: layer?.fotos || [], leitura: null };
  formLayer.reset();
  tipo.value = layer?.tipo || '';
  place.value = layer?.localizacao || '';
  formLayer.querySelectorAll('[aria-invalid]').forEach(campo => campo.removeAttribute('aria-invalid'));
  erroLayer.textContent = '';
  buscar('#layer-titulo').textContent = layer ? 'Editar layer' : 'Adicionar slide';
  salvarLayer.textContent = layer ? 'Salvar alterações' : 'Adicionar layer';
  salvarLayer.removeAttribute('aria-disabled');
  statusFotos.textContent = '';
  renderizarFotos();
  editor.showModal();
}

function fecharEditor(id, acao) {
  editor.close();
  edicao = undefined;
  formLayer.reset();
  listaFotos.replaceChildren();
  previaEdicao(null);
  acompanharRascunho();
  focarLayer(id, acao);
}

formLayer.addEventListener('input', evento => {
  if (!edicao || evento.target === seletorFotos) return;
  formLayer.querySelectorAll('[aria-invalid]').forEach(campo => campo.removeAttribute('aria-invalid'));
  if (!edicao.leitura) erroLayer.textContent = '';
  atualizarEdicao();
});

async function anexarLote(rascunho, arquivos) {
  if (edicao !== rascunho || !editor.open) return;
  const vagas = limiteFotos - rascunho.fotos.length;
  if (arquivos.length > vagas) {
    return indicarErro(seletorFotos, erroLayer, `Lote não anexado: ${vagas === 1 ? 'resta 1 vaga' : `restam ${vagas} vagas`} neste slide. Selecione menos arquivos ou adicione outro slide.`);
  }
  erroLayer.textContent = 'Lendo as fotos…';
  const fotos = [];
  for (const arquivo of arquivos) {
    try {
      fotos.push(await lerFoto(arquivo));
    } catch (erro) {
      if (edicao === rascunho && editor.open) {
        const motivo = erro instanceof RangeError || erro?.name === 'JpegResourceError'
          ? 'excedeu os recursos disponíveis para a leitura'
          : 'não é um JPEG ou PNG válido';
        indicarErro(seletorFotos, erroLayer, `Lote não anexado: “${arquivo.name}” ${motivo}. Selecione novamente sem esse arquivo.`);
      }
      return;
    }
    if (edicao !== rascunho || !editor.open) return;
  }
  const anteriores = rascunho.fotos;
  const ativo = document.activeElement;
  const foco = listaFotos.contains(ativo) && ativo.matches('button[data-passo]')
    ? anteriores[[...listaFotos.children].indexOf(ativo.closest('li'))]
    : undefined;
  rascunho.fotos = [...anteriores, ...fotos];
  try {
    renderizarFotos();
  } catch (erro) {
    rascunho.fotos = anteriores;
    renderizarFotos();
    throw erro;
  }
  seletorFotos.removeAttribute('aria-invalid');
  erroLayer.textContent = '';
  if (foco) focarFoto(foco, ativo.dataset.passo);
}

seletorFotos.addEventListener('change', async () => {
  const arquivos = [...seletorFotos.files];
  seletorFotos.value = '';
  if (!edicao || !arquivos.length) return;
  const rascunho = edicao;
  const leitura = Promise.resolve(rascunho.leitura).then(() => anexarLote(rascunho, arquivos)).catch(() => {
    if (edicao === rascunho && editor.open) erroLayer.textContent = 'Lote não anexado. Selecione novamente as fotos.';
  });
  rascunho.leitura = leitura;
  salvarLayer.setAttribute('aria-disabled', 'true');
  acompanharRascunho();
  try {
    await leitura;
  } finally {
    if (rascunho.leitura === leitura) {
      rascunho.leitura = null;
      if (edicao === rascunho && editor.open) {
        salvarLayer.removeAttribute('aria-disabled');
        acompanharRascunho();
      }
    }
  }
});

formLayer.addEventListener('submit', evento => {
  evento.preventDefault();
  if (!edicao || edicao.leitura) return;
  const localizacao = place.value.trim();
  if (!tipo.value) return indicarErro(tipo[0], erroLayer, 'Escolha a classificação.');
  if (!localizacao) return indicarErro(place, erroLayer, 'Informe a localização.');
  if (controleXml.test(localizacao)) return indicarErro(place, erroLayer, 'Remova caracteres de controle da localização.');
  if (!edicao.fotos.length) return indicarErro(seletorFotos, erroLayer, 'Selecione pelo menos uma foto JPEG ou PNG.');

  const id = edicao.id ?? proximoId++;
  const layer = { id, tipo: tipo.value, localizacao, fotos: edicao.fotos };
  const indice = layers.findIndex(atual => atual.id === id);
  if (indice === -1) layers.push(layer);
  else layers[indice] = layer;
  selecionada = id;
  statusGeracao.textContent = '';
  renderizarLayers();
  fecharEditor(id, indice === -1 ? 'selecionar' : 'editar');
  buscar('#ordem-status').textContent = indice === -1 ? 'Layer adicionada.' : 'Alterações salvas.';
});

botaoAdicionar.addEventListener('click', () => abrirEditor());
function cancelarEdicao() { fecharEditor(edicao.id, 'editar'); }
buscar('#cancelar-layer').addEventListener('click', cancelarEdicao);
editor.addEventListener('cancel', evento => {
  evento.preventDefault();
  cancelarEdicao();
});

lista.addEventListener('click', evento => {
  const botao = evento.target.closest('[data-acao]');
  if (!botao) return;
  const id = Number(botao.closest('li').dataset.id);
  const indice = layers.findIndex(layer => layer.id === id);
  const acao = botao.dataset.acao;
  if (acao === 'selecionar') {
    selecionada = id;
    atualizarSelecao();
  } else if (acao === 'editar') abrirEditor(layers[indice]);
  else if (acao === 'excluir') {
    excluirId = id;
    exclusao.showModal();
  } else moverLayer(id, indice + (acao === 'subir' ? -1 : 1), acao);
});

function fecharExclusao() {
  exclusao.close();
  excluirId = undefined;
}

buscar('#cancelar-exclusao').addEventListener('click', fecharExclusao);
exclusao.addEventListener('cancel', evento => {
  evento.preventDefault();
  fecharExclusao();
});
buscar('#confirmar-exclusao').addEventListener('click', () => {
  const indice = layers.findIndex(layer => layer.id === excluirId);
  const [removida] = layers.splice(indice, 1);
  const vizinha = layers[indice] || layers[indice - 1];
  if (selecionada === removida.id) selecionada = vizinha?.id;
  fecharExclusao();
  renderizarLayers();
  focarLayer(vizinha?.id, 'selecionar');
  buscar('#ordem-status').textContent = 'Layer excluída.';
  acompanharRascunho();
});

function habilitarArraste(listaOrdenavel, mover) {
  let origem = null;
  const limpar = () => listaOrdenavel.querySelector('.destino')?.classList.remove('destino');
  listaOrdenavel.addEventListener('dragstart', evento => {
    if (!evento.target.matches('.alca')) return;
    origem = evento.target.closest('li');
    evento.dataTransfer.setData('text/plain', 'ordenar');
    evento.dataTransfer.effectAllowed = 'move';
  });
  listaOrdenavel.addEventListener('dragover', evento => {
    const linha = evento.target.closest('li');
    if (!listaOrdenavel.contains(origem) || !linha) return;
    evento.preventDefault();
    evento.dataTransfer.dropEffect = 'move';
    limpar();
    if (linha !== origem) linha.classList.add('destino');
  });
  listaOrdenavel.addEventListener('dragleave', evento => {
    const linha = evento.target.closest('li');
    if (linha && !linha.contains(evento.relatedTarget)) linha.classList.remove('destino');
  });
  listaOrdenavel.addEventListener('drop', evento => {
    const linha = evento.target.closest('li');
    if (!listaOrdenavel.contains(origem) || !linha) return;
    evento.preventDefault();
    const linhas = [...listaOrdenavel.children];
    const de = linhas.indexOf(origem);
    origem = null;
    limpar();
    mover(de, linhas.indexOf(linha));
  });
  listaOrdenavel.addEventListener('dragend', () => { origem = null; limpar(); });
}

habilitarArraste(lista, (origem, destino) => moverLayer(layers[origem].id, destino));
habilitarArraste(listaFotos, moverFoto);
anterior.addEventListener('click', () => navegar(-1));
proxima.addEventListener('click', () => navegar(1));

empresa.addEventListener('input', () => {
  empresa.removeAttribute('aria-invalid');
  statusGeracao.textContent = '';
  acompanharRascunho();
});

window.addEventListener('pagehide', () => {
  listaFotos.replaceChildren();
  previaEdicao(null);
  previaSalva(null);
});

window.addEventListener('pageshow', evento => {
  if (!evento.persisted) return;
  if (editor.open) fecharEditor();
  if (exclusao.open) fecharExclusao();
  formulario.reset();
  empresa.removeAttribute('aria-invalid');
  layers.length = 0;
  selecionada = undefined;
  buscar('#ordem-status').textContent = '';
  statusGeracao.textContent = '';
  renderizarLayers();
  acompanharRascunho();
});

function baixarPowerPoint(arquivo) {
  const link = document.createElement('a');
  const endereco = URL.createObjectURL(arquivo);
  link.href = endereco;
  link.download = 'alojamentos.pptx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(endereco), 1000);
}

formulario.addEventListener('submit', evento => {
  evento.preventDefault();
  const dataDoClique = new Date();
  const nome = empresa.value.trim();
  if (!nome) return indicarErro(empresa, statusGeracao, 'Informe a empresa.');
  if (controleXml.test(nome)) return indicarErro(empresa, statusGeracao, 'Remova caracteres de controle do nome da empresa.');
  if (!layers.length) {
    statusGeracao.textContent = 'Adicione pelo menos uma layer.';
    botaoAdicionar.focus();
    return;
  }
  try {
    baixarPowerPoint(montarPowerPoint(nome, dataDoClique, layers));
    statusGeracao.textContent = 'PowerPoint gerado. Confira o download no navegador.';
  } catch {
    statusGeracao.textContent = 'Não foi possível gerar o PowerPoint. Confira se os arquivos da página estão disponíveis.';
  }
});

renderizarLayers();
iniciarOffline();
buscar('#shell-status').hidden = true;
buscar('#offline-status').hidden = false;
formulario.hidden = false;
