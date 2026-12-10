'use strict';

const desenho = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const apresentacao = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const mimePowerPoint = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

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

function encaixarFoto(slide, largura, altura) {
  const fotos = slide.getElementsByTagNameNS(apresentacao, 'pic');
  if (fotos.length !== 1) throw new Error('O modelo deve ter exatamente um espaço para a foto.');
  const transformacao = fotos[0].getElementsByTagNameNS(desenho, 'xfrm')[0];
  const inicio = transformacao.getElementsByTagNameNS(desenho, 'off')[0];
  const tamanho = transformacao.getElementsByTagNameNS(desenho, 'ext')[0];
  const larguraQuadro = Number(tamanho.getAttribute('cx'));
  const alturaQuadro = Number(tamanho.getAttribute('cy'));
  const escala = Math.min(larguraQuadro / largura, alturaQuadro / altura);
  const novaLargura = Math.max(1, Math.round(largura * escala));
  const novaAltura = Math.max(1, Math.round(altura * escala));

  inicio.setAttribute('x', Number(inicio.getAttribute('x')) + Math.round((larguraQuadro - novaLargura) / 2));
  inicio.setAttribute('y', Number(inicio.getAttribute('y')) + Math.round((alturaQuadro - novaAltura) / 2));
  tamanho.setAttribute('cx', novaLargura);
  tamanho.setAttribute('cy', novaAltura);
}

function montarPowerPoint(empresa, localizacao, data, foto) {
  const { unzipSync, zipSync, strFromU8, strToU8 } = fflate;
  const partes = unzipSync(Uint8Array.from(atob(modeloPowerPointBase64), caractere => caractere.charCodeAt(0)));
  const parser = new DOMParser();
  const serializer = new XMLSerializer();

  function editarSlide(numero, editar) {
    const parte = `ppt/slides/slide${numero}.xml`;
    const slide = parser.parseFromString(strFromU8(partes[parte]), 'application/xml');
    if (slide.querySelector('parsererror')) throw new Error(`Slide ${numero} inválido no modelo.`);
    editar(slide);
    partes[parte] = strToU8(serializer.serializeToString(slide));
  }

  editarSlide(1, slide => preencherMarcadores(slide, {
    '{{EMPRESA}}': empresa,
    '{{DATA}}': formatarDataLocal(data),
  }, '{{EMPRESA}}'));
  editarSlide(2, slide => {
    preencherMarcadores(slide, { '{{LOCALIZACAO}}': localizacao, '{{TOTAL}}': '1 foto' }, '{{LOCALIZACAO}}');
    encaixarFoto(slide, foto.largura, foto.altura);
  });

  // O JPEG neutro é usado apenas pelo espaço de foto do segundo slide.
  const jpeg = 'ppt/media/image2.jpg';
  if (!partes[jpeg]) throw new Error('O espaço para a foto está ausente no modelo.');
  partes[jpeg] = [foto.bytes, { level: 0 }];
  return new Blob([zipSync(partes)], { type: mimePowerPoint });
}
