# Fotos Alojamento

Gere um registro fotográfico em PowerPoint no navegador. O aplicativo não envia a empresa, as localizações, as fotos nem o arquivo gerado.

## Montar uma apresentação

1. Informe a **Empresa** e clique em **Adicionar slide**. Escolha **Conforme** ou **Não conforme**, preencha a **Localização** e anexe fotos JPEG ou PNG.
2. Clique em **Adicionar layer**. Cada layer vira um slide com até 14 fotos. Novos anexos entram no fim da lista; um lote inválido ou maior que as vagas não altera os anexos anteriores.
3. Edite ou reordene as layers e as fotos. Para mudar a ordem, arraste pela alça ou use os botões de ordem. Confira a sequência na **Prévia do PowerPoint**.
4. Clique em **Gerar PowerPoint** e abra `alojamentos.pptx`. A capa usa a data local do clique e a logo da Vale encerra a apresentação.

## Uso offline e privacidade

No site hospedado, abra o endereço com internet e aguarde **Pronto para uso offline**. Sem internet, reabra o mesmo endereço no mesmo navegador e perfil. Se o cache for limpo ou ficar indisponível, reconecte-se e reabra o endereço para preparar o uso offline novamente. O endereço definitivo ainda não foi publicado; acompanhe a [issue #8](https://github.com/Paskauu/Fotos-Alojamento/issues/8).

O cache guarda somente os arquivos estáticos do site. Fechar a aba descarta o rascunho, mas não apaga o arquivo baixado. O navegador pode avisar antes de fechar e manter seu próprio histórico de downloads. O `.pptx` inclui as fotos originais, que podem conter metadados como data ou localização GPS. A hospedagem é separada: o [GitHub Pages informa que registra o IP das visitas para segurança](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages).

## Desenvolvimento

Sirva os arquivos estáticos por `localhost` para teste ou por HTTPS, de preferência no subcaminho do site. Abrir `index.html` como arquivo local não prepara o endereço hospedado para uso offline. O aplicativo não exige instalação de dependências.

Se os arquivos servidos mudarem, rode `node tools/sync-shell.mjs . --write` e `node tools/sync-shell.mjs . --check`. O primeiro comando atualiza a versão e os hashes; o segundo detecta divergências. O service worker recusa cache incompleto ou com bytes de outra versão.

A entrega estática inclui `index.html`, `styles.css`, `app.js`, `pptx.js`, `offline.js`, `sw.js`, `template/modelo.js`, `vendor/fflate-0.8.2.umd.js` e `vendor/fflate-LICENSE`. O modelo é genérico e tem o desenho reconstruído; só o SVG da marca e sua imagem PNG de compatibilidade vêm do original. A biblioteca de ZIP é a distribuição UMD de [`fflate` 0.8.2](https://www.npmjs.com/package/fflate/v/0.8.2), com [licença MIT](vendor/fflate-LICENSE).
