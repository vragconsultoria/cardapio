# Cardápios online — VRAG Consultoria

Páginas públicas dos cardápios dos clientes, publicadas pelo GitHub Pages (grátis, sem créditos).
Aqui fica **só o código das páginas**. Produtos, preços, pedidos e clientes ficam na planilha Google de cada empresa (Apps Script na conta VRAG). Nenhuma senha ou chave entra neste repositório.

## Estrutura
- `assets/` — código comum a todas as lojas (`app.js`, `style.css`, logo VRAG do rodapé).
- `<loja>/` — uma pasta por empresa: `index.html`, `config.js` (nome, WhatsApp, endereço do Apps Script, formas de pagamento) e `img/`.
- `<loja>/produtos.js` — lista reserva, usada só se a planilha não responder.

## Lojas da central
`loja/?l=<nome>` e `painel/?l=<nome>` servem todas as lojas cadastradas na central (Apps Script, `Lojas.gs`). Nome, logo, cores e produtos vêm da planilha de cada uma: loja nova não precisa de pasta nem de código aqui. O endereço da central fica em `assets/central.js`.

A pasta `uai-delivery/` continua própria, com o sistema dela.

Endereços: `https://vragconsultoria.github.io/cardapio/uai-delivery/` e `https://vragconsultoria.github.io/cardapio/loja/?l=<nome>`
