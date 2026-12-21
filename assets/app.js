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
    var n = qtdProduto(p.id);
    var preco = p.troca
      ? brl(p.troca) + " <small>com troca · " + brl(p.preco) + " com garrafa</small>"
      : brl(p.preco);
    return '<article class="produto" data-id="' + esc(p.id) + '">' +
      (p.foto ? '<img class="foto" src="' + esc(p.foto) + '" alt="" loading="lazy" onerror="this.remove()">' : "") +
      '<div class="info"><h3>' + esc(p.nome) + "</h3>" +
      (p.desc ? '<p class="desc">' + esc(p.desc) + "</p>" : "") +
      '<div class="preco">' + preco + "</div></div>" +
      '<div class="ctrl">' +
      (n ? '<button class="menos" data-acao="menos" aria-label="Tirar um">−</button><span class="n">' + n + "</span>" : "") +
      '<button class="mais" data-acao="mais" aria-label="Adicionar ' + esc(p.nome) + '">+</button>' +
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
  function adicionar(p, variante) {
    var chave = p.id + (variante ? "|" + variante : "");
    var preco = variante === "troca" ? p.troca : p.preco;
    var nome = p.nome + (variante === "troca" ? " (troca de garrafa)" : variante === "garrafa" ? " (com garrafa)" : "");
    if (!carrinho[chave]) carrinho[chave] = { id: p.id, variante: variante || "", nome: nome, preco: preco, qtd: 0 };
    carrinho[chave].qtd++;
    atualizar();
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

  function taxa(bairro) {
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
    if (!$("#pronto").hidden) return;
    if (!chaves.length) { fecharPainel(); return; }
    $("#itens").innerHTML = chaves.map(function (k) {
      var it = carrinho[k];
      return '<li><span class="nome">' + esc(it.nome) + "<small>" + brl(it.preco) + " cada</small></span>" +
        '<span class="ctrl"><button type="button" class="menos" data-chave="' + esc(k) + '" data-delta="-1" aria-label="Tirar um">−</button>' +
        '<span class="n">' + it.qtd + '</span><button type="button" class="mais" data-chave="' + esc(k) + '" data-delta="1" aria-label="Adicionar um">+</button></span>' +
        '<span class="valor">' + brl(it.preco * it.qtd) + "</span></li>";
    }).join("");
    var t = taxa($("#form").bairro.value);
    $("#r-sub").textContent = brl(subtotal());
    $("#r-taxa").textContent = t === null ? "a combinar" : t === 0 ? "grátis" : brl(t);
    $("#r-total").textContent = brl(subtotal() + (t || 0)) + (t === null ? " + entrega" : "");
    $("#rodape-total").textContent = brl(subtotal() + (t || 0)) + (t === null ? " + entrega" : "");
  }

  function abrirPainel() {
    $("#painel").hidden = false;
    document.body.style.overflow = "hidden";
    if ($("#sugestoes")) mostrarSugestoes(!sugVista && produtosSugestao().length > 0);
    desenharPedido();
  }
  function fecharPainel() {
    if (!$("#pronto").hidden) {
      $("#pronto").hidden = true; $("#form").hidden = false; $("#itens").hidden = false;
      $("#painel-rodape").hidden = false;
      atualizar();
    }
    $("#painel").hidden = true;
    document.body.style.overflow = "";
  }

  function desenharPagamentos() {
    $("#pagamentos").innerHTML = C.formasPagamento.map(function (f) {
      return '<button type="button" data-pag="' + esc(f) + '">' + esc(f) + "</button>";
    }).join("");
  }
  function escolherPagamento(f) {
    pagamento = f;
    Array.prototype.forEach.call(document.querySelectorAll("[data-pag]"), function (b) {
      b.classList.toggle("sel", b.getAttribute("data-pag") === f);
    });
    $("#campo-troco").hidden = f !== "Dinheiro";
    desenharPix();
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

  function copiarPix() {
    var b = $("#pix-copiar");
    var ok = function () { b.textContent = "Copiado ✓"; };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(C.chavePix).then(ok, copiaAntiga);
    } else copiaAntiga();
    function copiaAntiga() {
      var t = document.createElement("textarea");
      t.value = C.chavePix; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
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
    ["nome", "cep", "rua", "numero", "bairro", "complemento", "referencia", "nascimento"].forEach(function (c) {
      if (d[c] && f[c] && !f[c].value) f[c].value = d[c];
    });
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
    if (cep.length !== 8 || cep === ultimoCep) return;
    ultimoCep = cep;
    var st = $("#cep-status");
    st.textContent = "Buscando endereço…";
    fetch("https://viacep.com.br/ws/" + cep + "/json/")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || j.erro) { st.textContent = "CEP não encontrado. Preencha o endereço abaixo."; return; }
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
    linhas.push("Entrega: " + (t === null ? "a combinar" : brl(t)));
    linhas.push("*Total: " + brl(subtotal() + (t || 0)) + (t === null ? " + entrega" : "") + "*");
    linhas.push("");
    linhas.push("*Cliente:* " + d.nome);
    linhas.push("*Endereço:* " + d.endereco + (d.complemento ? ", " + d.complemento : "") + " — " + d.bairro + (d.cep ? " (CEP " + d.cep + ")" : ""));
    if (d.referencia) linhas.push("*Referência:* " + d.referencia);
    linhas.push("*Pagamento:* " + d.pagamento + (d.troco ? " (troco para R$ " + d.troco + ")" : ""));
    if (d.obs) linhas.push("*Obs.:* " + d.obs);
    return linhas.join("\n");
  }

  function enviar(ev) {
    ev.preventDefault();
    var f = $("#form");
    var d = {
      telefone: f.telefone.value.trim(), nome: f.nome.value.trim(), cep: f.cep.value.trim(),
      rua: f.rua.value.trim(), numero: f.numero.value.trim(),
      bairro: f.bairro.value.trim(), complemento: f.complemento.value.trim(), referencia: f.referencia.value.trim(),
      nascimento: f.nascimento.value.trim(),
      pagamento: pagamento, troco: pagamento === "Dinheiro" ? f.troco.value.trim() : "", obs: f.obs.value.trim()
    };
    d.endereco = d.rua + (d.numero ? ", " + d.numero : "");
    var erro = "";
    if (soDigitos(d.telefone).length < 10) erro = "Informe seu WhatsApp com DDD.";
    else if (!d.nome) erro = "Informe seu nome.";
    else if (!d.rua || !d.numero || !d.bairro) erro = "Informe rua, número e bairro.";
    else if (d.nascimento && !nascimentoValido(d.nascimento)) erro = "Data de nascimento: use dia/mês/ano, ex.: 15/08/1990.";
    else if (!d.pagamento) erro = "Escolha a forma de pagamento.";
    else if (C.pedidoMinimo && subtotal() < C.pedidoMinimo) erro = "O pedido mínimo é " + brl(C.pedidoMinimo) + ".";
    $("#erro").textContent = erro;
    if (erro) return;

    salvar(P + "cliente", d);
    var t = taxa(d.bairro);
    var itens = Object.keys(carrinho).map(function (k) { return carrinho[k]; });
    var btn = $("#enviar");
    btn.disabled = true;
    btn.textContent = "Preparando seu pedido…";

    // Mostra a tela final na hora; o número do pedido entra na mensagem assim que a planilha responde.
    function linkWhats(numero) {
      textoWhats = montarMensagem(numero, d, t);
      $("#link-whats").href = "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(textoWhats);
      $("#pronto-num").textContent = numero ? "Pedido #" + numero : "Pedido pronto";
    }
    linkWhats("");
    $("#form").hidden = true;
    $("#itens").hidden = true;
    $("#pronto").hidden = false;
    $("#painel-rodape").hidden = true;
    carrinho = {};
    salvar(P + "carrinho", carrinho);
    sugVista = false;
    btn.disabled = false;
    btn.textContent = "Enviar pedido pelo WhatsApp";

    if (!C.apiUrl) return;
    var pedido = { acao: "pedido", pid: novoPid(), criado: Date.now(), cliente: d, itens: itens, subtotal: subtotal(), taxa: t, origem: "cardapio" };
    salvar(P + "pendente", pedido); // fica guardado até a planilha confirmar (internet ruim, troca de app…)
    gravarPedido(pedido, function (numero) { linkWhats(numero); });
  }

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
  /* Abre o WhatsApp direto no app (mais rápido no celular); se não abrir, usa o wa.me. */
  function abrirWhats(e) {
    var pend = carregar(P + "pendente");
    if (pend && navigator.sendBeacon) {
      try { navigator.sendBeacon(C.apiUrl, new Blob([JSON.stringify(pend)], { type: "text/plain;charset=utf-8" })); } catch (err) {}
    }
    if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || !textoWhats) return; // computador: segue o link normal
    e.preventDefault();
    var web = $("#link-whats").href;
    location.href = "whatsapp://send?phone=" + C.whatsapp + "&text=" + encodeURIComponent(textoWhats);
    setTimeout(function () { if (!document.hidden) location.href = web; }, 1500);
  }

  /* ---------- Rodapé VRAG ---------- */
  function desenharRodape() {
    var v = C.vrag;
    var msg = encodeURIComponent("Olá! Vi o cardápio do " + C.nomeLoja + " e quero saber mais sobre a VRAG.");
    $("#rodape-vrag").innerHTML =
      '<a href="https://wa.me/' + v.whatsapp + "?text=" + msg + '" target="_blank" rel="noopener">' +
      '<img src="../assets/logo-vrag.png" alt="VRAG Consultoria" loading="lazy">' +
      "<span>" + esc(v.frase) + "<br><strong>Fale com a VRAG Consultoria</strong> · <span class=\"fone\">" + esc(v.telefone) + "</span></span></a>";
  }

  /* ---------- Produtos da planilha ---------- */
  /* Preço ou produto pode ter mudado no painel: o carrinho guardado segue a lista atual. */
  function acertarCarrinho() {
    var porId = {};
    produtos.forEach(function (p) { porId[p.id] = p; });
    Object.keys(carrinho).forEach(function (k) {
      var it = carrinho[k], p = porId[it.id];
      if (!p || (it.variante === "troca" && !p.troca)) { delete carrinho[k]; return; }
      it.preco = it.variante === "troca" ? p.troca : p.preco;
      it.nome = p.nome + (it.variante === "troca" ? " (troca de garrafa)" : it.variante === "garrafa" ? " (com garrafa)" : "");
    });
    salvar(P + "carrinho", carrinho);
  }

  function carregarProdutosDaPlanilha() {
    if (!C.apiUrl) return;
    fetch(C.apiUrl + "?acao=produtos")
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (j && j.config) {
          if (j.config.chave_pix) C.chavePix = String(j.config.chave_pix);
          if (j.config.pix_nome) C.pixNome = String(j.config.pix_nome);
          C.sugTitulo = j.config.sugestao_titulo || "";
          C.sugTexto = j.config.sugestao_texto || "";
          desenharPix();
        }
        if (j && j.ok && j.produtos && j.produtos.length) {
          produtos = j.produtos;
          salvar(P + "produtos", produtos);
          acertarCarrinho();
          desenharCategorias();
          atualizar();
        }
      })
      .catch(function () {});
  }

  /* ---------- Eventos ---------- */
  document.addEventListener("click", function (e) {
    var b = e.target.closest("button, [data-fechar], [data-fechar-troca]");
    if (!b) return;
    if (b.hasAttribute("data-fechar")) { fecharPainel(); return; }
    if (b.hasAttribute("data-fechar-troca")) { $("#troca").hidden = true; return; }
    if (b.id === "barra-carrinho") { abrirPainel(); return; }
    if (b.id === "sug-continuar") { sugVista = true; mostrarSugestoes(false); desenharPedido(); return; }
    if (b.id === "pix-copiar") { copiarPix(); return; }
    if (b.hasAttribute("data-pag")) { escolherPagamento(b.getAttribute("data-pag")); return; }
    if (b.hasAttribute("data-chave")) { mudar(b.getAttribute("data-chave"), +b.getAttribute("data-delta")); return; }
    var art = b.closest(".produto");
    if (!art) return;
    var p = produtos.filter(function (x) { return x.id === art.getAttribute("data-id"); })[0];
    if (!p) return;
    if (b.getAttribute("data-acao") === "menos") { tirarUm(p.id); return; }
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
  document.addEventListener("visibilitychange", function () { if (!document.hidden) reenviarPendente(); });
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
  var cli = carregar(P + "cliente");
  if (cli) { preencherCliente(cli); $("#form").telefone.value = cli.telefone || ""; }
  desenharCategorias();
  desenharPagamentos();
  desenharRodape();
  atualizar();
  carregarProdutosDaPlanilha();
  reenviarPendente();
})();
