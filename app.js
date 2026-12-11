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
const adicionarFoto = buscar('#adicionar-foto');
const adicionarComentario = buscar('#adicionar-comentario');
const editorComentario = buscar('#editor-comentario');
const textoComentario = buscar('#comentario-texto');
textoComentario.style.tabSize = `${tabulacaoComentarioEm}em`;
const tamanhoComentario = buscar('#comentario-fonte');
const statusComentario = buscar('#comentario-status');
const confirmarComentario = buscar('#confirmar-comentario');
const diminuirQuadros = buscar('#diminuir-quadros');
const aumentarQuadros = buscar('#aumentar-quadros');
const larguraComentario = buscar('#comentario-largura');
const statusLargura = buscar('#comentario-largura-status');
const botoesAlinhamento = [...buscar('#comentario-alinhamento').children];
const exclusao = buscar('#excluir-dialog');
const layers = [];
let proximoId = 1;
let selecionada;
let edicao;
let comentario;
let excluirId;

function avisarAoSair(evento) {
  evento.preventDefault();
  evento.returnValue = true;
}

function acompanharRascunho() {
  const temRascunho = empresa.value || layers.length || comentario?.texto || (edicao && (tipo.value || place.value || edicao.leitura || edicao.itens.length));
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

function ordemGrade(itens) {
  return itens.toSorted((a, b) => a.pos - b.pos);
}

const rotuloLargura = largura => `${largura} ${largura === 1 ? 'quadro' : 'quadros'}`;
const lugarNaGrade = pos => `linha ${Math.floor(pos / colunasGrade) + 1}, quadro ${pos % colunasGrade + 1}`;
const acaoMover = '[data-acao="mover-item"]';

function vagasGrade(itens) {
  const ocupadas = new Set();
  for (const { pos, largura } of itens) {
    for (let i = 0; i < largura; i++) ocupadas.add(pos + i);
  }
  return Array.from({ length: limiteQuadros }, (_, pos) => pos).filter(pos => !ocupadas.has(pos));
}

function posicionarNaPrevia(elemento, pos, largura) {
  const { x, y, cx, cy } = retanguloQuadro(pos, largura);
  elemento.classList.add('previa-quadro');
  elemento.dataset.pos = pos;
  elemento.dataset.largura = largura;
  elemento.style.left = `${x / larguraSlide * 100}%`;
  elemento.style.top = `${y / alturaSlide * 100}%`;
  elemento.style.width = `${cx / larguraSlide * 100}%`;
  elemento.style.height = `${cy / alturaSlide * 100}%`;
  return elemento;
}

function comentarioNaPrevia(item, emEdicao, invalido) {
  const caixa = document.createElement('div');
  caixa.className = 'previa-comentario';
  caixa.dataset.tipo = 'comentario';
  caixa.style.fontFamily = `${fonteComentario}, sans-serif`;
  caixa.style.fontSize = `${item.fonte * emuPorPonto / larguraSlide * 100}cqw`;
  caixa.style.padding = `${margemComentarioPt * emuPorPonto / larguraSlide * 100}cqw`;
  caixa.style.lineHeight = entrelinhaComentario;
  caixa.style.textAlign = item.alinhamento;
  caixa.style.tabSize = `${tabulacaoComentarioEm}em`;
  caixa.toggleAttribute('data-rascunho', emEdicao);
  caixa.toggleAttribute('data-invalido', invalido);
  if (invalido) {
    caixa.tabIndex = 0;
    caixa.setAttribute('role', 'region');
    caixa.setAttribute('aria-label', 'Prévia do comentário não confirmado');
    caixa.setAttribute('aria-describedby', statusComentario.id);
    caixa.textContent = item.texto;
    return caixa;
  }
  for (const linhas of comporComentario(item) || []) {
    const paragrafo = document.createElement('p');
    linhas.forEach((linha, i) => {
      const trecho = document.createElement('span');
      trecho.toggleAttribute('data-quebra', item.alinhamento === 'justify' && i < linhas.length - 1);
      // O PowerPoint preserva os espaços finais no texto, mas não os usa no alinhamento.
      const visivel = linha.replace(/ +$/, '');
      trecho.append(visivel);
      if (visivel.length < linha.length) {
        const espacosFinais = document.createElement('span');
        espacosFinais.hidden = true;
        espacosFinais.textContent = linha.slice(visivel.length);
        trecho.append(espacosFinais);
      }
      paragrafo.append(trecho);
    });
    caixa.append(paragrafo);
  }
  return caixa;
}

function montarPrevia(seletor, guias = false) {
  const painel = buscar(seletor);
  painel.append(buscar('#modelo-previa').content.cloneNode(true));
  const slide = painel.firstElementChild;
  const legenda = painel.lastElementChild;
  const [tipoLegivel, localLegivel, totalLegivel] = legenda.children;
  const textoTipo = slide.querySelector('.previa-tipo');
  const local = slide.querySelector('.previa-localizacao');
  const galeria = slide.querySelector('.previa-fotos');
  const total = slide.querySelector('.previa-total');
  const imagens = new Map();
  let itensAtuais, rascunhoAtual;
  const ajustarLegenda = () => legenda.toggleAttribute('data-local-truncada', local.scrollWidth > local.clientWidth);
  new ResizeObserver(ajustarLegenda).observe(local);

  return (layer, rascunho, invalido = false) => {
    painel.hidden = !layer;
    const itens = layer?.itens;
    if (itens !== itensAtuais || rascunho || rascunhoAtual) {
      const exibidos = (itens || []).filter(item => !rascunho || item.pos !== rascunho.pos);
      if (rascunho?.texto.trim()) exibidos.push(rascunho);
      const exibidas = new Set(fotosDaGrade(exibidos).map(item => item.foto));
      for (const [foto, imagem] of imagens) {
        if (exibidas.has(foto)) continue;
        URL.revokeObjectURL(imagem.src);
        imagens.delete(foto);
      }
      const quadros = ordemGrade(exibidos).map(item => {
        const { foto, pos, largura } = item;
        if (item.tipo === 'comentario') {
          return posicionarNaPrevia(comentarioNaPrevia(item, item === rascunho, item === rascunho && invalido), pos, largura);
        }
        if (!imagens.has(foto)) {
          const imagem = document.createElement('img');
          imagem.alt = foto.nome;
          imagem.draggable = false;
          imagem.dataset.tipo = 'foto';
          imagem.src = URL.createObjectURL(foto.blob);
          imagens.set(foto, imagem);
        }
        return posicionarNaPrevia(imagens.get(foto), pos, largura);
      });
      if (guias && layer) for (const pos of vagasGrade(exibidos)) {
        const vaga = document.createElement('span');
        vaga.className = 'previa-vaga';
        vaga.dataset.tipo = 'vaga';
        vaga.setAttribute('aria-hidden', 'true');
        vaga.textContent = pos % colunasGrade + 1;
        quadros.push(posicionarNaPrevia(vaga, pos, 1));
      }
      galeria.replaceChildren(...quadros);
      itensAtuais = itens;
      rascunhoAtual = rascunho;
    }
    slide.dataset.tipo = layer?.tipo || '';
    tipoLegivel.textContent = textoTipo.textContent = rotulos[layer?.tipo] || 'Classificação';
    localLegivel.textContent = local.textContent = layer?.localizacao || 'Localização';
    totalLegivel.textContent = total.textContent = totalFotos(itens || []);
    ajustarLegenda();
    return imagens;
  };
}

const previaSalva = montarPrevia('#previa');
const previaEdicao = montarPrevia('#previa-edicao', true);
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

function atualizarAcoesEditor() {
  adicionarFoto.disabled = !!comentario;
  seletorFotos.disabled = !!comentario;
  adicionarComentario.disabled = !!comentario || !!edicao.leitura || !vagasGrade(edicao.itens).length;
  listaFotos.inert = !!comentario;
  for (const botao of listaFotos.querySelectorAll(`[data-acao="editar-comentario"], ${acaoMover}`)) {
    botao.setAttribute('aria-disabled', String(!!edicao.leitura));
  }
  if (edicao.leitura) fecharMovimento();
  if (comentario || edicao.leitura) salvarLayer.setAttribute('aria-disabled', 'true');
  else salvarLayer.removeAttribute('aria-disabled');
}

function atualizarEdicao() {
  const { itens } = edicao;
  const contagem = `${limiteQuadros - vagasGrade(itens).length} de ${limiteQuadros} quadros ocupados · ${totalFotos(itens)}`;
  if (contagemFotos.textContent !== contagem) contagemFotos.textContent = contagem;
  const imagens = previaEdicao({ tipo: tipo.value, localizacao: place.value, itens }, comentario, confirmarComentario.disabled);
  acompanharRascunho();
  return imagens;
}

function botaoItem(rotulo, texto) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = 'secundario';
  botao.textContent = texto;
  botao.setAttribute('aria-label', rotulo);
  return botao;
}

function planoMovimento(item, pos) {
  if (!Number.isInteger(pos) || pos < 0 || pos >= limiteQuadros || pos === item.pos ||
      pos % colunasGrade + item.largura > colunasGrade) return;
  const fim = pos + item.largura;
  const deslocados = edicao.itens.filter(outro => outro !== item && outro.pos < fim && outro.pos + outro.largura > pos);
  // Só o trecho da origem que o bloco deixou livre pode receber os itens deslocados.
  let vaga = pos < item.pos ? Math.max(item.pos, fim) : item.pos;
  const limite = pos > item.pos ? Math.min(item.pos + item.largura, pos) : item.pos + item.largura;
  const posicoes = new Map([[item, pos]]);
  for (const outro of deslocados) {
    if (outro.pos < pos || outro.pos + outro.largura > fim || vaga + outro.largura > limite) return;
    posicoes.set(outro, vaga);
    vaga += outro.largura;
  }
  for (const [movido, destino] of posicoes) {
    if (movido.tipo === 'comentario' && !comporComentario({ ...movido, pos: destino })) return;
  }
  return posicoes;
}

function fecharMovimento() {
  const aberto = listaFotos.querySelector(`${acaoMover}[aria-expanded="true"]`);
  if (!aberto) return;
  const painel = aberto.closest('li').querySelector('.movimento-item');
  if (painel.contains(document.activeElement)) aberto.focus();
  painel.remove();
  aberto.setAttribute('aria-expanded', 'false');
}

function abrirMovimento(item, linha, botao) {
  if (edicao.leitura || comentario) return;
  const jaAberto = botao.getAttribute('aria-expanded') === 'true';
  fecharMovimento();
  if (jaAberto) return;
  const destinos = document.createElement('select');
  destinos.dataset.acao = 'destino-item';
  destinos.setAttribute('aria-label', 'Posição de destino');
  destinos.add(new Option('Escolher posição', ''));
  for (let pos = 0; pos < limiteQuadros; pos++) {
    const plano = planoMovimento(item, pos);
    if (plano) destinos.add(new Option(`${lugarNaGrade(pos)}${plano.size > 1 ? ' · trocar' : ''}`, pos));
  }
  if (destinos.options.length === 1) {
    statusFotos.textContent = 'Nenhuma posição disponível para este item.';
    return;
  }
  const mover = botaoItem('Confirmar movimento', 'Mover');
  mover.dataset.acao = 'confirmar-movimento';
  mover.disabled = true;
  destinos.addEventListener('change', () => { mover.disabled = destinos.value === ''; });
  mover.addEventListener('click', () => {
    if (edicao.leitura || comentario || !edicao.itens.includes(item) || destinos.value === '') return;
    const pos = Number(destinos.value);
    const plano = planoMovimento(item, pos);
    if (!plano) return;
    edicao.itens = ordemGrade(edicao.itens.map(atual => plano.has(atual) ? { ...atual, pos: plano.get(atual) } : atual));
    renderizarItens();
    statusFotos.textContent = `${item.tipo === 'foto' ? 'Foto movida' : 'Comentário movido'} para ${lugarNaGrade(pos)}.`;
    focarItem(pos, acaoMover);
  });
  const painel = document.createElement('div');
  painel.className = 'acoes movimento-item';
  painel.append(destinos, mover);
  linha.append(painel);
  botao.setAttribute('aria-expanded', 'true');
  destinos.focus();
}

function renderizarItens() {
  const imagens = atualizarEdicao();
  const fotos = fotosDaGrade(edicao.itens);
  listaFotos.replaceChildren(...edicao.itens.map(item => {
    const linha = document.createElement('li');
    linha.dataset.pos = item.pos;
    linha.dataset.tipo = item.tipo;
    const nome = document.createElement('span');
    nome.className = 'nome-foto';
    const lugar = document.createElement('span');
    lugar.className = 'posicao-item';
    const lugarCompleto = lugarNaGrade(item.pos);
    lugar.textContent = item.largura > 1 ? `${lugarCompleto} · ${rotuloLargura(item.largura)}` : lugarCompleto;
    const descricao = document.createElement('div');
    descricao.className = 'nome-item';
    descricao.append(nome, lugar);
    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    let rotulo;
    if (item.tipo === 'foto') {
      const { foto } = item;
      const indice = fotos.indexOf(item);
      const miniatura = document.createElement('img');
      miniatura.src = imagens.get(foto).src;
      miniatura.alt = '';
      miniatura.draggable = false;
      nome.textContent = foto.nome;
      rotulo = `foto ${indice + 1}: ${foto.nome}`;
      for (const [acao, icone, passo] of [['Adiantar', '↑', -1], ['Atrasar', '↓', 1]]) {
        const destino = fotos[indice + passo];
        const botao = botaoItem(`${acao} ${rotulo}`, icone);
        botao.dataset.passo = passo;
        botao.disabled = !destino;
        botao.addEventListener('click', () => moverFoto(item.pos, destino.pos, passo));
        acoes.append(botao);
      }
      linha.append(criarAlca(), miniatura);
    } else {
      nome.textContent = `Comentário: ${item.texto.trim()}`;
      rotulo = `comentário, ${lugarCompleto}`;
      const editar = botaoItem(`Editar ${rotulo}`, 'Editar');
      editar.dataset.acao = 'editar-comentario';
      editar.addEventListener('click', () => abrirComentario(item));
      acoes.append(editar);
    }
    const remover = botaoItem(`Remover ${rotulo}`, '×');
    remover.dataset.passo = '0';
    remover.addEventListener('click', () => {
      edicao.itens = edicao.itens.filter(atual => atual !== item);
      adicionarFoto.removeAttribute('aria-invalid');
      if (!edicao.leitura) erroLayer.textContent = '';
      renderizarItens();
      statusFotos.textContent = `${item.tipo === 'foto' ? 'Foto removida' : 'Comentário removido'}: ${lugarCompleto}.`;
      (item.tipo === 'foto' || adicionarComentario.disabled ? adicionarFoto : adicionarComentario).focus();
    });
    const mover = botaoItem(`Mover para outra posição: ${rotulo}`, 'Mover para');
    mover.dataset.acao = 'mover-item';
    mover.setAttribute('aria-expanded', 'false');
    mover.addEventListener('click', () => abrirMovimento(item, linha, mover));
    acoes.append(mover, remover);
    linha.append(descricao, acoes);
    return linha;
  }));
  atualizarAcoesEditor();
}

function focarItem(pos, seletor) {
  const linha = listaFotos.querySelector(`[data-pos="${pos}"]`);
  (linha?.querySelector(`${seletor}:enabled`) || linha?.querySelector('button:enabled') || adicionarFoto).focus();
}

function moverFoto(origem, destino, passo) {
  if (!edicao || comentario || origem === destino) return;
  const fotos = fotosDaGrade(edicao.itens);
  const de = fotos.findIndex(foto => foto.pos === origem);
  const para = fotos.findIndex(foto => foto.pos === destino);
  if (de < 0 || para < 0) return;
  const movidas = [...fotos];
  movidas.splice(para, 0, ...movidas.splice(de, 1));
  // Reordene só as posições que já têm foto; comentários e vagas não se movem.
  edicao.itens = edicao.itens.map(item => item.tipo === 'foto' ? { ...movidas.shift(), pos: item.pos } : item);
  renderizarItens();
  focarItem(destino, `[data-passo="${passo}"]`);
  statusFotos.textContent = `Foto movida para a posição ${para + 1} de ${fotos.length}.`;
}

function bloqueioDaLargura({ pos, largura }) {
  if (pos % colunasGrade + largura >= colunasGrade) return 'Limite: borda direita da linha.';
  const proximo = pos + largura;
  if (edicao.itens.some(item => item.pos !== pos && item.pos <= proximo && proximo < item.pos + item.largura)) {
    return 'Limite: o quadro à direita está ocupado.';
  }
  return '';
}

function atualizarComentario() {
  comentario.texto = textoComentario.value;
  const fonteValida = tamanhoComentario.validity.valid;
  if (fonteValida) comentario.fonte = tamanhoComentario.valueAsNumber;
  const xmlInvalido = controleXml.test(comentario.texto);
  const vazio = !comentario.texto.trim();
  const estouro = fonteValida && !xmlInvalido && !vazio && !comporComentario(comentario);
  statusComentario.textContent = xmlInvalido ? 'Remova caracteres de controle do comentário.'
    : !fonteValida ? 'Digite um número inteiro de 1 a 96.'
    : estouro ? 'O texto não cabe. Encurte o texto, reduza a fonte ou aumente os quadros.'
    : vazio ? 'Digite um comentário para inseri-lo na grade.'
    : 'O texto cabe no espaço do comentário.';
  statusComentario.toggleAttribute('data-erro', xmlInvalido || !fonteValida || estouro);
  textoComentario.setAttribute('aria-invalid', String(xmlInvalido || estouro));
  tamanhoComentario.setAttribute('aria-invalid', String(!fonteValida));
  confirmarComentario.disabled = xmlInvalido || vazio || !fonteValida || estouro;
  const limite = bloqueioDaLargura(comentario);
  const largura = rotuloLargura(comentario.largura);
  if (larguraComentario.textContent !== largura) larguraComentario.textContent = largura;
  if (statusLargura.textContent !== limite) statusLargura.textContent = limite;
  diminuirQuadros.setAttribute('aria-disabled', String(comentario.largura === 1));
  aumentarQuadros.setAttribute('aria-disabled', String(!!limite));
  for (const botao of botoesAlinhamento) botao.setAttribute('aria-pressed', String(botao.dataset.alinhamento === comentario.alinhamento));
  atualizarEdicao();
}

function abrirComentario(item) {
  if (!edicao || edicao.leitura || comentario) return;
  const pos = item?.pos ?? vagasGrade(edicao.itens)[0];
  if (pos === undefined) return;
  fecharMovimento();
  comentario = item ? { ...item } : { pos, largura: 1, tipo: 'comentario', texto: '', fonte: 12, alinhamento: 'left' };
  textoComentario.value = comentario.texto;
  tamanhoComentario.value = comentario.fonte;
  buscar('#comentario-titulo').textContent = item ? 'Editar comentário' : 'Novo comentário';
  confirmarComentario.textContent = item ? 'Salvar comentário' : 'Inserir comentário';
  editorComentario.hidden = false;
  atualizarComentario();
  atualizarAcoesEditor();
  textoComentario.focus();
}

function encerrarComentario(salvar) {
  if (!comentario || (salvar && confirmarComentario.disabled)) return;
  const { pos } = comentario;
  const existente = edicao.itens.some(item => item.pos === pos);
  if (salvar) {
    edicao.itens = ordemGrade([...edicao.itens.filter(item => item.pos !== pos), comentario]);
    erroLayer.textContent = '';
    adicionarComentario.removeAttribute('aria-invalid');
  }
  comentario = undefined;
  textoComentario.value = '';
  editorComentario.hidden = true;
  renderizarItens();
  if (salvar || existente) focarItem(pos, '[data-acao="editar-comentario"]');
  else adicionarComentario.focus();
}

adicionarFoto.addEventListener('click', () => seletorFotos.click());
adicionarComentario.addEventListener('click', () => abrirComentario());
confirmarComentario.addEventListener('click', () => encerrarComentario(true));
buscar('#cancelar-comentario').addEventListener('click', () => encerrarComentario(false));
for (const [botao, passo] of [[diminuirQuadros, -1], [aumentarQuadros, 1]]) botao.addEventListener('click', () => {
  if (!comentario || botao.getAttribute('aria-disabled') === 'true') return;
  comentario.largura += passo;
  atualizarComentario();
});
for (const botao of botoesAlinhamento) botao.addEventListener('click', () => {
  comentario.alinhamento = botao.dataset.alinhamento;
  atualizarComentario();
});
tamanhoComentario.addEventListener('wheel', evento => {
  if (!comentario || document.activeElement !== tamanhoComentario || !evento.deltaY || evento.ctrlKey) return;
  evento.preventDefault();
  tamanhoComentario.value = comentario.fonte;
  if (evento.deltaY < 0) tamanhoComentario.stepUp();
  else tamanhoComentario.stepDown();
  atualizarComentario();
}, { passive: false });

function abrirEditor(layer) {
  edicao = { id: layer?.id, itens: layer?.itens || [], leitura: null };
  formLayer.reset();
  tipo.value = layer?.tipo || '';
  place.value = layer?.localizacao || '';
  formLayer.querySelectorAll('[aria-invalid]').forEach(campo => campo.removeAttribute('aria-invalid'));
  erroLayer.textContent = '';
  buscar('#layer-titulo').textContent = layer ? 'Editar layer' : 'Adicionar slide';
  salvarLayer.textContent = layer ? 'Salvar alterações' : 'Adicionar layer';
  statusFotos.textContent = '';
  renderizarItens();
  editor.showModal();
}

function fecharEditor(id, acao) {
  editor.close();
  edicao = undefined;
  comentario = undefined;
  editorComentario.hidden = true;
  statusComentario.textContent = '';
  formLayer.reset();
  listaFotos.replaceChildren();
  previaEdicao(null);
  acompanharRascunho();
  focarLayer(id, acao);
}

formLayer.addEventListener('input', evento => {
  if (!edicao || evento.target === seletorFotos || evento.target.matches('[data-acao="destino-item"]')) return;
  if (evento.target === textoComentario || evento.target === tamanhoComentario) {
    if (comentario) atualizarComentario();
    return;
  }
  formLayer.querySelectorAll('[aria-invalid]').forEach(campo => campo.removeAttribute('aria-invalid'));
  if (!edicao.leitura) erroLayer.textContent = '';
  if (comentario) atualizarComentario();
  else atualizarEdicao();
});

async function anexarLote(rascunho, arquivos) {
  if (edicao !== rascunho || !editor.open) return;
  const vagas = vagasGrade(rascunho.itens);
  if (arquivos.length > vagas.length) {
    return indicarErro(adicionarFoto, erroLayer, `Lote não anexado: ${vagas.length === 1 ? 'resta 1 vaga' : `restam ${vagas.length} vagas`} neste slide. Selecione menos arquivos ou adicione outro slide.`);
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
        indicarErro(adicionarFoto, erroLayer, `Lote não anexado: “${arquivo.name}” ${motivo}. Selecione novamente sem esse arquivo.`);
      }
      return;
    }
    if (edicao !== rascunho || !editor.open) return;
  }
  const anteriores = rascunho.itens;
  const ativo = document.activeElement;
  const foco = listaFotos.contains(ativo) && ativo.matches('button') ? ativo.closest('li').dataset.pos : undefined;
  const seletorFoco = ativo?.dataset.acao ? `[data-acao="${ativo.dataset.acao}"]` : `[data-passo="${ativo?.dataset.passo}"]`;
  const adicoes = fotos.map((foto, i) => ({ tipo: 'foto', foto, pos: vagas[i], largura: 1 }));
  rascunho.itens = ordemGrade([...anteriores, ...adicoes]);
  try {
    renderizarItens();
  } catch (erro) {
    rascunho.itens = anteriores;
    renderizarItens();
    throw erro;
  }
  adicionarFoto.removeAttribute('aria-invalid');
  adicionarComentario.removeAttribute('aria-invalid');
  erroLayer.textContent = '';
  if (foco !== undefined) focarItem(foco, seletorFoco);
}

seletorFotos.addEventListener('change', async () => {
  const arquivos = [...seletorFotos.files];
  seletorFotos.value = '';
  if (!edicao || comentario || !arquivos.length) return;
  const rascunho = edicao;
  const leitura = Promise.resolve(rascunho.leitura).then(() => anexarLote(rascunho, arquivos)).catch(() => {
    if (edicao === rascunho && editor.open) erroLayer.textContent = 'Lote não anexado. Selecione novamente as fotos.';
  });
  rascunho.leitura = leitura;
  atualizarAcoesEditor();
  acompanharRascunho();
  try {
    await leitura;
  } finally {
    if (rascunho.leitura === leitura) {
      rascunho.leitura = null;
      if (edicao === rascunho && editor.open) {
        atualizarAcoesEditor();
        acompanharRascunho();
      }
    }
  }
});

formLayer.addEventListener('submit', evento => {
  evento.preventDefault();
  if (!edicao || edicao.leitura || comentario) return;
  const localizacao = place.value.trim();
  if (!tipo.value) return indicarErro(tipo[0], erroLayer, 'Escolha a classificação.');
  if (!localizacao) return indicarErro(place, erroLayer, 'Informe a localização.');
  if (controleXml.test(localizacao)) return indicarErro(place, erroLayer, 'Remova caracteres de controle da localização.');
  if (!edicao.itens.length) return indicarErro(adicionarComentario, erroLayer, 'Adicione pelo menos uma foto ou um comentário.');

  const id = edicao.id ?? proximoId++;
  const layer = { id, tipo: tipo.value, localizacao, itens: edicao.itens };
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
  if (comentario) encerrarComentario(false);
  else if (listaFotos.querySelector(`${acaoMover}[aria-expanded="true"]`)) fecharMovimento();
  else cancelarEdicao();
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

function habilitarArraste(listaOrdenavel, mover, aceitaDestino = () => true) {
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
    limpar();
    if (!aceitaDestino(linha)) return;
    evento.preventDefault();
    evento.dataTransfer.dropEffect = 'move';
    if (linha !== origem) linha.classList.add('destino');
  });
  listaOrdenavel.addEventListener('dragleave', evento => {
    const linha = evento.target.closest('li');
    if (linha && !linha.contains(evento.relatedTarget)) linha.classList.remove('destino');
  });
  listaOrdenavel.addEventListener('drop', evento => {
    const linha = evento.target.closest('li');
    if (!listaOrdenavel.contains(origem) || !linha || !aceitaDestino(linha)) return;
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
habilitarArraste(listaFotos, (origem, destino) => moverFoto(edicao.itens[origem].pos, edicao.itens[destino].pos),
  linha => !comentario && linha.dataset.tipo === 'foto');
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
