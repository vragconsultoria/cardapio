(function () {
  "use strict";
  var C = window.UAI_CONFIG;
  // Cada loja guarda carrinho e cadastro separados (todas ficam no mesmo endereço do GitHub Pages).
  var P = (C.id || "loja") + "_";
  // Última lista vinda da planilha (a dona edita pelo painel); o arquivo produtos.js é só reserva.
  var produtos = carregar(P + "produtos") || window.UAI_PRODUTOS || [];
  var carrinho = carregar(P + "carrinho") || {};
  var pagamento = "";
  var sugVista = false; // tela de sugestões já passou neste pedido
  var $ = function (s) { return document.querySelector(s); };

  function carregar(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function salvar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function brl(v) { return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
  function slug(s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-"); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function soDigitos(s) { return String(s || "").replace(/\D/g, ""); }

  /** Endereço da API. Na central o endereço já traz ?loja=nome. */
  function api(consulta) { return C.apiUrl + (consulta ? (C.apiUrl.indexOf("?") >= 0 ? "&" : "?") + consulta : ""); }
  /** Endereço desta página sem a volta do pagamento, mantendo a loja. */
  function enderecoLimpo() { return location.pathname + (C.central ? "?l=" + C.id : ""); }

  /* ---------- Cardápio ---------- */
  function categorias(lista) {
    var cats = [];
    lista.forEach(function (p) { if (cats.indexOf(p.cat) < 0) cats.push(p.cat); });
    return cats;
  }

  function qtdProduto(id) {
    var n = 0;
    Object.keys(carrinho).forEach(function (k) { if (carrinho[k].id === id) n += carrinho[k].qtd; });
    return n;
  }

  function linhaProduto(p) {
    var n = qtdProduto(p.id), vitrine = document.body.classList.contains("vitrine");
    var precos = (p.vars || []).map(function (v) { return v.preco || p.preco; }), menor = Math.min.apply(null, precos);
    var preco = precos.length ? (menor < Math.max.apply(null, precos) ? "<small>a partir de</small> " : "") + brl(menor) : p.troca
      ? brl(p.troca) + " <small>com troca · " + brl(p.preco) + " com garrafa</small>"
      : p.consultar ? "<small>Preço a consultar</small>" : brl(p.preco);
    return '<article class="produto" data-id="' + esc(p.id) + '">' +
      (p.foto ? '<img class="foto" src="' + esc(p.foto) + '" alt="" loading="lazy" onerror="this.remove()">' : vitrine ? '<div class="sem-foto"></div>' : "") +
      '<div class="info"><h3>' + esc(p.nome) + "</h3>" +
      (p.desc ? '<p class="desc">' + esc(p.desc) + "</p>" : "") +
      '<div class="preco">' + preco + "</div></div>" +
      '<div class="ctrl">' +
      (p.consultar ? '<button class="escolher" data-acao="consultar">Consultar</button>' : p.fim && !n ? '<span class="fim">Esgotado</span>' :
        p.vars ? '<button class="escolher" data-acao="mais">' + (n ? n + " no pedido · escolher" : "Escolher") + "</button>" :
        (n ? '<button class="menos" data-acao="menos" aria-label="Tirar um">−</button><span class="n">' + n + "</span>" : "") +
        '<button class="mais" data-acao="mais" aria-label="Adicionar ' + esc(p.nome) + '">+</button>') +
      "</div></article>";
  }

  function desenharLista() {
    var termo = slug($("#busca").value.trim());
    var noCardapio = produtos.filter(function (p) { return p.sug !== 2; }); // sug 2 = só na tela de sugestões
    var lista = termo ? noCardapio.filter(function (p) { return slug(p.nome + " " + p.cat + " " + (p.desc || "")).indexOf(termo) >= 0; }) : noCardapio;
    var html = "";
    if (!termo) {
      var dest = noCardapio.filter(function (p) { return p.destaque; });
      if (dest.length) html += '<section class="secao" id="cat-destaques"><h2>Destaques</h2>' + dest.map(linhaProduto).join("") + "</section>";
    }
    categorias(lista).forEach(function (c) {
      html += '<section class="secao" id="cat-' + slug(c) + '"><h2>' + esc(c) + "</h2>" +
        lista.filter(function (p) { return p.cat === c; }).map(linhaProduto).join("") + "</section>";
    });
    $("#lista").innerHTML = html || '<p class="vazio">Nenhum produto encontrado.</p>';
  }

  function desenharCategorias() {
    $("#categorias").innerHTML = categorias(produtos.filter(function (p) { return p.sug !== 2; })).map(function (c) {
      return '<a href="#cat-' + slug(c) + '">' + esc(c) + "</a>";
    }).join("");
  }

  /* ---------- Carrinho ---------- */
  function varianteDe(p, id) { return (p.vars || []).filter(function (v) { return v.id === id; })[0]; }
  /** Nome e preço do item no pedido, com a escolha feita (garrafa, tamanho, cor). */
  function dadosItem(p, variante) {
    var v = varianteDe(p, variante);
    if (v) return { nome: p.nome + " (" + [v.a, v.b].filter(Boolean).join(" · ") + ")", preco: v.preco || p.preco };
    return { nome: p.nome + (variante === "troca" ? " (troca de garrafa)" : variante === "garrafa" ? " (com garrafa)" : ""), preco: variante === "troca" ? p.troca : p.preco };
  }

  /* ---------- Escolha de tamanho, cor… ---------- */
  function abrirEscolha(p) {
    var sel = ["", ""], cx = document.createElement("div");
    cx.className = "painel";
    // Já deixa marcado o que só tem uma possibilidade.
    ["a", "b"].forEach(function (c, i) { var u = valores(c); if (u.length === 1) sel[i] = u[0]; });
    function valores(c) { var r = []; p.vars.forEach(function (v) { if (v[c] && r.indexOf(v[c]) < 0) r.push(v[c]); }); return r; }
    function existe(i, valor) { // dá para comprar este valor com o que já foi escolhido na outra opção?
      return p.vars.some(function (v) { var x = [v.a, v.b], o = 1 - i; return !v.fim && x[i] === valor && (!sel[o] || x[o] === sel[o]); });
    }
    function desenhar() {
      var usa = [valores("a"), valores("b")], achado = p.vars.filter(function (v) { return v.a === sel[0] && v.b === sel[1]; })[0];
      var precos = p.vars.map(function (v) { return v.preco || p.preco; }), menor = Math.min.apply(null, precos);
      var falta = usa.map(function (u, i) { return u.length && !sel[i] ? p.op[i] : ""; }).filter(Boolean);
      cx.innerHTML = '<div class="painel-fundo" data-fim></div><section class="mini escolha" role="dialog" aria-modal="true" aria-label="' + esc(p.nome) + '">' +
        (p.foto ? '<img class="foto-grande" alt="" src="' + esc(p.foto.replace(/=w600$/, "=w1000")) + '">' : "") +
        "<h3>" + esc(p.nome) + "</h3>" + (p.desc ? "<p>" + esc(p.desc) + "</p>" : "") +
        '<p class="preco-grande">' + (achado ? brl(achado.preco || p.preco) : (menor < Math.max.apply(null, precos) ? "a partir de " : "") + brl(menor)) + "</p>" +
        usa.map(function (u, i) {
          return u.length ? "<h4>" + esc(p.op[i]) + '</h4><div class="opcoes">' + u.map(function (x) {
            return '<button type="button" data-i="' + i + '" data-valor="' + esc(x) + '" aria-pressed="' + (sel[i] === x) + '"' + (sel[i] === x ? ' class="sel"' : "") + (existe(i, x) ? "" : " disabled") + ">" + esc(x) + "</button>";
          }).join("") + "</div>" : "";
        }).join("") +
        '<button type="button" class="enviar" data-por' + (achado && !achado.fim ? "" : " disabled") + ">" + (falta.length ? "Escolha: " + esc(falta.join(" e ").toLowerCase()) : achado && !achado.fim ? "Adicionar ao pedido" : "Esgotado nessa combinação") + "</button>" +
        '<button type="button" class="link" data-fim>Voltar</button></section>';
    }
    function fechar() { cx.remove(); }
    cx.addEventListener("click", function (e) {
      e.stopPropagation(); // não passa pelos cliques do resto da página
      if (e.target.closest("[data-fim]")) { fechar(); return; }
      var o = e.target.closest("[data-valor]");
      if (o) { var i = +o.getAttribute("data-i"), x = o.getAttribute("data-valor"), topo = cx.querySelector(".escolha").scrollTop; sel[i] = sel[i] === x ? "" : x; desenhar(); cx.querySelector(".escolha").scrollTop = topo; return; }
      if (e.target.closest("[data-por]")) {
        var v = p.vars.filter(function (y) { return y.a === sel[0] && y.b === sel[1]; })[0];
        if (v) { adicionar(p, v.id); fechar(); }
      }
    });
    desenhar();
    document.body.appendChild(cx);
  }

  function adicionar(p, variante) {
    var chave = p.id + (variante ? "|" + variante : "");
    var item = dadosItem(p, variante), nome = item.nome, preco = item.preco;
    if (!carrinho[chave]) carrinho[chave] = { id: p.id, variante: variante || "", nome: nome, preco: preco, qtd: 0 };
    carrinho[chave].qtd++;
    atualizar();
  }

  /** Produto sem preço: pergunta para a loja. Na demonstração não abre conversa com ninguém. */
  function consultar(p) {
    if (C.demo) { avisoDemo("Na loja pronta, este botão abre o WhatsApp da loja perguntando o preço de \"" + p.nome + "\"."); return; }
    window.open("https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent("Olá! Qual o preço de \"" + p.nome + "\"?"), "_blank", "noopener");
  }
  function avisoDemo(texto) {
    var cx = document.createElement("div");
    cx.className = "painel";
    cx.innerHTML = '<div class="painel-fundo" data-fim></div><section class="mini" role="dialog" aria-modal="true"><h3>Demonstração</h3><p>' + esc(texto) + '</p><button type="button" class="enviar" data-fim>Entendi</button></section>';
    cx.addEventListener("click", function (e) { e.stopPropagation(); if (e.target.closest("[data-fim]")) cx.remove(); });
    document.body.appendChild(cx);
  }

  function mudar(chave, delta) {
    if (!carrinho[chave]) return;
    carrinho[chave].qtd += delta;
    if (carrinho[chave].qtd <= 0) delete carrinho[chave];
    atualizar();
  }

  function tirarUm(id) {
    var chaves = Object.keys(carrinho).filter(function (k) { return carrinho[k].id === id; });
    if (chaves.length) mudar(chaves[chaves.length - 1], -1);
  }

  function subtotal() {
    return Object.keys(carrinho).reduce(function (s, k) { return s + carrinho[k].preco * carrinho[k].qtd; }, 0);
  }
  function totalItens() {
    return Object.keys(carrinho).reduce(function (s, k) { return s + carrinho[k].qtd; }, 0);
  }

  /* ---------- Como receber: entrega da loja, retirada ou Correios ---------- */
  var entrega = "local", cidade = "", fretes = null, freteSel = "", freteChave = "", freteTimer = 0;
  var NOMES_ENTREGA = { local: "🛵 Entrega", retirada: "🏬 Retirar na loja", correios: "📦 Correios" };
  var camposEndereco = [];
  function entregasAtivas() {
    var e = C.entregas || { local: true };
    return ["local", "retirada", "correios"].filter(function (k) { return e[k]; });
  }
  /* Os campos ficam no HTML de cada loja; os botões entram por aqui para valer em todas. */
  function montarEntrega() {
    var f = $("#form"), cep = f.cep.closest("label");
    camposEndereco = [cep, $("#cep-status"), f.rua.closest("label"), f.numero.closest(".duas"), f.bairro.closest("label"), f.referencia.closest("label")];
    cep.insertAdjacentHTML("beforebegin", '<div id="recebe" hidden><h3>Como quer receber</h3><div class="opcoes" id="recebe-opcoes"></div></div><p class="caixa-retirada" id="recebe-info" hidden></p>');
    f.referencia.closest("label").insertAdjacentHTML("afterend", '<div id="fretes" hidden aria-live="polite"><h3>Frete</h3><p class="dica" id="frete-aviso"></p><div class="opcoes" id="frete-opcoes"></div></div>');
  }
  function escolherEntrega(tipo) {
    var ativas = entregasAtivas();
    entrega = ativas.indexOf(tipo) >= 0 ? tipo : ativas[0] || "local";
    $("#recebe").hidden = ativas.length < 2;
    $("#recebe-opcoes").innerHTML = ativas.map(function (k) {
      return '<button type="button" data-entrega="' + k + '"' + (k === entrega ? ' class="sel"' : "") + ">" + NOMES_ENTREGA[k] + "</button>";
    }).join("");
    camposEndereco.forEach(function (c) { c.hidden = entrega === "retirada"; });
    var e = C.entregas || {};
    $("#recebe-info").hidden = entrega !== "retirada";
    $("#recebe-info").textContent = "Retire em: " + (e.endereco || C.nomeLoja) + (e.info ? "\n" + e.info : "") + "\nA loja avisa quando estiver pronto.";
    $("#fretes").hidden = entrega !== "correios";
    desenharPagamentos();
    escolherPagamento(pagamento);
  }
  function buscarFrete() {
    if (entrega !== "correios") return;
    var cep = soDigitos($("#form").cep.value), itens = Object.keys(carrinho).map(function (k) { return { id: carrinho[k].id, qtd: carrinho[k].qtd }; });
    if (cep.length !== 8 || !itens.length) { fretes = null; freteChave = ""; desenharFretes(); return; }
    var chave = cep + JSON.stringify(itens);
    if (chave === freteChave) return;
    freteChave = chave; fretes = null;
    desenharFretes();
    clearTimeout(freteTimer);
    freteTimer = setTimeout(function () {
      var pronto = function (lista) {
        if (chave !== freteChave) return; // o cliente já mudou o CEP ou o carrinho
        fretes = lista;
        if (!lista.some(function (o) { return o.id === freteSel; })) freteSel = lista.length ? lista[0].id : "";
        desenharPedido();
      };
      fetch(C.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ acao: "frete", cep: cep, itens: itens }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { pronto(j && j.ok && j.opcoes || []); })
        .catch(function () { pronto([]); });
    }, 500);
  }
  function freteEscolhido() { return (fretes || []).filter(function (o) { return o.id === freteSel; })[0] || null; }
  function desenharFretes() {
    $("#frete-aviso").textContent = !freteChave ? "Preencha o CEP para ver o valor." : !fretes ? "Calculando o frete…" :
      fretes.length ? "" : "Não consegui calcular o frete agora. Envie o pedido: a loja informa o valor antes de enviar.";
    $("#frete-opcoes").innerHTML = (fretes || []).map(function (o) {
      return '<button type="button" data-frete="' + esc(o.id) + '"' + (o.id === freteSel ? ' class="sel"' : "") + ">" + esc(o.nome) + " · " + brl(o.preco) +
        (o.prazo ? "<small>até " + o.prazo + (o.prazo === 1 ? " dia útil" : " dias úteis") + "</small>" : "") + "</button>";
    }).join("");
  }
  /* Preço do frete mudou entre a tela e o envio: cota de novo. */
  function recotar(j) { if (j && j.frete) { freteChave = ""; buscarFrete(); } }
  function nomeTaxa() { return entrega === "retirada" ? "Retirada na loja" : entrega === "correios" ? "Frete" : "Entrega"; }

  function taxa(bairro) {
    if (entrega === "retirada") return 0;
    if (entrega === "correios") { var o = freteEscolhido(); return o ? o.preco : null; }
    if (C.taxas) { // tabela de bairros do painel
      var alvo = slug(bairro || "").replace(/^-|-$/g, "");
      for (var i = 0; i < C.taxas.bairros.length; i++) if (slug(C.taxas.bairros[i].nome).replace(/^-|-$/g, "") === alvo) return Number(C.taxas.bairros[i].taxa);
      if (alvo && C.taxas.outros !== null) return Number(C.taxas.outros);
    }
    var t = C.taxaEntrega;
    if (t === null || t === undefined) return null;
    if (typeof t === "number") return t;
    var b = slug(bairro || "");
    for (var nome in t) if (slug(nome) === b) return t[nome];
    return null;
  }

  function atualizar() {
    salvar(P + "carrinho", carrinho);
    var n = totalItens();
    $("#barra-carrinho").hidden = n === 0;
    $("#barra-qtd").textContent = n;
    $("#barra-total").textContent = brl(subtotal());
    desenharLista();
    if (!$("#painel").hidden) desenharPedido();
    if (emSugestoes()) desenharSugestoes();
  }

  /* ---------- Tela de sugestões (antes de fechar o pedido) ---------- */
  function produtosSugestao() { return produtos.filter(function (p) { return p.sug === 1 || p.sug === 2; }); }
  function emSugestoes() { var s = $("#sugestoes"); return !!s && !s.hidden; }
  function desenharSugestoes() {
    $("#sug-titulo").textContent = C.sugTitulo || "Que tal levar também?";
    $("#sug-texto").textContent = C.sugTexto || "";
    $("#sug-texto").hidden = !C.sugTexto;
    $("#sug-lista").innerHTML = produtosSugestao().map(linhaProduto).join("");
  }
  function mostrarSugestoes(sim) {
    $("#sugestoes").hidden = !sim;
    $("#sug-continuar").hidden = !sim;
    $("#itens").hidden = sim; $("#form").hidden = sim; $("#enviar").hidden = sim;
    $(".linha-total").hidden = sim;
    if (sim) desenharSugestoes();
    $(".painel-corpo").scrollTop = 0;
  }

  /* ---------- Painel do pedido ---------- */
  function desenharPedido() {
    var chaves = Object.keys(carrinho);
    if (!$("#pronto").hidden || !$("#pagar").hidden) return;
    if (!chaves.length) { fecharPainel(); return; }
    $("#itens").innerHTML = chaves.map(function (k) {
      var it = carrinho[k];
      return '<li><span class="nome">' + esc(it.nome) + "<small>" + brl(it.preco) + " cada</small></span>" +
        '<span class="ctrl"><button type="button" class="menos" data-chave="' + esc(k) + '" data-delta="-1" aria-label="Tirar um">−</button>' +
        '<span class="n">' + it.qtd + '</span><button type="button" class="mais" data-chave="' + esc(k) + '" data-delta="1" aria-label="Adicionar um">+</button></span>' +
        '<span class="valor">' + brl(it.preco * it.qtd) + "</span></li>";
    }).join("");
    buscarFrete();
    if (entrega === "correios") desenharFretes();
    var t = taxa($("#form").bairro.value), falta = entrega === "correios" ? " + frete" : " + entrega";
    $("#r-taxa").previousElementSibling.textContent = nomeTaxa();
    $("#r-sub").textContent = brl(subtotal());
    $("#r-taxa").textContent = t === null ? "a combinar" : t === 0 ? "grátis" : brl(t);
    $("#r-total").textContent = brl(subtotal() + (t || 0)) + (t === null ? falta : "");
    $("#aviso-taxa").hidden = entrega === "correios" || !(ONLINE[pagamento] && t === null);
    if (!$("#enviar").disabled) $("#enviar").textContent = textoEnviar();
    $("#rodape-total").textContent = brl(subtotal() + (t || 0)) + (t === null ? falta : "");
  }

  function abrirPainel() {
    $("#painel").hidden = false;
    document.body.style.overflow = "hidden";
    if ($("#sugestoes")) mostrarSugestoes(!sugVista && produtosSugestao().length > 0);
    desenharPedido();
  }
  function fecharPainel() {
    if (!$("#pagar").hidden) { sairPagamento(); atualizar(); }
    if (!$("#pronto").hidden) {
      $("#pronto").hidden = true; $("#form").hidden = false; $("#itens").hidden = false;
      $("#painel-rodape").hidden = false;
      atualizar();
    }
    $("#painel").hidden = true;
    document.body.style.overflow = "";
  }

  function desenharPagamentos() {
    var lista = formasDisponiveis();
    if (lista.indexOf(pagamento) < 0) pagamento = "";
    $("#pagamentos").innerHTML = lista.map(function (f) {
      return '<button type="button" data-pag="' + esc(f) + '"' + (f === pagamento ? ' class="sel"' : "") + ">" + esc(f) + "</button>";
    }).join("");
  }
  /* Online primeiro. Com o Pix online ligado, o Pix por chave (com comprovante) sai para não confundir. */
  var ONLINE = { "Pix (QR code)": "pix", "Cartão de crédito online": "cartao" };
  function formasDisponiveis() {
    var f = C.formas || { entrega: true };
    var online = Object.keys(ONLINE).filter(function (k) { return f[ONLINE[k]]; });
    var fora = f.entrega ? C.formasPagamento.filter(function (x) { return !(f.pix && x === "Pix"); }) : [];
    if (entrega === "retirada") fora = fora.map(function (x) { return x.replace("na entrega", "na retirada"); });
    // Pelos Correios não dá para receber na porta: sem pagamento online, é Pix por chave ou combinado com a loja.
    if (entrega === "correios") fora = f.entrega ? (C.chavePix && fora.indexOf("Pix") >= 0 ? ["Pix"] : []).concat("Combinar com a loja") : [];
    return online.concat(fora);
  }
  function escolherPagamento(f) {
    pagamento = f;
    Array.prototype.forEach.call(document.querySelectorAll("[data-pag]"), function (b) {
      b.classList.toggle("sel", b.getAttribute("data-pag") === f);
    });
    $("#campo-troco").hidden = f !== "Dinheiro";
    $("#campo-email").hidden = !ONLINE[f];
    $("#aviso-envio").textContent = ONLINE[f] ? "No próximo passo você paga. A loja recebe o pedido assim que o pagamento for confirmado." : avisoWhats;
    $("#enviar").textContent = textoEnviar();
    desenharPedido();
    desenharPix();
  }

  var avisoWhats = $("#aviso-envio").textContent;
  function textoEnviar() {
    if (!ONLINE[pagamento]) return "Enviar pedido pelo WhatsApp";
    return taxa($("#form").bairro.value) === null ? "Enviar pedido" : "Ir para o pagamento";
  }

  function desenharPix() {
    var mostrar = pagamento === "Pix" && !!C.chavePix;
    $("#campo-pix").hidden = !mostrar;
    if (!mostrar) return;
    $("#pix-chave").textContent = C.chavePix;
    $("#pix-nome").textContent = C.pixNome ? "Em nome de " + C.pixNome : "";
    $("#pix-nome").hidden = !C.pixNome;
    $("#pix-copiar").textContent = "Copiar";
  }

  function copiarPix(b, chave) {
    var ok = function () { b.textContent = "Copiado ✓"; };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(chave).then(ok, copiaAntiga);
    } else copiaAntiga();
    function copiaAntiga() {
      var t = document.createElement("textarea");
      t.value = chave; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
      document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); ok(); } catch (e) { b.textContent = "Segure para copiar"; }
      document.body.removeChild(t);
    }
  }

  /* ---------- Cliente que já comprou ---------- */
  function preencherCliente(d) {
    if (!d) return;
    var f = $("#form");
    if (d.endereco && !d.rua) d.rua = d.endereco; // dados salvos na versão anterior
    ["nome", "cep", "rua", "numero", "bairro", "complemento", "referencia", "nascimento", "email"].forEach(function (c) {
      if (d[c] && f[c] && !f[c].value) f[c].value = d[c];
    });
    if (d.cidade && soDigitos(d.cep) === soDigitos(f.cep.value)) cidade = d.cidade;
    desenharPedido();
  }

  function buscarCliente() {
    var tel = soDigitos($("#form").telefone.value);
    if (tel.length < 10) return;
    var local = carregar(P + "cliente");
    // Só usa o que já está salvo neste celular: a planilha não entrega dados de cliente pelo telefone (segurança).
    if (local && soDigitos(local.telefone) === tel) preencherCliente(local);
  }

  /* ---------- CEP e data de nascimento ---------- */
  function nascimentoValido(v) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v);
    if (!m) return false;
    var dia = +m[1], mes = +m[2], ano = +m[3];
    var data = new Date(ano, mes - 1, dia);
    var hoje = new Date();
    return data.getDate() === dia && data.getMonth() === mes - 1 &&
      ano >= hoje.getFullYear() - 110 && data <= hoje;
  }

  var ultimoCep = "";
  function buscarCep() {
    var f = $("#form");
    var cep = soDigitos(f.cep.value).slice(0, 8);
    f.cep.value = cep.length > 5 ? cep.slice(0, 5) + "-" + cep.slice(5) : cep;
    if (entrega === "correios") desenharPedido();
    if (cep.length !== 8 || cep === ultimoCep) return;
    ultimoCep = cep; cidade = "";
    var st = $("#cep-status");
    st.textContent = "Buscando endereço…";
    fetch("https://viacep.com.br/ws/" + cep + "/json/")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || j.erro) { st.textContent = "CEP não encontrado. Preencha o endereço abaixo."; return; }
        cidade = j.localidade ? j.localidade + "/" + j.uf : "";
        if (j.logradouro) f.rua.value = j.logradouro;
        if (j.bairro) f.bairro.value = j.bairro;
        st.textContent = (j.localidade ? j.localidade + "/" + j.uf : "") + (j.logradouro ? "" : " · CEP geral da cidade, preencha a rua");
        desenharPedido();
        (j.logradouro ? f.numero : f.rua).focus();
      })
      .catch(function () { st.textContent = "Não consegui buscar o CEP agora. Preencha o endereço abaixo."; });
  }

  function mascaraNascimento() {
    var f = $("#form");
    var v = soDigitos(f.nascimento.value).slice(0, 8);
    f.nascimento.value = v.length > 4 ? v.slice(0, 2) + "/" + v.slice(2, 4) + "/" + v.slice(4)
      : v.length > 2 ? v.slice(0, 2) + "/" + v.slice(2) : v;
  }

  /* ---------- Envio ---------- */
  function montarMensagem(numero, d, t) {
    var linhas = [];
    linhas.push("*Pedido " + (numero ? "#" + numero + " " : "") + "· " + C.nomeLoja + "*");
    linhas.push("");
    Object.keys(carrinho).forEach(function (k) {
      var it = carrinho[k];
      linhas.push(it.qtd + "x " + it.nome + " — " + brl(it.preco * it.qtd));
    });
    linhas.push("");
    linhas.push("Produtos: " + brl(subtotal()));
    var o = freteEscolhido();
    if (entrega === "retirada") linhas.push("*Retirada na loja*");
    else linhas.push(nomeTaxa() + (entrega === "correios" ? " (" + (o ? o.nome : "Correios") + ")" : "") + ": " + (t === null ? "a combinar" : brl(t)));
    linhas.push("*Total: " + brl(subtotal() + (t || 0)) + (t === null ? (entrega === "correios" ? " + frete" : " + entrega") : "") + "*");
    linhas.push("");
    linhas.push("*Cliente:* " + d.nome);
    if (entrega !== "retirada") linhas.push("*Endereço:* " + d.endereco + (d.complemento ? ", " + d.complemento : "") + " — " + d.bairro + (entrega === "correios" && d.cidade ? ", " + d.cidade : "") + (d.cep ? " (CEP " + d.cep + ")" : ""));
    if (d.referencia && entrega !== "retirada") linhas.push("*Referência:* " + d.referencia);
    linhas.push("*Pagamento:* " + d.pagamento + (d.troco ? " (troco para R$ " + d.troco + ")" : ""));
    if (d.obs) linhas.push("*Obs.:* " + d.obs);
    return linhas.join("\n");
  }

  function enviar(ev) {
    ev.preventDefault();
    var f = $("#form");
    var d = {
      telefone: f.telefone.value.trim(), nome: f.nome.value.trim(), cep: f.cep.value.trim(), cidade: cidade,
      rua: f.rua.value.trim(), numero: f.numero.value.trim(),
      bairro: f.bairro.value.trim(), complemento: f.complemento.value.trim(), referencia: f.referencia.value.trim(),
      nascimento: f.nascimento.value.trim(), email: f.email.value.trim(),
      pagamento: pagamento, troco: pagamento === "Dinheiro" ? f.troco.value.trim() : "", obs: f.obs.value.trim()
    };
    d.endereco = d.rua + (d.numero ? ", " + d.numero : "");
    var erro = "";
    if (soDigitos(d.telefone).length < 10) erro = "Informe seu WhatsApp com DDD.";
    else if (!d.nome) erro = "Informe seu nome.";
    else if (entrega === "correios" && soDigitos(d.cep).length !== 8) erro = "Informe o CEP para calcular o frete.";
    else if (entrega !== "retirada" && (!d.rua || !d.numero || !d.bairro)) erro = "Informe rua, número e bairro.";
    else if (d.nascimento && !nascimentoValido(d.nascimento)) erro = "Data de nascimento: use dia/mês/ano, ex.: 15/08/1990.";
    else if (entrega === "correios" && !fretes) erro = "Só um instante: estou calculando o frete.";
    else if (!d.pagamento) erro = "Escolha a forma de pagamento.";
    else if (ONLINE[pagamento] && !/^[a-z0-9][\w.+-]*@[a-z0-9.-]+\.[a-z]{2,}$/i.test(d.email)) erro = "Informe seu e-mail. O Mercado Pago pede para gerar o pagamento.";
    else if (C.pedidoMinimo && subtotal() < C.pedidoMinimo) erro = "O pedido mínimo é " + brl(C.pedidoMinimo) + ".";
    $("#erro").textContent = erro;
    if (erro) return;
    if (C.demo) { avisoDemo("Aqui o pedido chegaria no WhatsApp e no painel da loja, com som de aviso. Nesta página de demonstração nada é enviado nem cobrado."); return; }

    salvar(P + "cliente", d);
    var t = taxa(d.bairro), como = { entrega: entrega, frete: entrega === "correios" ? freteSel : "" };
    var itens = Object.keys(carrinho).map(function (k) { return carrinho[k]; });
    var btn = $("#enviar");
    if (ONLINE[pagamento]) { enviarOnline(d, itens, btn, como, t); return; }
    btn.disabled = true;
    btn.textContent = "Preparando seu pedido…";
    // Loja que não vende esgotado: a planilha confirma o estoque antes de o cliente ir para o WhatsApp.
    if ((C.bloqueia || entrega === "correios") && C.apiUrl) { // no frete, a planilha também confirma o valor
      var tent = tentativaDe([d, itens, como, t]);
      fetch(C.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ acao: "pedido", pid: tent.pid, cliente: d, itens: itens, entrega: como.entrega, frete: como.frete, taxa: t, origem: "cardapio" }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !j.ok) {
            btn.disabled = false; btn.textContent = textoEnviar();
            $("#erro").textContent = j && j.mostrar ? j.erro : "Não consegui registrar o pedido. Tente de novo.";
            if (j && j.estoque) carregarProdutosDaPlanilha(true);
            recotar(j);
            return;
          }
          localStorage.removeItem(P + "tentativa");
          mostrarPronto(j.numero);
        })
        .catch(function () { btn.disabled = false; btn.textContent = textoEnviar(); $("#erro").textContent = "Sem resposta da loja. Confira sua internet e tente de novo."; });
      return;
    }
    var pedido = { acao: "pedido", pid: novoPid(), criado: Date.now(), cliente: d, itens: itens, subtotal: subtotal(), entrega: como.entrega, frete: como.frete, taxa: t, origem: "cardapio" };

    // Mostra a tela final na hora; o número do pedido entra na mensagem assim que a planilha responde.
    function linkWhats(numero) {
      textoWhats = montarMensagem(numero, d, t);
      $("#link-whats").href = "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(textoWhats);
      $("#pronto-num").textContent = numero ? "Pedido #" + numero : "Pedido pronto";
    }
    function mostrarPronto(numero) {
      linkWhats(numero);
      $("#form").hidden = true;
      $("#itens").hidden = true;
      $("#pronto").hidden = false;
      $("#painel-rodape").hidden = true;
      carrinho = {};
      salvar(P + "carrinho", carrinho);
      sugVista = false;
      btn.disabled = false;
      btn.textContent = "Enviar pedido pelo WhatsApp";
    }
    mostrarPronto("");

    if (!C.apiUrl) return;
    salvar(P + "pendente", pedido); // fica guardado até a planilha confirmar (internet ruim, troca de app…)
    gravarPedido(pedido, function (numero) { linkWhats(numero); });
  }

  /* ---------- Pagamento online ---------- */
  function tentativaDe(pedido) {
    var assinatura = JSON.stringify(pedido), tent = carregar(P + "tentativa");
    if (!tent || tent.assinatura !== assinatura) { tent = { pid: novoPid(), assinatura: assinatura }; salvar(P + "tentativa", tent); }
    return tent;
  }
  var pagPid = "", pagTimer = 0, pagInicio = 0, pagFinal = false, pagTela = "";
  function enviarOnline(d, itens, btn, como, t) {
    // O código do pedido é o mesmo enquanto o carrinho não muda: se a internet cair e o cliente tentar de novo, não duplica.
    var tent = tentativaDe([d, itens, como, t]);
    btn.disabled = true;
    btn.textContent = "Preparando o pagamento…";
    var falha = function (msg) { $("#erro").textContent = msg; btn.disabled = false; btn.textContent = textoEnviar(); };
    fetch(C.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ acao: "pedido", pid: tent.pid, online: ONLINE[pagamento], cliente: d, itens: itens, entrega: como.entrega, frete: como.frete, taxa: t, origem: "cardapio" }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) { falha(j && j.mostrar ? j.erro : "Não consegui registrar o pedido. Tente de novo."); if (j && j.estoque) carregarProdutosDaPlanilha(true); recotar(j); return; }
        localStorage.removeItem(P + "tentativa");
        carrinho = {};
        sugVista = false;
        btn.disabled = false;
        abrirPagamento(tent.pid);
        atualizar();
      })
      .catch(function () { falha("Sem resposta da loja. Confira sua internet e tente de novo."); });
  }

  function abrirPagamento(pid) {
    pagPid = pid; pagInicio = Date.now(); pagFinal = false; pagTela = "";
    salvar(P + "pagando", { pid: pid, em: Date.now() });
    $("#painel").hidden = false;
    document.body.style.overflow = "hidden";
    if ($("#sugestoes")) mostrarSugestoes(false);
    ["#form", "#itens", "#painel-rodape", "#pronto"].forEach(function (s) { $(s).hidden = true; });
    $("#pagar").hidden = false;
    $("#painel-titulo").textContent = "Pagamento";
    $("#pagar").innerHTML = '<p class="pag-espera">Preparando o pagamento…</p>';
    $(".painel-corpo").scrollTop = 0;
    consultarPagamento();
  }
  function sairPagamento() {
    clearTimeout(pagTimer);
    pagPid = "";
    $("#pagar").hidden = true;
    $("#painel-titulo").textContent = "Seu pedido";
    $("#form").hidden = false; $("#itens").hidden = false; $("#painel-rodape").hidden = false;
    if (/[?&]pagar=/.test(location.search)) history.replaceState(null, "", enderecoLimpo());
    desenharPendente();
  }
  function consultarPagamento() {
    clearTimeout(pagTimer);
    var pid = pagPid;
    if (!pid) return;
    fetch(api("acao=pagamento&pid=") + encodeURIComponent(pid))
      .then(function (r) { return r.json(); })
      .then(function (j) { if (pid === pagPid) mostrarPagamento(j); })
      .catch(function () {})
      .then(function () {
        if (pid !== pagPid || pagFinal || document.hidden) return;
        var passou = Date.now() - pagInicio;
        if (passou < 40 * 60000) pagTimer = setTimeout(consultarPagamento, passou < 180000 ? 5000 : 12000);
      });
  }
  function novoPagamento(forma) {
    clearTimeout(pagTimer);
    pagTela = ""; pagInicio = Date.now();
    var pid = pagPid;
    $("#pagar").innerHTML = '<p class="pag-espera">Preparando o pagamento…</p>';
    fetch(C.apiUrl, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ acao: "pagar_de_novo", pid: pid, forma: forma }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (pid === pagPid) { if (j.ok) mostrarPagamento(j); else $("#pagar").innerHTML = '<p class="pag-espera">' + esc(j.erro || "Tente de novo.") + "</p>"; } })
      .catch(function () {})
      .then(function () { if (pid === pagPid && !pagFinal) pagTimer = setTimeout(consultarPagamento, 5000); });
  }

  function mostrarPagamento(j) {
    var h = "", cab = "", tela;
    if (!j || !j.ok) { tela = "nada"; pagFinal = true; localStorage.removeItem(P + "pagando"); h = "<h3>Pedido não encontrado</h3><p>Fale com a loja pelo WhatsApp.</p>" + botaoLoja("Olá! Preciso de ajuda com meu pedido."); }
    else {
      cab = '<p class="pag-num">Pedido #' + j.numero + "</p>" + (j.teste ? '<p class="pag-teste">Modo de teste: nenhum valor é cobrado de verdade.</p>' : "");
      var valor = '<p class="pag-valor">' + brl(j.total) + "</p><p class=\"pag-det\">Produtos " + brl(j.subtotal) + " · " + (j.entrega === "retirada" ? "Retirada na loja" : (j.entrega === "correios" ? "Frete " : "Entrega ") + (j.taxa ? brl(j.taxa) : "grátis")) + "</p>";
      var outra = j.forma === "pix" ? "cartao" : "pix";
      var trocar = j.formas && j.formas[outra] ? '<button type="button" class="link" data-novo-pag="' + outra + '">' + (outra === "pix" ? "Prefiro pagar com Pix" : "Prefiro pagar com cartão de crédito") + "</button>" : "";
      if (j.situacao === "Pago" && j.status !== "Cancelado") {
        tela = "pago"; pagFinal = true; localStorage.removeItem(P + "pagando");
        h = '<div class="pag-ok">✓</div><h3>Pagamento confirmado</h3><p>A loja já recebeu seu pedido #' + j.numero + ". Agora é só esperar.</p>" + botaoLoja("Olá! Fiz o pedido #" + j.numero + " e já paguei online.", "Falar com a loja");
      } else if (j.status === "Cancelado" || j.situacao === "Devolvido" || j.situacao === "Contestado" || j.situacao === "Conferir") {
        tela = "cancelado"; pagFinal = true; localStorage.removeItem(P + "pagando");
        h = cab + "<h3>" + (j.status === "Cancelado" ? "Pedido cancelado" : "Precisamos conferir este pagamento") + "</h3><p>" + (j.situacao === "Pago" ? "O pagamento foi feito. A loja vai cuidar da devolução." : "Fale com a loja pelo WhatsApp.") + "</p>" + botaoLoja("Olá! É sobre o pedido #" + j.numero + ".");
      } else if (j.status === "Novo") {
        tela = "taxa";
        h = cab + "<h3>Pedido recebido</h3><p>A loja vai informar " + (j.entrega === "correios" ? "o frete" : "a taxa de entrega do seu bairro") + " e mandar o link de pagamento no seu WhatsApp. Se preferir, deixe esta tela aberta: o pagamento aparece aqui.</p>" + botaoLoja("Olá! Fiz o pedido #" + j.numero + " e estou esperando " + (j.entrega === "correios" ? "o frete" : "a taxa de entrega") + ".", "Falar com a loja");
      } else if (j.status === "Não pago" || j.situacao === "Vencido") {
        tela = "vencido";
        h = cab + valor + "<h3>O pagamento não foi concluído</h3><p>O prazo acabou ou o cartão não passou. Se você já pagou, espere um minuto nesta tela.</p>" + '<button type="button" class="enviar" data-novo-pag="' + j.forma + '">Tentar de novo</button>' + trocar;
      } else if (j.cobranca && j.forma === "pix") {
        tela = "pix" + j.cobranca.copia;
        h = cab + valor + (/^[A-Za-z0-9+\/=\s]+$/.test(j.cobranca.imagem) ? '<img class="pag-qr" alt="QR code do Pix" src="data:image/png;base64,' + j.cobranca.imagem + '">' : "") +
          '<button type="button" class="enviar" id="pag-copiar" data-copia="' + esc(j.cobranca.copia) + '">Copiar código Pix</button>' +
          "<p>Abra o app do seu banco, escolha <strong>Pix copia e cola</strong> e cole o código. Vale por 30 minutos.</p>" +
          '<p class="pag-espera">Esperando o pagamento…</p>' + trocar;
      } else if (j.cobranca && /^https:\/\/[a-z0-9.-]*\.?mercadopago\.com(\.br)?\//i.test(j.cobranca.url || "")) {
        tela = "cartao" + j.cobranca.url;
        h = cab + valor + '<a class="enviar" href="' + esc(j.cobranca.url) + '">Pagar com cartão</a><p>Os dados do cartão são digitados na página segura do Mercado Pago. Depois você volta para cá.</p><p class="pag-espera">Esperando o pagamento…</p>' + trocar;
      } else if (j.falhou) {
        tela = "falhou";
        h = cab + valor + "<h3>Não consegui gerar o pagamento</h3><p>Seu pedido está guardado.</p>" + '<button type="button" class="enviar" data-novo-pag="' + j.forma + '">Tentar de novo</button>' + trocar + botaoLoja("Olá! Não consegui pagar o pedido #" + j.numero + ".", "Falar com a loja");
      } else tela = pagTela || "espera";
    }
    if (tela === pagTela || (tela === "espera" && !h)) return; // não redesenha à toa (o cliente pode estar copiando o código)
    pagTela = tela;
    $("#pagar").innerHTML = h + '<button type="button" class="link" data-fechar>Voltar ao ' + (C.catalogo || "cardápio") + "</button>";
  }
  function botaoLoja(msg, texto) {
    return '<a class="enviar claro" target="_blank" rel="noopener" href="https://wa.me/' + C.whatsapp + "?text=" + encodeURIComponent(msg) + '">' + (texto || "Falar com a loja") + "</a>";
  }
  /* Faixa para voltar ao pagamento de quem fechou a tela sem pagar. */
  function pagando() {
    var g = carregar(P + "pagando");
    if (g && Date.now() - g.em > 3 * 3600 * 1000) { localStorage.removeItem(P + "pagando"); return null; }
    return g;
  }
  function desenharPendente() { $("#faixa-pagar").hidden = !pagando(); }

  /* ---------- Gravação do pedido na planilha (com reenvio) ---------- */
  var textoWhats = "";
  function novoPid() {
    var a = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }
  function gravarPedido(pedido, aoGravar) {
    if (!C.apiUrl) return;
    fetch(C.apiUrl, { method: "POST", keepalive: true, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(pedido) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j) return;
        var pend = carregar(P + "pendente");
        if (pend && pend.pid === pedido.pid) localStorage.removeItem(P + "pendente"); // gravado (ou recusado de vez)
        if (j.ok && j.numero && aoGravar) aoGravar(j.numero);
        if (!j.ok && j.mostrar && !$("#pronto").hidden) $("#pronto-num").textContent = j.erro;
      })
      .catch(function () {}); // sem internet: tenta de novo quando o cliente voltar para a página
  }
  /* Se o celular saiu da página antes da resposta, manda de novo (a planilha não duplica: usa o código do pedido). */
  function reenviarPendente() {
    var pend = carregar(P + "pendente");
    if (!pend || !pend.pid) return;
    if (Date.now() - (pend.criado || 0) > 5 * 3600 * 1000) { localStorage.removeItem(P + "pendente"); return; }
    gravarPedido(pend, function (numero) { if (!$("#pronto").hidden) $("#pronto-num").textContent = "Pedido #" + numero; });
  }
  /* Ao tocar no botão do WhatsApp: garante a gravação do pedido (sendBeacon sobrevive à troca de app) e segue o link wa.me normal. */
  function abrirWhats() {
    var pend = carregar(P + "pendente");
    if (pend && navigator.sendBeacon) {
      try { navigator.sendBeacon(C.apiUrl, new Blob([JSON.stringify(pend)], { type: "text/plain;charset=utf-8" })); } catch (err) {}
    }
  }

  /* ---------- Rodapé VRAG ---------- */
  function desenharRodape() {
    var v = C.vrag;
    var msg = encodeURIComponent("Olá! Vi " + (C.central ? "a página de " : "o cardápio do ") + C.nomeLoja + " e quero saber mais sobre a VRAG.");
    $("#rodape-vrag").innerHTML =
      '<a href="https://wa.me/' + v.whatsapp + "?text=" + msg + '" target="_blank" rel="noopener">' +
      '<img src="../assets/logo-vrag.png" alt="VRAG Consultoria" loading="lazy">' +
      "<span>" + esc(v.frase) + "<br><strong>Fale com a VRAG Consultoria</strong> · <span class=\"fone\">" + esc(v.telefone) + "</span></span></a>";
  }

  /* ---------- Produtos da planilha ---------- */
  /* Preço ou produto pode ter mudado no painel (ou esgotado): o carrinho guardado segue a lista atual. */
  function acertarCarrinho() {
    var porId = {};
    produtos.forEach(function (p) { porId[p.id] = p; });
    Object.keys(carrinho).forEach(function (k) {
      var it = carrinho[k], p = porId[it.id];
      var v = p && varianteDe(p, it.variante);
      if (!p || p.fim || p.consultar || (it.variante === "troca" && !p.troca) || (p.vars ? !v || v.fim : /~/.test(it.variante))) { delete carrinho[k]; return; }
      var novo = dadosItem(p, it.variante);
      it.preco = novo.preco; it.nome = novo.nome;
    });
    salvar(P + "carrinho", carrinho);
  }

  /* ---------- Lojas da central: nome, logo, cores e palavras vêm da planilha da loja ---------- */
  function vestirLoja(cfg) {
    C.nomeLoja = cfg.nome_loja || C.nomeLoja; C.whatsapp = cfg.whatsapp || C.whatsapp;
    var t = cfg.textos || {}, r = document.documentElement.style;
    document.title = C.nomeLoja + " · " + (t.catalogo || "Catálogo");
    Object.keys(cfg.tema || {}).forEach(function (k) { r.setProperty(k, cfg.tema[k]); });
    if (cfg.tema) document.querySelector("meta[name=theme-color]").content = cfg.tema["--azul-noite"];
    $("#logo").hidden = !cfg.logo_url; $("#nome-loja").hidden = !!cfg.logo_url;
    if (cfg.logo_url && $("#logo").getAttribute("src") !== cfg.logo_url) $("#logo").src = cfg.logo_url;
    $("#logo").alt = C.nomeLoja; $("#nome-loja").textContent = C.nomeLoja;
    $("#slogan").textContent = cfg.slogan || ""; $("#slogan").hidden = !cfg.slogan;
    document.body.classList.toggle("vitrine", !!t.vitrine);
    marcarDemo(!!cfg.demo);
    if (t.obs) $("#form").obs.placeholder = t.obs;
    C.catalogo = (t.catalogo || "catálogo").toLowerCase();
    C.vrag.frase = "Quer um " + C.catalogo + " assim no seu negócio?";
    Array.prototype.forEach.call(document.querySelectorAll("[data-voltar]"), function (b) { b.textContent = "Voltar ao " + C.catalogo; });
    desenharRodape();
  }
  /** Faixa no topo e fora do Google enquanto for demonstração. */
  function marcarDemo(sim) {
    C.demo = sim;
    var f = $("#faixa-demo"), m = $("meta[name=robots]");
    if (sim && !f) { f = document.createElement("p"); f.id = "faixa-demo"; f.className = "faixa-demo"; f.textContent = "Demonstração feita pela VRAG. Não recebe pedidos."; document.body.insertBefore(f, document.body.firstChild); }
    if (!sim && f) f.remove();
    if (sim && !m) { m = document.createElement("meta"); m.name = "robots"; m.content = "noindex"; document.head.appendChild(m); }
    if (!sim && m) m.remove();
  }
  function lojaFora() {
    try { localStorage.removeItem(P + "loja"); localStorage.removeItem(P + "produtos"); } catch (e) {}
    document.body.innerHTML = '<div class="aviso-loja"><h1>Esta loja não está no ar</h1><p>Confira o endereço com a loja.</p></div>';
  }

  function carregarProdutosDaPlanilha(manterCarrinho) {
    if (!C.apiUrl) return;
    fetch(api("acao=produtos"))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (C.central && j && j.erro === "loja") { lojaFora(); return; }
        if (C.central && j && j.config) { salvar(P + "loja", j.config); vestirLoja(j.config); }
        if (j && j.config) {
          C.bloqueia = !!j.config.bloqueia;
          if (j.config.chave_pix) C.chavePix = String(j.config.chave_pix);
          if (j.config.pix_nome) C.pixNome = String(j.config.pix_nome);
          C.sugTitulo = j.config.sugestao_titulo || "";
          C.sugTexto = j.config.sugestao_texto || "";
          desenharPix();
        }
        if (j && j.ok && j.formas) {
          C.formas = j.formas;
          C.taxas = j.taxas && (j.taxas.bairros.length || j.taxas.outros !== null) ? j.taxas : null;
          C.entregas = j.entregas;
          escolherEntrega(entrega);
        }
        if (j && j.ok && j.produtos && j.produtos.length) {
          produtos = j.produtos;
          salvar(P + "produtos", produtos);
          if (manterCarrinho !== true) acertarCarrinho(); // com o pedido na tela, o cliente tira o item que esgotou
          desenharCategorias();
          atualizar();
        }
      })
      .catch(function () { if (C.central && !produtos.length) $("#lista").innerHTML = '<p class="vazio">Não consegui carregar os produtos. Confira sua internet e abra de novo.</p>'; });
  }

  /* ---------- Eventos ---------- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button, [data-fechar], [data-fechar-troca]");
    if (!b && e.target.closest(".vitrine .produto .foto")) b = e.target.closest(".produto").querySelector("[data-acao=mais],[data-acao=consultar]"); // na vitrine, tocar na foto também escolhe
    if (!b) return;
    if (b.hasAttribute("data-fechar")) { fecharPainel(); return; }
    if (b.hasAttribute("data-fechar-troca")) { $("#troca").hidden = true; return; }
    if (b.id === "barra-carrinho") { abrirPainel(); return; }
    if (b.id === "sug-continuar") { sugVista = true; mostrarSugestoes(false); desenharPedido(); return; }
    if (b.id === "pix-copiar") { copiarPix(b, C.chavePix); return; }
    if (b.id === "pag-copiar") { copiarPix(b, b.getAttribute("data-copia")); return; }
    if (b.id === "faixa-pagar") { var g = pagando(); if (g) abrirPagamento(g.pid); return; }
    if (b.hasAttribute("data-novo-pag")) { novoPagamento(b.getAttribute("data-novo-pag")); return; }
    if (b.hasAttribute("data-entrega")) { escolherEntrega(b.getAttribute("data-entrega")); return; }
    if (b.hasAttribute("data-frete")) { freteSel = b.getAttribute("data-frete"); desenharPedido(); return; }
    if (b.hasAttribute("data-pag")) { escolherPagamento(b.getAttribute("data-pag")); return; }
    if (b.hasAttribute("data-chave")) { mudar(b.getAttribute("data-chave"), +b.getAttribute("data-delta")); return; }
    var art = b.closest(".produto");
    if (!art) return;
    var p = produtos.filter(function (x) { return x.id === art.getAttribute("data-id"); })[0];
    if (!p) return;
    if (p.consultar) { consultar(p); return; }
    if (b.getAttribute("data-acao") === "menos") { tirarUm(p.id); return; }
    if (p.fim) return;
    if (p.vars) { abrirEscolha(p); return; }
    if (p.troca) {
      $("#troca-titulo").textContent = p.nome;
      $("#troca-sim").innerHTML = "Sim, tenho garrafa para trocar <strong>" + brl(p.troca) + "</strong>";
      $("#troca-nao").innerHTML = "Não, quero com a garrafa <strong>" + brl(p.preco) + "</strong>";
      $("#troca-sim").onclick = function () { $("#troca").hidden = true; adicionar(p, "troca"); };
      $("#troca-nao").onclick = function () { $("#troca").hidden = true; adicionar(p, "garrafa"); };
      $("#troca").hidden = false;
      return;
    }
    adicionar(p);
  });

  $("#busca").addEventListener("input", desenharLista);
  $("#link-whats").addEventListener("click", abrirWhats);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { reenviarPendente(); if (pagPid && !pagFinal) consultarPagamento(); } });
  $("#form").addEventListener("submit", enviar);
  $("#form").telefone.addEventListener("blur", buscarCliente);
  $("#form").bairro.addEventListener("input", desenharPedido);
  $("#form").cep.addEventListener("input", buscarCep);
  $("#form").nascimento.addEventListener("input", mascaraNascimento);

  // Destaca a categoria visível
  var links = function () { return document.querySelectorAll(".categorias a"); };
  window.addEventListener("scroll", function () {
    var atual = "";
    document.querySelectorAll(".secao").forEach(function (s) { if (s.getBoundingClientRect().top < 120) atual = s.id; });
    Array.prototype.forEach.call(links(), function (a) { a.classList.toggle("ativa", a.getAttribute("href") === "#" + atual); });
  }, { passive: true });

  // Início
  if (C.central) { var guardada = carregar(P + "loja"); if (guardada) vestirLoja(guardada); }
  montarEntrega();
  var cli = carregar(P + "cliente");
  if (cli) { preencherCliente(cli); $("#form").telefone.value = cli.telefone || ""; }
  desenharCategorias();
  desenharPagamentos();
  desenharRodape();
  atualizar();
  if (C.central && !produtos.length) $("#lista").innerHTML = '<p class="vazio">Carregando…</p>';
  carregarProdutosDaPlanilha();
  reenviarPendente();
  desenharPendente();
  // Link de pagamento mandado pela loja, ou volta da página do cartão.
  var volta = /[?&]pagar=([a-z0-9]{16,40})/i.exec(location.search);
  if (volta) abrirPagamento(volta[1]);
})();
