/**
 * Lê cardápio em foto ou PDF no próprio navegador e devolve o texto linha a linha, com o preço ao lado do nome certo.
 * O leitor do Google Drive embaralha a ordem (preço de um produto cai em outro); aqui a posição de cada palavra decide.
 * Uso: VragLeitor.ler(arquivo, function (aviso) {}) → Promise com o texto.
 */
(function () {
  "use strict";
  var AQUI = document.currentScript.src.replace(/[^/]*$/, "");
  var PRECO = /^(?:r\$|rs|r5)?\s*\d{1,3}(?:\.\d{3})*[,.]\d{2}$|^r\$\s*\d{1,5}$/i;
  var MIN_CONFIANCA = 30, LADO_MAX = 2600, LADO_MIN = 1600;

  function script(url) {
    return new Promise(function (ok, no) {
      var s = document.createElement("script");
      s.src = url; s.onload = ok; s.onerror = function () { no(new Error("Não consegui carregar o leitor. Confira a internet e tente de novo.")); };
      document.head.appendChild(s);
    });
  }

  /* ---------- Posição das palavras → linhas ---------- */

  /** "R$" e "22,00" costumam vir separados: viram uma palavra só. */
  function juntarCifrao(p) {
    p = p.slice().sort(function (a, b) { return a.x0 - b.x0; });
    var usado = {};
    p.forEach(function (c, i) {
      if (!/^r?[$s5]$/i.test(c.t)) return;
      var h = c.y1 - c.y0, alvo = -1;
      p.forEach(function (n, k) {
        if (alvo < 0 && k !== i && !usado[k] && n.x0 >= c.x1 - h * 0.3 && n.x0 - c.x1 < h * 1.5 && Math.abs(meio(n) - meio(c)) < h * 0.6 && /^\d[\d.]*(?:[,.]\d{2})?$/.test(n.t)) alvo = k;
      });
      if (alvo < 0) return;
      var n = p[alvo];
      n.t = "R$ " + n.t; n.x0 = c.x0; n.y0 = Math.min(n.y0, c.y0); n.y1 = Math.max(n.y1, c.y1); usado[i] = true;
    });
    return p.filter(function (_, i) { return !usado[i]; });
  }
  function meio(p) { return (p.y0 + p.y1) / 2; }

  /** Divisa de colunas: faixa vazia de cima a baixo com preço logo à esquerda e nome logo à direita. */
  function divisas(p) {
    var precos = p.filter(function (x) { return PRECO.test(x.t); });
    if (precos.length < 2) return [];
    var x0 = Math.min.apply(null, p.map(function (x) { return x.x0; })), x1 = Math.max.apply(null, p.map(function (x) { return x.x1; }));
    var alt = mediana(p.map(function (x) { return x.y1 - x.y0; })), passo = Math.max(2, alt / 4), saida = [], ini = null;
    // Título que atravessa a página não pode esconder a divisa: até 3% das palavras podem cruzar.
    var limite = Math.floor(p.length * 0.03);
    for (var x = x0; x <= x1; x += passo) {
      var cruzam = p.filter(function (w) { return w.x0 < x && w.x1 > x; }).length;
      if (cruzam <= limite) { if (ini === null) ini = x; continue; }
      if (ini !== null && x - ini >= alt * 0.8) testar(ini, x);
      ini = null;
    }
    function testar(a, b) {
      var c = (a + b) / 2, esq = 0, dir = 0, nomes = 0;
      precos.forEach(function (w) {
        if (w.x1 <= b) { // é a última palavra antes da faixa?
          if (!p.some(function (o) { return o !== w && o.x0 >= w.x1 && o.x1 <= b && Math.abs(meio(o) - meio(w)) < alt * 0.6; })) esq++;
        } else dir++;
      });
      p.forEach(function (w) { // primeira palavra depois da faixa, em cada linha
        if (w.x0 < a || p.some(function (o) { return o !== w && o.x0 >= a && o.x0 < w.x0 && Math.abs(meio(o) - meio(w)) < alt * 0.6; })) return;
        nomes += PRECO.test(w.t) ? -1 : 1;
      });
      if (esq >= 2 && dir >= 1 && nomes > 0) saida.push(c);
    }
    return saida;
  }
  function mediana(v) { v = v.slice().sort(function (a, b) { return a - b; }); return v[Math.floor(v.length / 2)] || 1; }

  function paraTexto(palavras) {
    var p = juntarCifrao(palavras.filter(function (x) { return x.t && !/^[.·…_\-–—•*|~=:,;'"`´]+$/.test(x.t); }));
    var cortes = divisas(p).concat(Infinity), de = -Infinity, linhas = [];
    cortes.forEach(function (ate) {
      var col = p.filter(function (w) { var c = (w.x0 + w.x1) / 2; return c >= de && c < ate; }).sort(function (a, b) { return meio(a) - meio(b); });
      de = ate;
      var atual = null;
      col.forEach(function (w) {
        var h = w.y1 - w.y0;
        if (atual && Math.abs(meio(w) - atual.y) < Math.max(Math.min(h, atual.h) * 0.6, 3)) { atual.w.push(w); atual.y = (atual.y * (atual.w.length - 1) + meio(w)) / atual.w.length; atual.h = Math.max(atual.h, h); }
        else { atual = { y: meio(w), h: h, w: [w] }; linhas.push(atual); }
      });
    });
    return linhas.map(function (l) {
      return l.w.sort(function (a, b) { return a.x0 - b.x0; }).map(function (w) { return w.t; }).join(" ").replace(/[.·…_]{2,}/g, " ").replace(/\s+/g, " ").trim();
    }).filter(Boolean).join("\n");
  }

  /* ---------- Foto ---------- */

  var leitor = null;
  function abrirLeitor(avisar) {
    if (leitor) return leitor;
    avisar("Preparando o leitor de fotos…");
    leitor = script(AQUI + "tesseract.min.js").then(function () {
      return window.Tesseract.createWorker("por", 1, { workerPath: AQUI + "worker.min.js", corePath: AQUI, langPath: AQUI.replace(/\/$/, "") });
    });
    leitor.catch(function () { leitor = null; });
    return leitor;
  }
  /** Cinza e com o contraste esticado; foto pequena é ampliada. */
  function prepararFoto(img, larg, alt) {
    var maior = Math.max(larg, alt), m = maior > LADO_MAX ? LADO_MAX / maior : maior < LADO_MIN ? LADO_MIN / maior : 1;
    var c = document.createElement("canvas"); c.width = Math.round(larg * m); c.height = Math.round(alt * m);
    var x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
    var d = x.getImageData(0, 0, c.width, c.height), v = d.data, hist = new Uint32Array(256), i, soma = 0, total = v.length / 4, min = 0, max = 255;
    for (i = 0; i < v.length; i += 4) { v[i] = 0.3 * v[i] + 0.59 * v[i + 1] + 0.11 * v[i + 2]; hist[v[i]]++; }
    for (i = 0; i < 256; i++) { soma += hist[i]; if (soma > total * 0.01) { min = i; break; } }
    for (soma = 0, i = 255; i >= 0; i--) { soma += hist[i]; if (soma > total * 0.01) { max = i; break; } }
    var f = 255 / Math.max(40, max - min);
    for (i = 0; i < v.length; i += 4) v[i] = v[i + 1] = v[i + 2] = (v[i] - min) * f;
    x.putImageData(d, 0, 0);
    return c;
  }
  function lerImagem(img, larg, alt, avisar) {
    return abrirLeitor(avisar).then(function (w) {
      avisar("Lendo o cardápio…");
      return w.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1" }).then(function () {
        return w.recognize(prepararFoto(img, larg, alt), { rotateAuto: true }, { text: false, blocks: true });
      });
    }).then(function (r) {
      var p = [];
      (r.data.blocks || []).forEach(function (b) { b.paragraphs.forEach(function (g) { g.lines.forEach(function (l) { l.words.forEach(function (w) {
        if (w.confidence >= MIN_CONFIANCA) p.push({ t: w.text.trim(), x0: w.bbox.x0, x1: w.bbox.x1, y0: w.bbox.y0, y1: w.bbox.y1 });
      }); }); }); });
      return paraTexto(p);
    });
  }
  function lerFoto(arq, avisar) {
    return createImageBitmap(arq).then(function (img) { return lerImagem(img, img.width, img.height, avisar); },
      function () { throw new Error("Não consegui abrir a foto " + arq.name + ". Tente em JPG ou PNG."); });
  }

  /* ---------- PDF: usa o texto dele; página escaneada é lida como foto ---------- */

  function lerPdf(arq, avisar) {
    var pdfjs;
    avisar("Abrindo o PDF…");
    return import(AQUI + "pdf.min.mjs").then(function (m) {
      pdfjs = m; pdfjs.GlobalWorkerOptions.workerSrc = AQUI + "pdf.worker.min.mjs";
      return arq.arrayBuffer();
    }).then(function (b) { return pdfjs.getDocument({ data: b, isEvalSupported: false }).promise; }).then(function (doc) {
      var textos = [], fila = Promise.resolve();
      for (var n = 1; n <= Math.min(doc.numPages, 20); n++) (function (n) {
        fila = fila.then(function () { return doc.getPage(n); }).then(function (pg) {
          avisar("Lendo a página " + n + " de " + doc.numPages + "…");
          return pg.getTextContent().then(function (tc) {
            var p = [];
            tc.items.forEach(function (i) {
              var t = (i.str || "").trim(), h = Math.hypot(i.transform[2], i.transform[3]) || i.height || 10, x = i.transform[4], y = -i.transform[5];
              if (!t) return;
              // Um trecho pode trazer várias palavras: divide a largura pelas letras.
              var letra = i.width / i.str.length, re = /\S+/g, m;
              while ((m = re.exec(i.str))) p.push({ t: m[0], x0: x + m.index * letra, x1: x + (m.index + m[0].length) * letra, y0: y - h * 0.8, y1: y + h * 0.2 });
            });
            if (p.length >= 8) return paraTexto(p);
            var vp = pg.getViewport({ scale: 1 }), e = 2200 / Math.max(vp.width, vp.height), v = pg.getViewport({ scale: e }), c = document.createElement("canvas");
            c.width = Math.round(v.width); c.height = Math.round(v.height);
            return pg.render({ canvas: c, viewport: v }).promise.then(function () { return lerImagem(c, c.width, c.height, avisar); });
          });
        }).then(function (t) { textos.push(t); });
      })(n);
      return fila.then(function () { return textos.join("\n"); });
    });
  }

  window.VragLeitor = {
    ler: function (arq, avisar) {
      avisar = avisar || function () {};
      return arq.type === "application/pdf" || /\.pdf$/i.test(arq.name) ? lerPdf(arq, avisar) : lerFoto(arq, avisar);
    },
    paraTexto: paraTexto
  };
})();
