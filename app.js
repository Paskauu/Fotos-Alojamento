'use strict';

const formulario = document.querySelector('#vistoria');
const statusGeracao = document.querySelector('#status');
const botaoGerar = formulario.querySelector('button[type="submit"]');
const { company, place, jpeg } = formulario.elements;
let gerando = false;

function avisarAoSair(evento) {
  evento.preventDefault();
  evento.returnValue = true;
}

function acompanharRascunho(evento) {
  const temRascunho = company.value || place.value || jpeg.files.length;
  if (temRascunho) window.addEventListener('beforeunload', avisarAoSair);
  else window.removeEventListener('beforeunload', avisarAoSair);

  evento?.target.removeAttribute('aria-invalid');
  if (!gerando) statusGeracao.textContent = '';
}

formulario.addEventListener('input', acompanharRascunho);
window.addEventListener('pageshow', evento => {
  if (evento.persisted) {
    formulario.reset();
    for (const campo of [company, place, jpeg]) campo.removeAttribute('aria-invalid');
  }
  acompanharRascunho();
});

function indicarErro(campo, mensagem) {
  campo.setAttribute('aria-invalid', 'true');
  statusGeracao.textContent = mensagem;
  campo.focus();
}

async function lerFoto(arquivo) {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff ||
      bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) {
    throw new Error('Assinatura JPEG inválida.');
  }
  const imagem = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  const foto = { bytes, largura: imagem.width, altura: imagem.height };
  imagem.close();
  return foto;
}

function baixarPowerPoint(arquivo) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(arquivo);
  link.download = 'alojamentos.pptx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

formulario.addEventListener('submit', async evento => {
  evento.preventDefault();
  if (gerando) return;

  const dataDoClique = new Date();
  const empresa = company.value.trim();
  const localizacao = place.value.trim();
  const arquivo = jpeg.files[0];
  if (!empresa) return indicarErro(company, 'Informe a empresa.');
  if (!localizacao) return indicarErro(place, 'Informe a localização.');
  if (!arquivo) return indicarErro(jpeg, 'Selecione uma foto JPEG.');

  // Estes controles não podem ser representados no XML do PowerPoint.
  const controleXml = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u;
  if (controleXml.test(empresa)) return indicarErro(company, 'Remova caracteres de controle do nome da empresa.');
  if (controleXml.test(localizacao)) return indicarErro(place, 'Remova caracteres de controle da localização.');

  gerando = true;
  botaoGerar.setAttribute('aria-disabled', 'true');
  statusGeracao.textContent = 'Preparando o PowerPoint…';
  try {
    const foto = await lerFoto(arquivo).catch(() => null);
    if (jpeg.files[0] !== arquivo) {
      statusGeracao.textContent = '';
      return;
    }
    if (!foto) return indicarErro(jpeg, 'Não foi possível ler a foto. Selecione um arquivo JPEG válido.');
    baixarPowerPoint(montarPowerPoint(empresa, localizacao, dataDoClique, foto));
    statusGeracao.textContent = 'PowerPoint gerado. Confira o download no navegador.';
  } catch {
    statusGeracao.textContent = 'Não foi possível gerar o PowerPoint. Confira se todos os arquivos da página estão na mesma pasta do projeto.';
  } finally {
    gerando = false;
    botaoGerar.removeAttribute('aria-disabled');
  }
});
