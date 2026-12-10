# Fotos Alojamento

Gere um registro fotográfico em PowerPoint no navegador, sem enviar dados para fora do computador.

1. Baixe ou copie a pasta completa do projeto. Se baixou um ZIP, extraia tudo antes de abrir.
2. Dê dois cliques em `index.html`. Abra o arquivo no navegador com JavaScript ativado. Não precisa instalar nada nem iniciar um servidor.
3. Preencha **Empresa** e **Localização** e selecione **uma foto JPEG** (`.jpg` ou `.jpeg`).
4. Clique em **Gerar PowerPoint**. Abra `alojamentos.pptx` no PowerPoint, a partir da pasta de downloads ou do local que você escolheu.

A apresentação tem três slides: capa com a empresa e a data local do clique, **Alojamentos / Conformes** com a localização e a foto inteira, e encerramento com a logo da Vale. Nesta versão não há vários slides de fotos, outros formatos de imagem nem classificação Não conformes.

A página funciona offline desde a primeira abertura. O rascunho fica só na página aberta. Com um rascunho, o navegador pode exibir seu aviso de saída; o aviso depende do navegador e pode não aparecer em encerramentos forçados. Fechar a página descarta o rascunho e não apaga o arquivo baixado. O navegador pode manter seu próprio histórico de downloads. O PowerPoint incorpora o JPEG original, inclusive metadados que a foto contenha, como data ou localização GPS.

## Arquivos locais

`template/modelo.js` contém os bytes do modelo genérico em Base64. É um PowerPoint novo, reconstruído com o desenho da referência; só o SVG da marca e sua imagem PNG de compatibilidade vêm do original. O quadro do modelo usa uma imagem neutra gerada para esse fim, substituída pela foto escolhida. A biblioteca de ZIP é a distribuição UMD de [`fflate` 0.8.2](https://www.npmjs.com/package/fflate/v/0.8.2), distribuída em `vendor/` com [a licença MIT](vendor/fflate-LICENSE).
