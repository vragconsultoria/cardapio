# Cardápios online — VRAG Consultoria

Páginas públicas dos cardápios dos clientes, publicadas pelo GitHub Pages (grátis, sem créditos).
Aqui fica **só o código das páginas**. Produtos, preços, pedidos e clientes ficam na planilha Google de cada empresa (Apps Script na conta VRAG). Nenhuma senha ou chave entra neste repositório.

## Estrutura
- `assets/` — código comum a todas as lojas (`app.js`, `style.css`, logo VRAG do rodapé).
- `<loja>/` — uma pasta por empresa: `index.html`, `config.js` (nome, WhatsApp, endereço do Apps Script, formas de pagamento) e `img/`.
- `<loja>/produtos.js` — lista reserva, usada só se a planilha não responder.

## Nova empresa
1. Copiar a pasta `uai-delivery` com o nome da nova loja (ex.: `bar-do-ze`).
2. No `config.js`: trocar `id` (igual ao nome da pasta), `nomeLoja`, `whatsapp`, `apiUrl` (link /exec do Apps Script da empresa).
3. Trocar o logo em `img/` e o título/descrição no `index.html`.
4. Acrescentar o link no `index.html` da raiz.

Endereço: `https://vragconsultoria.github.io/cardapio/<loja>/`
