# Fotos Alojamento

Gere um registro fotográfico em PowerPoint no navegador. O aplicativo não envia a empresa, as localizações, as fotos, os comentários nem o arquivo gerado.

## Montar uma apresentação

1. Informe a **Empresa** e clique em **Adicionar slide**. Escolha **Conforme** ou **Não conforme**, preencha a **Localização** e use **Adicionar foto** (JPEG ou PNG), **Adicionar comentário** ou ambos. Escolha o alinhamento e a fonte do comentário. Use **−** e **+** para ajustar a largura, sem passar da borda ou ocupar um quadro usado. O texto precisa caber antes de confirmar.
2. Edite na própria prévia. Arraste uma foto ou um comentário na grade, ou selecione o item para abrir **Mover item** e escolher a linha e o quadro. As trocas só aparecem quando todos os itens envolvidos cabem por inteiro. Use **⋯** no item para removê-lo ou editar o comentário. Remover não desloca os demais.
3. Confira a ocupação dos 14 quadros acima da prévia e o total de fotos no rodapé do slide. Fotos e comentários entram na primeira vaga livre; um lote inválido ou maior que as vagas não altera a grade. Clique em **Adicionar slide** ou **Salvar alterações** para confirmar. Na montagem principal, arraste a alça ou use **Subir** e **Descer** para reordenar os slides.
4. Clique em **Gerar PowerPoint** e abra `alojamentos.pptx`. Os comentários são editáveis no PowerPoint. A capa usa a data local do clique e a logo da Vale encerra a apresentação.

## Uso offline e privacidade

Abra o [Fotos Alojamento](https://paskauu.github.io/Fotos-Alojamento/) com internet no primeiro acesso e aguarde **Pronto para uso offline**. Sem internet, reabra o mesmo endereço no mesmo navegador e perfil. Se o cache for limpo ou ficar indisponível, reconecte-se e reabra o site para preparar o uso offline novamente.

O cache guarda somente os arquivos estáticos do site. Fechar a aba descarta o rascunho, mas não apaga o arquivo baixado. O navegador pode avisar antes de fechar e manter seu próprio histórico de downloads. O `.pptx` inclui as fotos originais, que podem conter metadados como data ou localização GPS. A hospedagem é separada: o [GitHub Pages informa que registra o IP das visitas para segurança](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages).

## Desenvolvimento

O código é mantido em `main`. O GitHub Pages publica a raiz de `gh-pages`, que recebe apenas a versão auditada dos arquivos estáticos e suas licenças, além de `.nojekyll`. Atualizar `main` não publica o site automaticamente.

Sirva os arquivos estáticos por `localhost` para teste ou por HTTPS, de preferência no subcaminho do site. Uma pasta completa também pode ser aberta por `file://`, sem verificação de integridade dos recursos nem preparação do endereço hospedado para uso offline. O aplicativo não exige instalação de dependências.

Se os arquivos servidos mudarem, rode `node tools/sync-shell.mjs . --write` e `node tools/sync-shell.mjs . --check`. O primeiro comando atualiza a versão e os hashes; o segundo detecta divergências. Em HTTP(S), o navegador confere a integridade dos scripts e do CSS a partir do HTML, inclusive antes de o service worker assumir. Uma carga incompleta mantém a montagem indisponível e orienta a recarregar. O service worker verifica a integridade dos arquivos ao preparar ou recompor o cache. Para anunciar prontidão, confere se o controlador corresponde à versão da página e se todos os arquivos esperados estão presentes no cache com resposta válida; não recalcula todos os hashes a cada consulta.

A entrega estática inclui `index.html`, `styles.css`, `app.js`, `pptx.js`, `offline.js`, `sw.js`, `template/modelo.js` e os arquivos de `vendor/` descritos abaixo. O modelo é genérico e tem o desenho reconstruído; só o SVG da marca e sua imagem PNG de compatibilidade vêm do original.

- ZIP: `vendor/fflate-0.8.2.umd.js`, distribuição UMD de [`fflate` 0.8.2](https://www.npmjs.com/package/fflate/v/0.8.2) com [licença MIT](vendor/fflate-LICENSE).
- Validação de JPEG: `vendor/jpeg-js-0.4.4.js` deriva de `lib/decoder.js` do [pacote `jpeg-js` 0.4.4](https://registry.npmjs.org/jpeg-js/-/jpeg-js-0.4.4.tgz) (Eugene Ware; [BSD-3-Clause](vendor/jpeg-js-LICENSE); o código atribui a notmasteryet e inclui aviso [Apache-2.0](vendor/jpeg-js-APACHE-2.0)). Integridade do pacote original: `sha512-WZzeDOEtTOBK4Mdsar0IqEU5sMr3vSV2RqkAIzUEV2BHnUfKGyswWFPFwK5EeDo93K3FohSHbLAjj0s1Wzd+dg==`. SHA-256 do decodificador original: `a3f175fd6f62d142aad94d3bd90f3a30be4e076baf9b6a6fa31c8e84d9d4aa9f`.
  - A alteração local `scanOnly` percorre os scans em modo estrito até o fim, sem reconstruir pixels. JPEG sequencial reutiliza um bloco de trabalho; o progressivo guarda apenas as posições dos coeficientes AC não zero (oito bytes por bloco). O modo de validação não usa o teto de resolução do decodificador completo. Mantém o orçamento de 512 MiB para as alocações contabilizadas, com mensagem distinta em caso de falta de recursos. A prévia continua usando o decodificador nativo e as fotos aceitas seguem com seus bytes originais.
