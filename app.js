'use strict';

const buscar = seletor => document.querySelector(seletor);
const formulario = buscar('#vistoria');
const empresa = formulario.elements.company;
const botaoAdicionar = buscar('#adicionar-slide');
const statusGeracao = buscar('#status');
const lista = buscar('#layers');
const editor = buscar('#layer-dialog');
const formLayer = buscar('#layer-form');
const { tipo, place, jpeg } = formLayer.elements;
const erroLayer = buscar('#erro-layer');
const salvarLayer = buscar('#salvar-layer');
const exclusao = buscar('#excluir-dialog');
const layers = [];
let proximoId = 1;
let selecionada;
let edicao;
let emArraste;
let excluirId;

function avisarAoSair(evento) {
  evento.preventDefault();
  evento.returnValue = true;
}

function acompanharRascunho() {
  const temRascunho = empresa.value || layers.length || (edicao && (tipo.value || place.value || jpeg.files.length || edicao.fotos.length));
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
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff ||
      bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) {
    throw new Error('Assinatura JPEG inválida.');
  }
  const imagem = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const foto = { bytes, largura: imagem.width, altura: imagem.height, nome: arquivo.name };
  imagem.close();
  return foto;
}

function montarPrevia(seletor) {
  const painel = buscar(seletor);
  painel.append(buscar('#modelo-previa').content.cloneNode(true));
  const slide = painel.firstElementChild;
  const textoTipo = slide.querySelector('.previa-tipo');
  const local = slide.querySelector('.previa-localizacao');
  const galeria = slide.querySelector('img');
  const semFoto = slide.querySelector('.previa-sem-foto');
  const total = slide.querySelector('.previa-total');
  let fotoAtual;

  return layer => {
    painel.hidden = !layer;
    const foto = layer?.fotos[0];
    if (foto !== fotoAtual) {
      if (fotoAtual) URL.revokeObjectURL(galeria.src);
      if (foto) galeria.src = URL.createObjectURL(new Blob([foto.bytes], { type: 'image/jpeg' }));
      else galeria.removeAttribute('src');
      fotoAtual = foto;
    }
    galeria.hidden = !foto;
    semFoto.hidden = !!foto;
    slide.dataset.tipo = layer?.tipo || '';
    textoTipo.textContent = rotulos[layer?.tipo] || 'Classificação';
    local.textContent = layer?.localizacao || 'Localização';
    total.textContent = totalFotos(layer?.fotos || []);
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

function renderizarLayers() {
  const linhas = document.createDocumentFragment();
  layers.forEach((layer, indice) => {
    const linha = document.createElement('li');
    linha.dataset.id = layer.id;
    const alca = document.createElement('span');
    alca.className = 'alca';
    alca.draggable = true;
    alca.setAttribute('aria-hidden', 'true');
    alca.textContent = '⠿';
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
    linha.append(alca, classificacao, botaoLayer('selecionar', layer.localizacao, indice), acoes);
    linhas.append(linha);
  });
  lista.replaceChildren(linhas);
  buscar('#layers-vazio').hidden = layers.length > 0;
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
  previaEdicao({ tipo: tipo.value, localizacao: place.value, fotos: edicao.fotos });
  buscar('#foto-atual').textContent = edicao.fotos[0]?.nome || '';
  acompanharRascunho();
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
  atualizarEdicao();
  editor.showModal();
}

function fecharEditor(id, acao) {
  editor.close();
  edicao = undefined;
  formLayer.reset();
  buscar('#foto-atual').textContent = '';
  previaEdicao(null);
  acompanharRascunho();
  focarLayer(id, acao);
}

formLayer.addEventListener('input', () => {
  if (!edicao) return;
  formLayer.querySelectorAll('[aria-invalid]').forEach(campo => campo.removeAttribute('aria-invalid'));
  erroLayer.textContent = '';
  atualizarEdicao();
});

jpeg.addEventListener('change', async () => {
  const arquivo = jpeg.files[0];
  if (!edicao || !arquivo) return;
  const leitura = lerFoto(arquivo);
  edicao.leitura = leitura;
  salvarLayer.setAttribute('aria-disabled', 'true');
  erroLayer.textContent = 'Lendo a foto…';
  const foto = await leitura.catch(() => null);
  if (edicao?.leitura !== leitura) return;
  edicao.leitura = null;
  jpeg.value = '';
  salvarLayer.removeAttribute('aria-disabled');
  if (foto) {
    edicao.fotos = [foto];
    jpeg.removeAttribute('aria-invalid');
    erroLayer.textContent = '';
  } else {
    indicarErro(jpeg, erroLayer, 'Não foi possível ler a foto. Selecione um arquivo JPEG válido.');
  }
  atualizarEdicao();
});

formLayer.addEventListener('submit', evento => {
  evento.preventDefault();
  if (!edicao || edicao.leitura) return;
  const localizacao = place.value.trim();
  if (!tipo.value) return indicarErro(tipo[0], erroLayer, 'Escolha a classificação.');
  if (!localizacao) return indicarErro(place, erroLayer, 'Informe a localização.');
  if (controleXml.test(localizacao)) return indicarErro(place, erroLayer, 'Remova caracteres de controle da localização.');
  if (!edicao.fotos.length) return indicarErro(jpeg, erroLayer, 'Selecione uma foto JPEG.');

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

lista.addEventListener('dragstart', evento => {
  const linha = evento.target.closest('li');
  if (!linha || !evento.target.matches('.alca')) return;
  emArraste = Number(linha.dataset.id);
  evento.dataTransfer.setData('text/plain', 'layer');
  evento.dataTransfer.effectAllowed = 'move';
});
lista.addEventListener('dragover', evento => {
  const linha = evento.target.closest('li');
  if (!emArraste || !linha) return;
  evento.preventDefault();
  evento.dataTransfer.dropEffect = 'move';
  lista.querySelector('.destino')?.classList.remove('destino');
  linha.classList.add('destino');
});
lista.addEventListener('dragleave', evento => {
  const linha = evento.target.closest('li');
  if (linha && !linha.contains(evento.relatedTarget)) linha.classList.remove('destino');
});
lista.addEventListener('drop', evento => {
  const linha = evento.target.closest('li');
  if (!emArraste || !linha) return;
  evento.preventDefault();
  const destino = layers.findIndex(layer => layer.id === Number(linha.dataset.id));
  linha.classList.remove('destino');
  moverLayer(emArraste, destino);
  emArraste = undefined;
});
lista.addEventListener('dragend', () => {
  lista.querySelector('.destino')?.classList.remove('destino');
  emArraste = undefined;
});
anterior.addEventListener('click', () => navegar(-1));
proxima.addEventListener('click', () => navegar(1));

empresa.addEventListener('input', () => {
  empresa.removeAttribute('aria-invalid');
  statusGeracao.textContent = '';
  acompanharRascunho();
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
