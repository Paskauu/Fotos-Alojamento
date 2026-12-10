'use strict';

const desenho = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const apresentacao = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const relacionamentosOffice = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mimePowerPoint = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const rotulos = { 'conforme': 'Conformes', 'nao-conforme': 'Não conformes' };
const totalFotos = fotos => `${fotos.length} ${fotos.length === 1 ? 'foto' : 'fotos'}`;

function formatarDataLocal(data) {
  const doisDigitos = numero => String(numero).padStart(2, '0');
  return `${doisDigitos(data.getDate())}/${doisDigitos(data.getMonth() + 1)}/${String(data.getFullYear()).padStart(4, '0')}`;
}

function preencherMarcadores(slide, valores, marcadorAjustavel) {
  const trechos = [...slide.getElementsByTagNameNS(desenho, 't')];
  const destinos = Object.entries(valores).map(([marcador, valor]) => {
    const encontrados = trechos.filter(trecho => trecho.textContent === marcador);
    if (encontrados.length !== 1) throw new Error(`Marcador inválido no modelo: ${marcador}`);
    return { trecho: encontrados[0], valor, ajustar: marcador === marcadorAjustavel };
  });
  for (const { trecho, valor, ajustar } of destinos) {
    trecho.textContent = valor;
    if (ajustar) ajustarTexto(trecho);
  }
}

function ajustarTexto(trecho) {
  const run = trecho.parentNode;
  const corpoTexto = run.parentNode.parentNode;
  const formato = run.getElementsByTagNameNS(desenho, 'rPr')[0];
  const fonte = formato.getElementsByTagNameNS(desenho, 'latin')[0].getAttribute('typeface');
  const tamanho = Number(formato.getAttribute('sz'));
  const forma = corpoTexto.parentNode;
  const largura = Number(forma.getElementsByTagNameNS(desenho, 'xfrm')[0]
    .getElementsByTagNameNS(desenho, 'ext')[0].getAttribute('cx')) / 12700;
  const contexto = document.createElement('canvas').getContext('2d');
  contexto.font = `${tamanho / 100}pt "${fonte}"`;
  const medida = contexto.measureText(trecho.textContent);
  const larguraTexto = Math.max(medida.width, medida.actualBoundingBoxRight) * 0.75;
  // O PowerPoint não recalcula o ajuste do modelo na abertura; deixe folga para diferenças de medida.
  if (larguraTexto > largura * 0.99) {
    formato.setAttribute('sz', Math.max(100, Math.floor(tamanho * largura * 0.97 / larguraTexto)));
  }
}

function medida(forma, tag) {
  return forma.getElementsByTagNameNS(desenho, 'xfrm')[0].getElementsByTagNameNS(desenho, tag)[0];
}

function posicionar(forma, x, y) {
  const inicio = medida(forma, 'off');
  inicio.setAttribute('x', x);
  inicio.setAttribute('y', y);
}

function preencherGaleria(slide, relsSlide, fotos, numero, partes) {
  const xs = [457200, 2078566, 3699933, 5321300, 6942666, 8564033, 10185400];
  const ys = [1701800, 3886200];
  const propriedades = forma => forma.getElementsByTagNameNS(apresentacao, 'cNvPr')[0];
  const quadroOriginal = [...slide.getElementsByTagNameNS(apresentacao, 'sp')]
    .find(forma => propriedades(forma).getAttribute('name') === 'Quadro da foto');
  const imagemOriginal = slide.getElementsByTagNameNS(apresentacao, 'pic')[0];
  const relOriginal = relsSlide.querySelector('[Target="../media/image2.jpg"]');
  const tamanhoQuadro = medida(quadroOriginal, 'ext');
  const larguraQuadro = Number(tamanhoQuadro.getAttribute('cx'));
  const alturaQuadro = Number(tamanhoQuadro.getAttribute('cy'));

  fotos.forEach((foto, i) => {
    const quadro = quadroOriginal.cloneNode(true);
    const imagem = imagemOriginal.cloneNode(true);
    const rel = relOriginal.cloneNode(true);
    const x = xs[i % xs.length];
    const y = ys[Math.floor(i / xs.length)];
    const escala = Math.min(larguraQuadro / foto.largura, alturaQuadro / foto.altura);
    const largura = Math.max(1, Math.round(foto.largura * escala));
    const altura = Math.max(1, Math.round(foto.altura * escala));
    const posicao = i + 1;
    const idRel = `rIdFoto${posicao}`;
    const extensao = foto.formato === 'png' ? 'png' : 'jpg';
    const nomeFoto = `layer${numero}-foto${posicao}.${extensao}`;

    posicionar(quadro, x, y);
    posicionar(imagem, x + Math.round((larguraQuadro - largura) / 2), y + Math.round((alturaQuadro - altura) / 2));
    const tamanho = medida(imagem, 'ext');
    tamanho.setAttribute('cx', largura);
    tamanho.setAttribute('cy', altura);
    propriedades(quadro).setAttribute('id', 12 + 2 * i);
    propriedades(quadro).setAttribute('name', `Quadro da foto ${posicao}`);
    propriedades(imagem).setAttribute('id', 13 + 2 * i);
    propriedades(imagem).setAttribute('name', `Foto ${posicao}`);
    imagem.getElementsByTagNameNS(desenho, 'blip')[0].setAttributeNS(relacionamentosOffice, 'r:embed', idRel);
    imagemOriginal.before(quadro, imagem);

    rel.setAttribute('Id', idRel);
    rel.setAttribute('Target', `../media/${nomeFoto}`);
    relsSlide.documentElement.append(rel);
    partes[`ppt/media/${nomeFoto}`] = [foto.bytes, { level: 0 }];
  });
  quadroOriginal.remove();
  imagemOriginal.remove();
  relOriginal.remove();
}

function preencherSlideDeFotos(slide, layer) {
  preencherMarcadores(slide, {
    'Conformes': rotulos[layer.tipo],
    '{{LOCALIZACAO}}': layer.localizacao,
    '{{TOTAL}}': totalFotos(layer.fotos),
  }, '{{LOCALIZACAO}}');

  if (layer.tipo === 'nao-conforme') {
    for (const forma of slide.getElementsByTagNameNS(apresentacao, 'sp')) {
      const nome = forma.getElementsByTagNameNS(apresentacao, 'cNvPr')[0].getAttribute('name');
      if (nome === 'Classificação' || nome === 'Faixa do rodapé') {
        forma.getElementsByTagNameNS(desenho, 'srgbClr')[0].setAttribute('val', 'A51D43');
      }
    }
  }
}

function montarPowerPoint(empresa, data, layers) {
  const { unzipSync, zipSync, strFromU8, strToU8 } = fflate;
  const partes = unzipSync(Uint8Array.from(atob(modeloPowerPointBase64), caractere => caractere.charCodeAt(0)));
  const parser = new DOMParser();
  const serializer = new XMLSerializer();

  function lerXml(parte) {
    const xml = parser.parseFromString(strFromU8(partes[parte]), 'application/xml');
    if (xml.querySelector('parsererror')) throw new Error(`XML inválido no modelo: ${parte}`);
    return xml;
  }

  function guardarXml(parte, xml) {
    partes[parte] = strToU8(serializer.serializeToString(xml));
  }

  const caminhoCapa = 'ppt/slides/slide1.xml';
  const capa = lerXml(caminhoCapa);
  preencherMarcadores(capa, {
    '{{EMPRESA}}': empresa,
    '{{DATA}}': formatarDataLocal(data),
  }, '{{EMPRESA}}');
  guardarXml(caminhoCapa, capa);

  const caminhoApresentacao = 'ppt/presentation.xml';
  const caminhoRels = 'ppt/_rels/presentation.xml.rels';
  const caminhoTipos = '[Content_Types].xml';
  const documento = lerXml(caminhoApresentacao);
  const rels = lerXml(caminhoRels);
  const tipos = lerXml(caminhoTipos);
  const listaSlides = documento.getElementsByTagNameNS(apresentacao, 'sldIdLst')[0];
  const [, idOriginal, idEncerramento] = listaSlides.children;
  const relOriginal = rels.querySelector('[Target="slides/slide2.xml"]');
  const tipoOriginal = tipos.querySelector('[PartName="/ppt/slides/slide2.xml"]');
  const modeloSlide = lerXml('ppt/slides/slide2.xml');
  const modeloRels = lerXml('ppt/slides/_rels/slide2.xml.rels');

  // A capa e o encerramento continuam apontando para as partes originais do modelo.
  layers.forEach((layer, indice) => {
    const numero = indice === 0 ? 2 : indice + 3;
    const nomeSlide = `slide${numero}.xml`;
    const caminhoSlide = `ppt/slides/${nomeSlide}`;
    if (indice > 0) {
      const idSlide = idOriginal.cloneNode(true);
      const idRel = `rIdLayer${numero}`;
      idSlide.setAttribute('id', Number(idEncerramento.getAttribute('id')) + indice);
      idSlide.setAttributeNS(relacionamentosOffice, 'r:id', idRel);
      listaSlides.insertBefore(idSlide, idEncerramento);

      const rel = relOriginal.cloneNode(true);
      rel.setAttribute('Id', idRel);
      rel.setAttribute('Target', `slides/${nomeSlide}`);
      rels.documentElement.append(rel);

      const tipo = tipoOriginal.cloneNode(true);
      tipo.setAttribute('PartName', `/${caminhoSlide}`);
      tipos.documentElement.append(tipo);
    }

    const slide = modeloSlide.cloneNode(true);
    const relsSlide = modeloRels.cloneNode(true);
    preencherSlideDeFotos(slide, layer);
    preencherGaleria(slide, relsSlide, layer.fotos, numero, partes);
    guardarXml(caminhoSlide, slide);
    guardarXml(`ppt/slides/_rels/${nomeSlide}.rels`, relsSlide);
  });

  delete partes['ppt/media/image2.jpg'];
  guardarXml(caminhoApresentacao, documento);
  guardarXml(caminhoRels, rels);
  guardarXml(caminhoTipos, tipos);
  return new Blob([zipSync(partes)], { type: mimePowerPoint });
}
