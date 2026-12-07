// ════════════════════════════════════════════════════════════════
// 8) RANGE
// Un rango es una hoja + una o más áreas {r1, c1, r2, c2} (0-based).
// modo 'filas'/'columnas' = lo que devuelven .Rows/.Columns (Count, Item
// y For Each van por fila/columna en lugar de por celda).
// ════════════════════════════════════════════════════════════════
function Rango(modelo, hoja, areas) {
  this.modelo = modelo; this.hoja = hoja; this.areas = areas; this.modo = 'celdas'; this.tipoNombre = 'Range';
}
var ALINEACIONES_H = { '-4108': 'center', '-4131': 'left', '-4152': 'right', '1': '', '-4130': 'justify', '7': 'center', '5': 'left', '-4117': 'justify' };
var ALINEACIONES_V = { '-4108': 'middle', '-4160': 'top', '-4107': 'bottom', '-4130': 'middle', '-4117': 'middle' };
Rango.prototype = {
  clave: function () { return this.hoja + '!' + this.areas.map(function (a) { return [a.r1, a.c1, a.r2, a.c2].join(','); }).join(';'); },
  limites: function () { return this.areas[0]; },
  H: function () { return this.modelo.host; },
  // Intersección con la zona usada (para no recorrer un millón de filas en "Columns(1).ClearContents")
  areasUsadas: function () {
    var u = this.H().ultimaCelda(this.hoja), fr = Math.max(u.fila, 0), fc = Math.max(u.col, 0);
    return this.areas.map(function (a) { return { r1: a.r1, c1: a.c1, r2: Math.min(a.r2, Math.max(fr, a.r1 + (a.r2 - a.r1 < 5000 ? a.r2 - a.r1 : 0))), c2: Math.min(a.c2, Math.max(fc, a.c1 + (a.c2 - a.c1 < 500 ? a.c2 - a.c1 : 0))) }; })
      .filter(function (a) { return a.r1 <= a.r2 && a.c1 <= a.c2; });
  },
  cadaCelda: function (fn, usadas) {
    var areas = usadas ? this.areasUsadas() : this.areas;
    var total = 0;
    areas.forEach(function (a) { total += (a.r2 - a.r1 + 1) * (a.c2 - a.c1 + 1); });
    if (total > 3000000) throw err(7, 'El rango es demasiado grande (' + total + ' celdas)');
    for (var k = 0; k < areas.length; k++) {
      var a = areas[k];
      for (var r = a.r1; r <= a.r2; r++) for (var c = a.c1; c <= a.c2; c++) fn(r, c);
    }
  },
  totalCeldas: function () { var t = 0; this.areas.forEach(function (a) { t += (a.r2 - a.r1 + 1) * (a.c2 - a.c1 + 1); }); return t; },
  esFilaEntera: function () { return this.areas.every(function (a) { return a.c1 === 0 && a.c2 === MAX_COLS - 1; }); },
  esColumnaEntera: function () { return this.areas.every(function (a) { return a.r1 === 0 && a.r2 === MAX_FILAS - 1; }); },
  direccion: function (absF, absC, externa) {
    if (absF === undefined) absF = true; if (absC === undefined) absC = true;
    var self = this;
    var txt = this.areas.map(function (a) {
      if (a.c1 === 0 && a.c2 === MAX_COLS - 1) return (absF ? '$' : '') + (a.r1 + 1) + ':' + (absF ? '$' : '') + (a.r2 + 1);
      if (a.r1 === 0 && a.r2 === MAX_FILAS - 1) return (absC ? '$' : '') + letraCol(a.c1) + ':' + (absC ? '$' : '') + letraCol(a.c2);
      var t = textoRef(a.r1, a.c1, absF, absC);
      if (a.r2 !== a.r1 || a.c2 !== a.c1) t += ':' + textoRef(a.r2, a.c2, absF, absC);
      return t;
    }).join(',');
    return externa ? '[' + (this.H().nombreLibro ? this.H().nombreLibro() : 'Libro1') + ']' + citarHoja(this.hoja) + '!' + txt : txt;
  },
  refTexto: function () { return citarHoja(this.hoja) + '!' + this.direccion(false, false); },
  refHost: function () { var a = this.areas[0]; return { hoja: this.hoja, r1: a.r1, c1: a.c1, r2: a.r2, c2: a.c2 }; },
  celda: function (r, c) { return this.modelo.rango(this.hoja, r, c); },
  // ── Valores ──
  valorCelda: function (r, c) { return deHost(this.H().leerValor(this.hoja, r, c)); },
  porDefecto: function () { return this.leerValor(); },
  leerValor: function () {
    var a = this.areas[0];
    if (a.r1 === a.r2 && a.c1 === a.c2) return this.valorCelda(a.r1, a.c1);
    var nf = a.r2 - a.r1 + 1, nc = a.c2 - a.c1 + 1;
    if (nf * nc > 3000000) throw err(7);
    var arr = new ArregloVBA([[1, nf], [1, nc]]);
    var u = this.H().ultimaCelda(this.hoja);
    for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) {
      arr.datos[r * nc + c] = (a.r1 + r > u.fila || a.c1 + c > u.col) ? VACIO : this.valorCelda(a.r1 + r, a.c1 + c);
    }
    return arr;
  },
  leerFormula: function (estilo) {
    var a = this.areas[0], H = this.H(), self = this;
    var una = function (r, c) {
      var raw = H.leerCrudo(self.hoja, r, c);
      if (estilo === 'r1c1' && typeof raw === 'string' && raw.charAt(0) === '=') return a1AR1C1(raw, r, c);
      if (raw === '' || raw === null || raw === undefined) return '';
      return raw;
    };
    if (a.r1 === a.r2 && a.c1 === a.c2) return una(a.r1, a.c1);
    var nf = a.r2 - a.r1 + 1, nc = a.c2 - a.c1 + 1, arr = new ArregloVBA([[1, nf], [1, nc]]);
    for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) arr.datos[r * nc + c] = una(a.r1 + r, a.c1 + c);
    return arr;
  },
  // Escribe un valor (o una matriz de valores) en el rango
  escribirValores: function (v, comoFormula) {
    var H = this.H(), hoja = this.hoja, self = this;
    if (H.estaProtegida && H.estaProtegida(hoja)) throw err(1004, 'La hoja "' + hoja + '" está protegida');
    var escribir = function (r, c, x) {
      if (comoFormula === 'r1c1') { var t = aTexto(v_(x)); H.escribir(hoja, r, c, t.charAt(0) === '=' ? r1c1AA1(t, r, c) : aHost(x)); return; }
      if (comoFormula) { var tf = v_(x); H.escribir(hoja, r, c, typeof tf === 'string' ? tf : aHost(tf)); return; }
      var val = v_(x);
      // .Value = "=SUMA(A1:A3)" también deja una fórmula, como en Excel
      H.escribir(hoja, r, c, aHost(val));
    };
    if (v instanceof ArregloVBA) {
      var lim = v.lim;
      this.areas.forEach(function (a) {
        var nf = a.r2 - a.r1 + 1, nc = a.c2 - a.c1 + 1;
        for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) {
          var x;
          if (lim.length === 1) { var n1 = lim[0][1] - lim[0][0] + 1; x = c < n1 ? v.datos[c] : new ErrorCelda(2042); }
          else if (lim.length === 2) {
            var f2 = lim[0][1] - lim[0][0] + 1, c2 = lim[1][1] - lim[1][0] + 1;
            if (f2 === 1 && nf > 1 && r >= 1 && c < c2) x = v.datos[c];
            else if (c2 === 1 && nc > 1 && c >= 1 && r < f2) x = v.datos[r];
            else x = r < f2 && c < c2 ? v.datos[r * c2 + c] : new ErrorCelda(2042);
          } else throw err(13);
          escribir(a.r1 + r, a.c1 + c, x);
        }
      });
      return;
    }
    if (this.totalCeldas() > 2000000) throw err(7, 'El rango es demasiado grande para escribir en todas sus celdas');
    this.cadaCelda(function (r, c) { escribir(r, c, v); });
  },
  // ── Formato ──
  formato: function () { var a = this.areas[0]; return this.H().leerFormato(this.hoja, a.r1, a.c1) || {}; },
  ponerFormato: function (cambios) {
    var H = this.H(), hoja = this.hoja;
    this.cadaCelda(function (r, c) { H.ponerFormato(hoja, r, c, cambios); }, true);
  },
  fuente: function () {
    var self = this;
    return new ObjExcel('Font', this.modelo, {
      obtener: function (n) {
        var f = self.formato();
        switch (n) {
          case 'bold': return !!f.negrita; case 'italic': return !!f.cursiva; case 'strikethrough': return !!f.tachado;
          case 'underline': return f.subrayado ? 2 : -4142;
          case 'color': return f.colorLetra ? hexAColorVBA(f.colorLetra) : 0;
          case 'colorindex': return f.colorLetra ? colorIndexDeHex(f.colorLetra) : -4105;
          case 'size': return f.tamano || 11; case 'name': return f.fuente || 'Calibri';
          case 'superscript': return !!f.superindice; case 'subscript': return !!f.subindice;
          case 'themecolor': case 'tintandshade': case 'themefont': return 0;
          case 'fontstyle': return (f.negrita ? 'Negrita' : '') + (f.cursiva ? (f.negrita ? ' ' : '') + 'Cursiva' : '') || 'Normal';
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'bold': self.ponerFormato({ negrita: aBooleano(v) }); return;
          case 'italic': self.ponerFormato({ cursiva: aBooleano(v) }); return;
          case 'strikethrough': self.ponerFormato({ tachado: aBooleano(v) }); return;
          case 'underline': self.ponerFormato({ subrayado: typeof v === 'boolean' ? v : aNumero(v) !== -4142 && aNumero(v) !== 0 }); return;
          case 'color': self.ponerFormato({ colorLetra: colorVBAaHex(v) }); return;
          case 'colorindex': { var i = aNumero(v); self.ponerFormato({ colorLetra: i > 0 && PALETA_COLORINDEX[i] ? '#' + PALETA_COLORINDEX[i] : null }); return; }
          case 'size': self.ponerFormato({ tamano: aNumero(v) }); return;
          case 'name': self.ponerFormato({ fuente: aTexto(v) }); return;
          case 'superscript': self.ponerFormato({ superindice: aBooleano(v) }); return;
          case 'subscript': self.ponerFormato({ subindice: aBooleano(v) }); return;
          case 'fontstyle': { var t = aTexto(v).toLowerCase(); self.ponerFormato({ negrita: /negrita|bold/.test(t), cursiva: /cursiva|italic/.test(t) }); return; }
          case 'themecolor': case 'tintandshade': case 'themefont': case 'outlinefont': case 'shadow': return;
        }
        return NO_ENCONTRADO;
      }
    });
  },
  interior: function () {
    var self = this;
    return new ObjExcel('Interior', this.modelo, {
      obtener: function (n) {
        var f = self.formato();
        switch (n) {
          case 'color': return f.relleno ? hexAColorVBA(f.relleno) : 16777215;
          case 'colorindex': return f.relleno ? colorIndexDeHex(f.relleno) : -4142;
          case 'pattern': return f.relleno ? 1 : -4142;
          case 'themecolor': case 'tintandshade': case 'patterncolorindex': case 'patterncolor': case 'patterntintandshade': case 'patternthemecolor': return 0;
        }
        return NO_ENCONTRADO;
      },
      asignar: function (n, a, v) {
        switch (n) {
          case 'color': self.ponerFormato({ relleno: colorVBAaHex(v) }); return;
          case 'colorindex': { var i = aNumero(v); self.ponerFormato({ relleno: i > 0 && PALETA_COLORINDEX[i] ? '#' + PALETA_COLORINDEX[i] : null }); return; }
          case 'pattern': if (aNumero(v) === -4142) self.ponerFormato({ relleno: null }); return;
          case 'themecolor': case 'tintandshade': case 'patterncolorindex': case 'patterncolor': case 'patterntintandshade': case 'patternthemecolor': return;
        }
        return NO_ENCONTRADO;
      }
    });
  },
  bordes: function (indice) {
    var self = this;
    var lados = indice === undefined ? ['arriba', 'abajo', 'izq', 'der'] : ({ 7: ['izq'], 8: ['arriba'], 9: ['abajo'], 10: ['der'], 11: ['interiorV'], 12: ['interiorH'], 5: [], 6: [] })[indice] || [];
    var aplicar = function (activo) {
      var b = self.limites();
      self.cadaCelda(function (r, c) {
        var cambio = {};
        lados.forEach(function (l) {
          if (l === 'interiorV') { if (c < b.c2) cambio.der = activo; return; }
          if (l === 'interiorH') { if (r < b.r2) cambio.abajo = activo; return; }
          if (indice === undefined) { cambio[l] = activo; return; }
          if (l === 'arriba' && r === b.r1) cambio.arriba = activo;
          if (l === 'abajo' && r === b.r2) cambio.abajo = activo;
          if (l === 'izq' && c === b.c1) cambio.izq = activo;
          if (l === 'der' && c === b.c2) cambio.der = activo;
        });
        if (Object.keys(cambio).length) self.H().ponerFormato(self.hoja, r, c, { bordes: cambio });
      }, true);
    };
    return new ObjExcel('Borders', this.modelo, {
      obtener: function (n, a) {
        if ((n === '' || n === 'item') && indice === undefined) return self.bordes(aNumero(v_(a[0])));
        var f = self.formato().bordes || {};
        if (n === 'linestyle') return lados.some(function (l) { return f[l]; }) ? 1 : -4142;
        if (n === 'weight') return 2;
        if (n === 'color' || n === 'colorindex' || n === 'themecolor' || n === 'tintandshade') return 0;
        if (n === 'count') return 6;
        return NO_ENCONTRADO;
      },
      asignaConArgs: function () { return false; },
      asignar: function (n, a, v) {
        if (n === 'linestyle') { aplicar(aNumero(v) !== -4142); return; }
        if (n === 'weight' || n === 'color' || n === 'colorindex' || n === 'themecolor' || n === 'tintandshade') { aplicar(true); return; }
        return NO_ENCONTRADO;
      }
    });
  },
  // ── Navegación ──
  offset: function (df, dc) {
    df = Math.round(df || 0); dc = Math.round(dc || 0);
    var areas = this.areas.map(function (a) { return { r1: a.r1 + df, c1: a.c1 + dc, r2: a.r2 + df, c2: a.c2 + dc }; });
    if (areas.some(function (a) { return a.r1 < 0 || a.c1 < 0 || a.r2 >= MAX_FILAS || a.c2 >= MAX_COLS; })) throw err(1004, 'Offset se sale de la hoja');
    return new Rango(this.modelo, this.hoja, areas);
  },
  vacia: function (r, c) { var x = this.H().leerCrudo(this.hoja, r, c); return x === '' || x === null || x === undefined; },
  fin: function (dir) {
    var a = this.areas[0], r = a.r1, c = a.c1, u = this.H().ultimaCelda(this.hoja), self = this;
    var dr = dir === -4162 ? -1 : dir === -4121 ? 1 : 0, dc = dir === -4159 ? -1 : dir === -4161 ? 1 : 0;
    if (!dr && !dc) throw err(5);
    var limiteF = dr > 0 ? MAX_FILAS - 1 : 0, limiteC = dc > 0 ? MAX_COLS - 1 : 0;
    var dentro = function (rr, cc) { return rr >= 0 && cc >= 0 && rr < MAX_FILAS && cc < MAX_COLS; };
    var fueraUsado = function (rr, cc) { return rr > u.fila || cc > u.col; };
    var sr = r + dr, sc = c + dc;
    if (!dentro(sr, sc)) return this.celda(r, c);
    var actualLlena = !this.vacia(r, c), siguienteLlena = !fueraUsado(sr, sc) && !this.vacia(sr, sc);
    if (actualLlena && siguienteLlena) {
      // Avanza hasta la última celda llena del bloque
      while (dentro(sr + dr, sc + dc) && !fueraUsado(sr + dr, sc + dc) && !this.vacia(sr + dr, sc + dc)) { sr += dr; sc += dc; }
      return this.celda(sr, sc);
    }
    // Busca la siguiente celda llena
    while (dentro(sr, sc)) {
      if (fueraUsado(sr, sc) && (dr > 0 || dc > 0)) return this.celda(dr ? limiteF : r, dc ? limiteC : c);
      if (!this.vacia(sr, sc)) return this.celda(sr, sc);
      sr += dr; sc += dc;
    }
    return this.celda(dr ? limiteF : r, dc ? limiteC : c);
  },
  regionActual: function () {
    var a = this.areas[0], b = { r1: a.r1, c1: a.c1, r2: a.r2, c2: a.c2 }, self = this, u = this.H().ultimaCelda(this.hoja);
    var lleno = function (r, c) { return r >= 0 && c >= 0 && r <= u.fila && c <= u.col && !self.vacia(r, c); };
    var cambio = true, vueltas = 0;
    while (cambio && vueltas++ < 10000) {
      cambio = false;
      var r, c;
      for (c = b.c1 - 1; c <= b.c2 + 1; c++) { if (lleno(b.r1 - 1, c)) { b.r1--; cambio = true; break; } }
      for (c = b.c1 - 1; c <= b.c2 + 1; c++) { if (lleno(b.r2 + 1, c)) { b.r2++; cambio = true; break; } }
      for (r = b.r1 - 1; r <= b.r2 + 1; r++) { if (lleno(r, b.c1 - 1)) { b.c1--; cambio = true; break; } }
      for (r = b.r1 - 1; r <= b.r2 + 1; r++) { if (lleno(r, b.c2 + 1)) { b.c2++; cambio = true; break; } }
    }
    // Recorta filas/columnas vacías en los bordes (si la celda inicial estaba vacía y sola)
    return new Rango(this.modelo, this.hoja, [b]);
  },
  // Elementos para For Each (celdas, filas o columnas)
  elementos: function () {
    var self = this, out = [];
    if (this.modo === 'filas') { this.areasUsadasSiEnteras().forEach(function (a) { for (var r = a.r1; r <= a.r2; r++) out.push(new Rango(self.modelo, self.hoja, [{ r1: r, c1: a.c1, r2: r, c2: a.c2 }])); }); return out; }
    if (this.modo === 'columnas') { this.areasUsadasSiEnteras().forEach(function (a) { for (var c = a.c1; c <= a.c2; c++) out.push(new Rango(self.modelo, self.hoja, [{ r1: a.r1, c1: c, r2: a.r2, c2: c }])); }); return out; }
    var enteras = this.esFilaEntera() || this.esColumnaEntera();
    this.cadaCelda(function (r, c) { out.push(self.celda(r, c)); }, enteras);
    return out;
  },
  areasUsadasSiEnteras: function () { return this.esFilaEntera() || this.esColumnaEntera() ? this.areasUsadas() : this.areas; },
  item: function (i, j) {
    var a = this.areas[0];
    if (this.modo === 'filas' && j === undefined) { var f = a.r1 + Math.round(aNumero(i)) - 1; var rf = new Rango(this.modelo, this.hoja, [{ r1: f, c1: a.c1, r2: f, c2: a.c2 }]); return rf; }
    if (this.modo === 'columnas' && j === undefined) {
      var ci = typeof i === 'string' ? indiceCol(i) - a.c1 : Math.round(aNumero(i)) - 1;
      return new Rango(this.modelo, this.hoja, [{ r1: a.r1, c1: a.c1 + ci, r2: a.r2, c2: a.c1 + ci }]);
    }
    if (j === undefined) {
      var k = Math.round(aNumero(i)) - 1, ancho = a.c2 - a.c1 + 1;
      return this.celda(a.r1 + Math.floor(k / ancho), a.c1 + (k % ancho + ancho) % ancho);
    }
    var cc = typeof j === 'string' && !/^\d+$/.test(j) ? indiceCol(j) - a.c1 : Math.round(aNumero(j)) - 1;
    return this.celda(a.r1 + Math.round(aNumero(i)) - 1, a.c1 + cc);
  },
  seleccionar: function () {
    var a = this.areas[0], H = this.H();
    if (H.hojaActiva() !== this.hoja) H.activarHoja(this.hoja);
    H.seleccionar(this.hoja, a.r1, a.c1, Math.min(a.r2, MAX_FILAS - 1), Math.min(a.c2, MAX_COLS - 1));
  },
  // ── Copiar / pegar ──
  pegarEn: function (destino, que, operacion, saltarVacias, transponer) {
    var H = this.H(), o = this.areas[0], d = destino.areas[0];
    var nf = o.r2 - o.r1 + 1, nc = o.c2 - o.c1 + 1;
    if (this.esFilaEntera() || this.esColumnaEntera()) { var u = H.ultimaCelda(this.hoja); nf = Math.min(nf, u.fila - o.r1 + 1); nc = Math.min(nc, u.col - o.c1 + 1); }
    // Si el destino es más grande y múltiplo del origen, se repite (como en Excel)
    var df = d.r2 - d.r1 + 1, dc = d.c2 - d.c1 + 1;
    var repF = df > nf && df % nf === 0 ? df / nf : 1, repC = dc > nc && dc % nc === 0 ? dc / nc : 1;
    var cel = [];
    for (var r = 0; r < nf; r++) for (var c = 0; c < nc; c++) cel.push({ r: r, c: c, crudo: H.leerCrudo(this.hoja, o.r1 + r, o.c1 + c), valor: H.leerValor(this.hoja, o.r1 + r, o.c1 + c), fmt: H.leerFormato(this.hoja, o.r1 + r, o.c1 + c) });
    for (var ir = 0; ir < repF; ir++) for (var ic = 0; ic < repC; ic++) {
      cel.forEach(function (x) {
        var tr = transponer ? x.c : x.r, tc = transponer ? x.r : x.c;
        var fr = d.r1 + ir * nf + tr, fc = d.c1 + ic * nc + tc;
        var vacia = x.crudo === '' || x.crudo === null || x.crudo === undefined;
        if (saltarVacias && vacia) return;
        if (que === 'todo' || que === 'formulas' || que === 'valores' || que === 'valoresyformato') {
          var nuevo;
          if (que === 'valores' || que === 'valoresyformato') nuevo = x.valor;
          else if (typeof x.crudo === 'string' && x.crudo.charAt(0) === '=') nuevo = H.moverFormula ? H.moverFormula(x.crudo, fr - (o.r1 + x.r), fc - (o.c1 + x.c)) : x.crudo;
          else nuevo = x.crudo === undefined || x.crudo === null ? '' : x.crudo;
          if (operacion && operacion !== -4142) {
            var actual = deHost(H.leerValor(destino.hoja, fr, fc)), nv = deHost(x.valor);
            var a1 = actual === VACIO ? 0 : aNumero(actual), b1 = nv === VACIO ? 0 : aNumero(nv);
            nuevo = operacion === 2 ? a1 + b1 : operacion === 3 ? a1 - b1 : operacion === 4 ? a1 * b1 : (b1 === 0 ? { error: '#DIV/0!' } : a1 / b1);
          }
          H.escribir(destino.hoja, fr, fc, nuevo);
        }
        if (que === 'todo' || que === 'formatos' || que === 'valoresyformato') H.ponerFormato(destino.hoja, fr, fc, null, x.fmt);
      });
    }
    if (que === 'todo' && H.copiarAnchos && !transponer) {}
  },
  // ── Eliminar / insertar ──
  eliminar: function (shift) {
    var H = this.H(), a = this.areas[0];
    if (this.esFilaEntera()) { H.eliminarFilas(this.hoja, a.r1, a.r2 - a.r1 + 1); return; }
    if (this.esColumnaEntera()) { H.eliminarColumnas(this.hoja, a.c1, a.c2 - a.c1 + 1); return; }
    var u = H.ultimaCelda(this.hoja), n, r, c;
    var izquierda = shift === -4159 || (shift === undefined && (a.c2 - a.c1) > (a.r2 - a.r1) && false);
    if (izquierda) {
      n = a.c2 - a.c1 + 1;
      for (r = a.r1; r <= a.r2; r++) for (c = a.c1; c <= u.col; c++) this.moverCelda(r, c + n, r, c);
    } else {
      n = a.r2 - a.r1 + 1;
      for (c = a.c1; c <= a.c2; c++) for (r = a.r1; r <= u.fila; r++) this.moverCelda(r + n, c, r, c);
    }
  },
  insertar: function (shift) {
    var H = this.H(), a = this.areas[0];
    if (this.esFilaEntera()) { H.insertarFilas(this.hoja, a.r1, a.r2 - a.r1 + 1); return; }
    if (this.esColumnaEntera()) { H.insertarColumnas(this.hoja, a.c1, a.c2 - a.c1 + 1); return; }
    var u = H.ultimaCelda(this.hoja), n, r, c;
    if (shift === -4161) {
      n = a.c2 - a.c1 + 1;
      for (r = a.r1; r <= a.r2; r++) for (c = u.col; c >= a.c1; c--) this.moverCelda(r, c, r, c + n);
    } else {
      n = a.r2 - a.r1 + 1;
      for (c = a.c1; c <= a.c2; c++) for (r = u.fila; r >= a.r1; r--) this.moverCelda(r, c, r + n, c);
    }
  },
  moverCelda: function (r0, c0, r1, c1) {
    var H = this.H();
    H.escribir(this.hoja, r1, c1, H.leerCrudo(this.hoja, r0, c0) || '');
    H.ponerFormato(this.hoja, r1, c1, null, H.leerFormato(this.hoja, r0, c0));
    if (r0 !== r1 || c0 !== c1) { H.escribir(this.hoja, r0, c0, ''); H.ponerFormato(this.hoja, r0, c0, null, null); }
  },
  // ── Buscar ──
  buscar: function (que, despues, enFormulas, entera, porColumnas, haciaAtras, mayus) {
    var H = this.H(), hoja = this.hoja, areas = this.esFilaEntera() || this.esColumnaEntera() ? this.areasUsadas() : this.areas;
    var buscado = aTexto(v_(que));
    var re = patronLike(buscado.replace(/[\[\]#]/g, function (c) { return '[' + c + ']'; }).replace(/~\*/g, '[*]').replace(/~\?/g, '[?]'), !mayus);
    var reParcial = new RegExp(re.source.replace(/^\^/, '').replace(/\$$/, ''), mayus ? '' : 'i');
    var celdas = [];
    areas.forEach(function (a) {
      if (porColumnas) { for (var c = a.c1; c <= a.c2; c++) for (var r = a.r1; r <= a.r2; r++) celdas.push([r, c]); }
      else { for (var r2 = a.r1; r2 <= a.r2; r2++) for (var c2 = a.c1; c2 <= a.c2; c2++) celdas.push([r2, c2]); }
    });
    if (!celdas.length) return null;
    var inicio = 0;
    if (despues instanceof Rango) {
      var d = despues.limites();
      for (var i = 0; i < celdas.length; i++) if (celdas[i][0] === d.r1 && celdas[i][1] === d.c1) { inicio = i + 1; break; }
    }
    for (var k = 0; k < celdas.length; k++) {
      var idx = haciaAtras ? ((inicio - 2 - k) % celdas.length + celdas.length) % celdas.length : (inicio + k) % celdas.length;
      var rr = celdas[idx][0], cc = celdas[idx][1];
      var txt = enFormulas ? H.leerCrudo(hoja, rr, cc) : H.leerTexto(hoja, rr, cc);
      if (txt === '' || txt === null || txt === undefined) continue;
      txt = String(txt);
      if (entera ? re.test(txt) : reParcial.test(txt)) return this.celda(rr, cc);
    }
    return null;
  },
  // ── obtener / asignar ──
  obtener: function (n, a, nm, f) {
    var M = this.modelo, H = this.H(), lim = this.areas[0], self = this;
    switch (n) {
      case '': if (!a.length) return this.leerValor(); return this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined);
      case 'item': return this.item(v_(argReq(a, nm, 0, 'rowindex')), arg(a, nm, 1, 'columnindex') !== undefined ? v_(arg(a, nm, 1, 'columnindex')) : undefined);
      case 'value': case 'value2': return this.leerValor();
      case 'formula': case 'formulalocal': case 'formula2': case 'formulaarray': return this.leerFormula('a1');
      case 'formular1c1': case 'formular1c1local': case 'formula2r1c1': return this.leerFormula('r1c1');
      case 'text': return H.leerTexto(this.hoja, lim.r1, lim.c1);
      case 'hasformula': { var raw = H.leerCrudo(this.hoja, lim.r1, lim.c1); return typeof raw === 'string' && raw.charAt(0) === '='; }
      case 'address': {
        var absF = aBooleano(v_(arg(a, nm, 0, 'rowabsolute', true))), absC = aBooleano(v_(arg(a, nm, 1, 'columnabsolute', true)));
        var estilo = aNumero(v_(arg(a, nm, 2, 'referencestyle', 1))), ext = aBooleano(v_(arg(a, nm, 3, 'external', false)));
        if (estilo === -4150) return 'R' + (lim.r1 + 1) + 'C' + (lim.c1 + 1) + (lim.r2 !== lim.r1 || lim.c2 !== lim.c1 ? ':R' + (lim.r2 + 1) + 'C' + (lim.c2 + 1) : '');
        return this.direccion(absF, absC, ext);
      }
      case 'addresslocal': return this.direccion(true, true);
      case 'row': return lim.r1 + 1;
      case 'column': return lim.c1 + 1;
      case 'rows': { if (a.length) { var rr = new Rango(M, this.hoja, this.areas); rr.modo = 'filas'; return rr.item(v_(a[0])); } var r = new Rango(M, this.hoja, this.areas); r.modo = 'filas'; return r; }
      case 'columns': { if (a.length) { var cc = new Rango(M, this.hoja, this.areas); cc.modo = 'columnas'; return cc.item(v_(a[0])); } var c = new Rango(M, this.hoja, this.areas); c.modo = 'columnas'; return c; }
      case 'count': case 'countlarge':
        if (this.modo === 'filas') return this.areas.reduce(function (s, x) { return s + x.r2 - x.r1 + 1; }, 0);
        if (this.modo === 'columnas') return this.areas.reduce(function (s, x) { return s + x.c2 - x.c1 + 1; }, 0);
        return this.totalCeldas();
      case 'cells': if (!a.length) { var rc = new Rango(M, this.hoja, this.areas); return rc; } return this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined);
      case 'offset': return this.offset(aNumero(v_(arg(a, nm, 0, 'rowoffset', 0))), aNumero(v_(arg(a, nm, 1, 'columnoffset', 0))));
      case 'resize': {
        var nfr = arg(a, nm, 0, 'rowsize'), ncr = arg(a, nm, 1, 'columnsize');
        var hf = nfr === undefined ? lim.r2 - lim.r1 + 1 : aNumero(v_(nfr)), hc = ncr === undefined ? lim.c2 - lim.c1 + 1 : aNumero(v_(ncr));
        if (hf < 1 || hc < 1) throw err(1004, 'Resize necesita un tamaño de al menos 1');
        return new Rango(M, this.hoja, [{ r1: lim.r1, c1: lim.c1, r2: lim.r1 + hf - 1, c2: lim.c1 + hc - 1 }]);
      }
      case 'end': return this.fin(aNumero(v_(argReq(a, nm, 0, 'direction'))));
      case 'currentregion': return this.regionActual();
      case 'entirerow': { var er = new Rango(M, this.hoja, this.areas.map(function (x) { return { r1: x.r1, c1: 0, r2: x.r2, c2: MAX_COLS - 1 }; })); er.modo = 'filas'; return er; }
      case 'entirecolumn': { var ec = new Rango(M, this.hoja, this.areas.map(function (x) { return { r1: 0, c1: x.c1, r2: MAX_FILAS - 1, c2: x.c2 }; })); ec.modo = 'columnas'; return ec; }
      case 'mergearea': { var mc = H.combinada && H.combinada(this.hoja, lim.r1, lim.c1); return mc ? M.rango(this.hoja, mc.r1, mc.c1, mc.r2, mc.c2) : this.celda(lim.r1, lim.c1); }
      case 'mergecells': return !!(H.combinada && H.combinada(this.hoja, lim.r1, lim.c1));
      case 'areas': return new ListaSoloLectura(this.areas.map(function (x) { return new Rango(M, self.hoja, [x]); }), 'Areas', 1);
      case 'worksheet': case 'parent': return new Hoja(M, this.hoja);
      case 'application': return M.app;
      case 'font': return this.fuente();
      case 'interior': return this.interior();
      case 'borders': return a.length ? this.bordes(aNumero(v_(a[0]))) : this.bordes();
      case 'numberformat': case 'numberformatlocal': return this.formato().formatoNumero || 'General';
      case 'style': { var bE = this.limites(), nE = H.leerEstiloCelda ? H.leerEstiloCelda(this.hoja, bE.r1, bE.c1) : 'Normal'; return new ObjExcel('Style', M, { obtener: function (k) { return k === 'name' || k === 'namelocal' || k === '' ? nE : (k === 'builtin' ? true : NO_ENCONTRADO); }, asignar: function () {}, porDefecto: function () { return nE; } }); }
      case 'horizontalalignment': { var al = this.formato().alinH; return al === 'center' ? -4108 : al === 'right' ? -4152 : al === 'left' ? -4131 : 1; }
      case 'verticalalignment': { var av = this.formato().alinV; return av === 'top' ? -4160 : av === 'middle' ? -4108 : -4107; }
      case 'wraptext': return !!this.formato().ajustar;
      case 'indentlevel': return this.formato().sangria || 0;
      case 'orientation': return this.formato().rotacion || 0;
      case 'shrinktofit': return false;
      case 'locked': return true;
      case 'columnwidth': return H.anchoColumna ? H.anchoColumna(this.hoja, lim.c1) : 8.43;
      case 'rowheight': return H.altoFila ? H.altoFila(this.hoja, lim.r1) : 15;
      case 'height': case 'width': case 'left': case 'top': {
        if (H.rectCelda) {
          var p1 = H.rectCelda(this.hoja, lim.r1, lim.c1), p2 = H.rectCelda(this.hoja, Math.min(lim.r2, 1048575), Math.min(lim.c2, 16383));
          if (n === 'left') return p1.left;
          if (n === 'top') return p1.top;
          if (n === 'width') return Math.round((p2.left + p2.width - p1.left) * 100) / 100;
          return Math.round((p2.top + p2.height - p1.top) * 100) / 100;
        }
        if (n === 'height') return H.altoFila ? H.altoFila(this.hoja, lim.r1) : 15;
        if (n === 'width') return (H.anchoColumna ? H.anchoColumna(this.hoja, lim.c1) : 8.43) * 7;
        return 0;
      }
      case 'hidden': return this.esColumnaEntera() || this.modo === 'columnas' ? !!(H.columnaOculta && H.columnaOculta(this.hoja, lim.c1)) : !!(H.filaOculta && H.filaOculta(this.hoja, lim.r1));
      case 'select': case 'activate': this.seleccionar(); return VACIO;
      case 'show': return VACIO;
      case 'clear': this.borrar(true, true); return VACIO;
      case 'clearcontents': this.borrar(true, false); return VACIO;
      case 'clearformats': this.borrar(false, true); return VACIO;
      case 'clearcomments': case 'clearnotes': { var Hh = H; this.cadaCelda(function (r, c) { Hh.ponerComentario && Hh.ponerComentario(self.hoja, r, c, ''); }, true); return VACIO; }
      case 'clearhyperlinks': case 'clearoutline': return VACIO;
      case 'delete': this.eliminar(arg(a, nm, 0, 'shift') !== undefined ? aNumero(v_(arg(a, nm, 0, 'shift'))) : undefined); return VACIO;
      case 'insert': this.insertar(arg(a, nm, 0, 'shift') !== undefined ? aNumero(v_(arg(a, nm, 0, 'shift'))) : undefined); return VACIO;
      case 'copy': {
        var destino = arg(a, nm, 0, 'destination');
        if (destino instanceof Rango) { this.pegarEn(destino, 'todo'); return VACIO; }
        M.portapapeles = this; return VACIO;
      }
      case 'cut': {
        var dest = arg(a, nm, 0, 'destination');
        if (dest instanceof Rango) {
          var foto = new Rango(M, this.hoja, this.areas);
          this.pegarEn(dest, 'todo');
          var d0 = dest.limites(), o0 = this.limites();
          this.cadaCelda(function (r, c) {
            var rd = r - o0.r1 + d0.r1, cd = c - o0.c1 + d0.c1;
            if (dest.hoja === self.hoja && rd === r && cd === c) return;
            if (dest.hoja === self.hoja && rd >= d0.r1 && rd <= d0.r1 + (o0.r2 - o0.r1) && r >= d0.r1 && r <= d0.r1 + (o0.r2 - o0.r1) && c >= d0.c1 && c <= d0.c1 + (o0.c2 - o0.c1)) return;
            H.escribir(self.hoja, r, c, ''); H.ponerFormato(self.hoja, r, c, null, null);
          });
          return VACIO;
        }
        M.portapapeles = this; M.cortar = true; return VACIO;
      }
      case 'pastespecial': {
        if (!M.portapapeles) throw err(1004, 'No hay nada copiado para pegar (PasteSpecial)');
        var tipo = aNumero(v_(arg(a, nm, 0, 'paste', -4104))), op = aNumero(v_(arg(a, nm, 1, 'operation', -4142)));
        var saltar = aBooleano(v_(arg(a, nm, 2, 'skipblanks', false))), trans = aBooleano(v_(arg(a, nm, 3, 'transpose', false)));
        var que = tipo === -4163 ? 'valores' : tipo === -4122 ? 'formatos' : tipo === -4123 ? 'formulas' : tipo === 12 ? 'valoresyformato' : tipo === 8 ? 'anchos' : 'todo';
        if (que === 'anchos') return VACIO;
        M.portapapeles.pegarEn(this, que, op, saltar, trans);
        return VACIO;
      }
      case 'find': {
        var que2 = argReq(a, nm, 0, 'what'), despues = arg(a, nm, 1, 'after'), lookin = aNumero(v_(arg(a, nm, 2, 'lookin', -4163)));
        var lookat = aNumero(v_(arg(a, nm, 3, 'lookat', 2))), orden = aNumero(v_(arg(a, nm, 4, 'searchorder', 1)));
        var direccion = aNumero(v_(arg(a, nm, 5, 'searchdirection', 1))), mayus = aBooleano(v_(arg(a, nm, 6, 'matchcase', false)));
        M.ultimaBusqueda = { rango: this, que: que2, formulas: lookin === -4123, entera: lookat === 1, columnas: orden === 2, mayus: mayus };
        return this.buscar(que2, despues, lookin === -4123, lookat === 1, orden === 2, direccion === 2, mayus);
      }
      case 'findnext': case 'findprevious': {
        var ub = M.ultimaBusqueda;
        if (!ub) return null;
        return ub.rango.buscar(ub.que, arg(a, nm, 0, 'after'), ub.formulas, ub.entera, ub.columnas, n === 'findprevious', ub.mayus);
      }
      case 'replace': {
        var de = aTexto(v_(argReq(a, nm, 0, 'what'))), por = aTexto(v_(argReq(a, nm, 1, 'replacement'))), entera = aNumero(v_(arg(a, nm, 2, 'lookat', 2))) === 1, may = aBooleano(v_(arg(a, nm, 4, 'matchcase', false)));
        var reB = new RegExp(patronLike(de, !may).source.replace(/^\^/, '').replace(/\$$/, ''), may ? 'g' : 'gi'), hubo = false;
        this.cadaCelda(function (r, c) {
          var crudo = H.leerCrudo(self.hoja, r, c);
          if (crudo === '' || crudo === null || crudo === undefined) return;
          var t = String(crudo), nuevo;
          if (entera) { if (patronLike(de, !may).test(t)) nuevo = por; }
          else if (reB.test(t)) { reB.lastIndex = 0; nuevo = t.replace(reB, por.replace(/\$/g, '$$$$')); }
          reB.lastIndex = 0;
          if (nuevo !== undefined && nuevo !== t) { var nn = numeroDeTexto(nuevo, true); H.escribir(self.hoja, r, c, nuevo.charAt(0) !== '=' && !isNaN(nn) && nuevo.trim() !== '' ? nn : nuevo); hubo = true; }
        }, true);
        return hubo;
      }
      case 'specialcells': {
        var tipoSC = aNumero(v_(argReq(a, nm, 0, 'type'))), areasSC = [], base = this.totalCeldas() === 1 ? new Rango(M, this.hoja, this.areasUsadasHoja()) : this;
        if (tipoSC === 11) { var u2 = H.ultimaCelda(this.hoja); return this.celda(Math.max(0, u2.fila), Math.max(0, u2.col)); }
        base.cadaCelda(function (r, c) {
          var crudo = H.leerCrudo(self.hoja, r, c), vacia = crudo === '' || crudo === null || crudo === undefined;
          var esF = typeof crudo === 'string' && crudo.charAt(0) === '=';
          var ok = tipoSC === 4 ? vacia : tipoSC === 2 ? !vacia && !esF : tipoSC === -4123 ? esF : tipoSC === 12 ? !(H.filaOculta && H.filaOculta(self.hoja, r)) && !(H.columnaOculta && H.columnaOculta(self.hoja, c)) : tipoSC === -4144 ? !!(H.comentario && H.comentario(self.hoja, r, c)) : false;
          if (ok) areasSC.push({ r1: r, c1: c, r2: r, c2: c });
        }, true);
        if (!areasSC.length) throw err(1004, 'No se encontraron celdas');
        return new Rango(M, this.hoja, unirAreas(areasSC));
      }
      case 'sort': {
        var claves = [];
        [['key1', 'order1', 0, 1], ['key2', 'order2', 3, 4], ['key3', 'order3', 5, 6]].forEach(function (k) {
          var key = arg(a, nm, k[2], k[0]);
          if (key === undefined) return;
          var col = key instanceof Rango ? key.limites().c1 : indiceCol(String(v_(key)).replace(/\d+/g, ''));
          claves.push({ col: col, desc: aNumero(v_(arg(a, nm, k[3], k[1], 1))) === 2 });
        });
        var encabezado = aNumero(v_(arg(a, nm, 7, 'header', 2)));
        var b = this.esColumnaEntera() ? this.areasUsadas()[0] : lim;
        if (encabezado === 0) { var primera = H.leerValor(this.hoja, b.r1, claves.length ? claves[0].col : b.c1); encabezado = typeof primera === 'string' && primera !== '' && typeof H.leerValor(this.hoja, b.r1 + 1, claves.length ? claves[0].col : b.c1) === 'number' ? 1 : 2; }
        H.ordenar(this.hoja, encabezado === 1 ? b.r1 + 1 : b.r1, b.c1, b.r2, b.c2, claves.length ? claves : [{ col: b.c1, desc: false }]);
        return VACIO;
      }
      case 'autofilter': {
        var campo = arg(a, nm, 0, 'field'), c1 = arg(a, nm, 1, 'criteria1'), oper = arg(a, nm, 2, 'operator'), c2v = arg(a, nm, 3, 'criteria2');
        var bb = this.totalCeldas() === 1 ? this.regionActual().limites() : (this.esColumnaEntera() ? this.areasUsadas()[0] : lim);
        if (campo === undefined) { if (H.tieneAutoFiltro && H.tieneAutoFiltro(this.hoja)) H.quitarAutoFiltro(this.hoja); else H.autoFiltro(this.hoja, bb, null, null); return VACIO; }
        var crit = [];
        if (c1 !== undefined) { var v1 = v_(c1); if (v1 instanceof ArregloVBA) crit = v1.datos.map(aTexto); else crit.push(aTexto(v1)); }
        if (c2v !== undefined) crit.push(aTexto(v_(c2v)));
        H.autoFiltro(this.hoja, bb, bb.c1 + aNumero(v_(campo)) - 1, crit, oper !== undefined ? aNumero(v_(oper)) : 1);
        return VACIO;
      }
      case 'merge': this.combinar(true); return VACIO;
      case 'unmerge': this.combinar(false); return VACIO;
      case 'autofit': return VACIO;
      case 'calculate': H.calcular && H.calcular(); return VACIO;
      case 'filldown': case 'fillright': case 'fillup': case 'fillleft': {
        var o = lim, origen;
        if (n === 'filldown') origen = new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r1, c2: o.c2 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1 + 1, c1: o.c1, r2: o.r2, c2: o.c2 }]), 'todo');
        else if (n === 'fillright') origen = new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r2, c2: o.c1 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1 + 1, r2: o.r2, c2: o.c2 }]), 'todo');
        else if (n === 'fillup') origen = new Rango(M, this.hoja, [{ r1: o.r2, c1: o.c1, r2: o.r2, c2: o.c2 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r2 - 1, c2: o.c2 }]), 'todo');
        else origen = new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c2, r2: o.r2, c2: o.c2 }]), origen.pegarEn(new Rango(M, this.hoja, [{ r1: o.r1, c1: o.c1, r2: o.r2, c2: o.c2 - 1 }]), 'todo');
        return VACIO;
      }
      case 'autofill': {
        var destA = argReq(a, nm, 0, 'destination'), tipoA = aNumero(v_(arg(a, nm, 1, 'type', 0)));
        if (!(destA instanceof Rango)) throw err(13);
        this.autoRellenar(destA, tipoA);
        return VACIO;
      }
      case 'addcomment': { H.ponerComentario && H.ponerComentario(this.hoja, lim.r1, lim.c1, aTexto(v_(arg(a, nm, 0, 'text', '')))); return comentarioObj(this); }
      case 'addcommentthreaded': { H.ponerComentario && H.ponerComentario(this.hoja, lim.r1, lim.c1, aTexto(v_(arg(a, nm, 0, 'text', '')))); return comentarioObj(this); }
      case 'comment': return H.comentario && H.comentario(this.hoja, lim.r1, lim.c1) ? comentarioObj(this) : null;
      case 'name': { var lista = H.listaNombres ? H.listaNombres() : []; for (var i = 0; i < lista.length; i++) { var rn = H.rangoNombrado(lista[i]); if (rn && rn.hoja === this.hoja && rn.r1 === lim.r1 && rn.c1 === lim.c1 && rn.r2 === lim.r2 && rn.c2 === lim.c2) return M.coleccionNombres().obtener('', [lista[i]], {}); } throw err(1004); }
      case 'next': return this.celda(lim.r1, lim.c1 + 1);
      case 'previous': return lim.c1 > 0 ? this.celda(lim.r1, lim.c1 - 1) : null;
      case 'printout': case 'printpreview': case 'speak': case 'dirty': case 'group': case 'ungroup': case 'removeduplicates':
        if (n === 'removeduplicates') { this.quitarDuplicados(arg(a, nm, 0, 'columns'), aNumero(v_(arg(a, nm, 1, 'header', 2)))); }
        return VACIO;
      case 'hyperlinks': return coleccionNoSoportada(M, 'Hyperlinks', { nombre: this.hoja });
      case 'characters': return new ObjExcel('Characters', M, { obtener: function (k) { if (k === 'font') return self.fuente(); if (k === 'text') return H.leerTexto(self.hoja, lim.r1, lim.c1); return NO_ENCONTRADO; }, asignar: function () { return NO_ENCONTRADO; } });
      case 'dependents': case 'precedents': case 'directdependents': case 'directprecedents': throw err(1004, 'No se encontraron celdas');
      case 'listobject': return null;
      case 'validation': return validacionObj(this);
      case 'formatconditions': return coleccionNoSoportada(M, 'FormatConditions', { nombre: this.hoja });
      case 'copyfromrecordset': case 'copypicture': case 'texttocolumns': case 'consolidate': case 'subtotal': case 'advancedfilter': case 'goalseek': case 'table': case 'pivottable': case 'tablestyle':
        throw err(32809, 'Range.' + n + ' todavía no está disponible en la matriz.');
    }
    return NO_ENCONTRADO;
  },
  areasUsadasHoja: function () { var u = this.H().ultimaCelda(this.hoja); return [{ r1: 0, c1: 0, r2: Math.max(0, u.fila), c2: Math.max(0, u.col) }]; },
  asignaConArgs: function (n) { return n === 'value' || n === 'item' || n === 'cells'; },
  asignar: function (n, a, v) {
    var H = this.H(), self = this;
    switch (n) {
      case '': case 'value': case 'value2':
        if (a.length && n === '') { var it = this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined); it.escribirValores(v, false); return; }
        this.escribirValores(v, false); return;
      case 'item': case 'cells': { var it2 = this.item(v_(a[0]), a.length > 1 ? v_(a[1]) : undefined); it2.escribirValores(v, false); return; }
      case 'formula': case 'formulalocal': case 'formula2': case 'formulaarray': this.escribirValores(v, true); return;
      case 'formular1c1': case 'formular1c1local': case 'formula2r1c1': this.escribirValores(v, 'r1c1'); return;
      case 'numberformat': case 'numberformatlocal': this.ponerFormato({ formatoNumero: aTexto(v) }); return;
      case 'horizontalalignment': this.ponerFormato({ alinH: ALINEACIONES_H[String(aNumero(v))] || '' }); return;
      case 'verticalalignment': this.ponerFormato({ alinV: ALINEACIONES_V[String(aNumero(v))] || 'bottom' }); return;
      case 'wraptext': this.ponerFormato({ ajustar: aBooleano(v) }); return;
      case 'indentlevel': this.ponerFormato({ sangria: aNumero(v) }); return;
      case 'orientation': this.ponerFormato({ rotacion: aNumero(v) }); return;
      case 'columnwidth': { if (!H.ponerAnchoColumna) return; var b = this.limites(); for (var c = b.c1; c <= Math.min(b.c2, b.c1 + 200); c++) H.ponerAnchoColumna(this.hoja, c, aNumero(v)); return; }
      case 'rowheight': { if (!H.ponerAltoFila) return; var b2 = this.limites(), u = H.ultimaCelda(this.hoja); for (var r = b2.r1; r <= Math.min(b2.r2, Math.max(u.fila, b2.r1)); r++) H.ponerAltoFila(this.hoja, r, aNumero(v)); return; }
      case 'hidden': {
        var oc = aBooleano(v), b3 = this.limites();
        if (this.esColumnaEntera() || this.modo === 'columnas') { for (var c3 = b3.c1; c3 <= b3.c2; c3++) H.ocultarColumna && H.ocultarColumna(this.hoja, c3, oc); }
        else { var u3 = H.ultimaCelda(this.hoja); for (var r3 = b3.r1; r3 <= Math.min(b3.r2, Math.max(u3.fila, b3.r1) + 100); r3++) H.ocultarFila && H.ocultarFila(this.hoja, r3, oc); }
        return;
      }
      case 'mergecells': this.combinar(aBooleano(v)); return;
      case 'name': H.ponerRangoNombrado && H.ponerRangoNombrado(aTexto(v), this.refHost()); return;
      case 'style': { var nomE = v instanceof ObjExcel && v.tipoNombre === 'Style' ? v.obtener('name') : aTexto(v), selfE = this; if (!H.ponerEstiloCelda) return; this.cadaCelda(function (r, c) { H.ponerEstiloCelda(selfE.hoja, r, c, nomE); }, true); return; }
      case 'locked': case 'formulahidden': case 'shrinktofit': case 'addindent': case 'readingorder': case 'showdetail': case 'useStandardHeight': case 'usestandardheight': case 'usestandardwidth': return;
    }
    return NO_ENCONTRADO;
  },
  borrar: function (contenido, formato) {
    var H = this.H(), hoja = this.hoja;
    if (contenido && H.estaProtegida && H.estaProtegida(hoja)) throw err(1004, 'La hoja "' + hoja + '" está protegida');
    this.cadaCelda(function (r, c) {
      if (contenido) H.escribir(hoja, r, c, '');
      if (formato) H.ponerFormato(hoja, r, c, null, null);
    }, true);
  },
  combinar: function (si) {
    var H = this.H();
    if (!H.combinar) return;
    var self = this;
    this.areas.forEach(function (a) { H.combinar(self.hoja, a.r1, a.c1, a.r2, a.c2, si); });
  },
  autoRellenar: function (destino, tipo) {
    var H = this.H(), o = this.limites(), d = destino.limites();
    var vertical = d.c1 === o.c1 && d.c2 === o.c2;
    var nOrig = vertical ? o.r2 - o.r1 + 1 : o.c2 - o.c1 + 1;
    var largo = vertical ? d.r2 - d.r1 + 1 : d.c2 - d.c1 + 1, ancho = vertical ? o.c2 - o.c1 + 1 : o.r2 - o.r1 + 1;
    for (var k = 0; k < ancho; k++) {
      var serie = [];
      for (var i = 0; i < nOrig; i++) serie.push(vertical ? [o.r1 + i, o.c1 + k] : [o.r1 + k, o.c1 + i]);
      var crudos = serie.map(function (p) { return H.leerCrudo(this.hoja, p[0], p[1]); }, this);
      var nums = crudos.map(function (x) { return typeof x === 'number' ? x : (typeof x === 'string' && x !== '' && x.charAt(0) !== '=' && !isNaN(numeroDeTexto(x, true)) ? numeroDeTexto(x, true) : null); });
      var esSerie = tipo !== 1 && nums.every(function (x) { return x !== null; }) && (nOrig > 1 || tipo === 2);
      var paso = esSerie ? (nOrig > 1 ? (nums[nOrig - 1] - nums[0]) / (nOrig - 1) : 1) : 0;
      for (var j = nOrig; j < largo; j++) {
        var rr = vertical ? d.r1 + j : o.r1 + k, cc = vertical ? o.c1 + k : d.c1 + j;
        var src = serie[j % nOrig];
        if (esSerie) H.escribir(this.hoja, rr, cc, nums[0] + paso * j);
        else {
          var crudo = crudos[j % nOrig];
          H.escribir(this.hoja, rr, cc, typeof crudo === 'string' && crudo.charAt(0) === '=' && H.moverFormula ? H.moverFormula(crudo, rr - src[0], cc - src[1]) : (crudo === undefined || crudo === null ? '' : crudo));
        }
        H.ponerFormato(this.hoja, rr, cc, null, H.leerFormato(this.hoja, src[0], src[1]));
      }
    }
  },
  quitarDuplicados: function (columnas, encabezado) {
    var H = this.H(), b = this.esColumnaEntera() ? this.areasUsadas()[0] : this.limites(), hoja = this.hoja;
    var cols = [];
    if (columnas === undefined) for (var c = b.c1; c <= b.c2; c++) cols.push(c);
    else { var cv = v_(columnas); if (cv instanceof ArregloVBA) cols = cv.datos.map(function (x) { return b.c1 + aNumero(x) - 1; }); else cols = [b.c1 + aNumero(cv) - 1]; }
    var inicio = encabezado === 1 ? b.r1 + 1 : b.r1, vistas = {}, filas = [];
    for (var r = inicio; r <= b.r2; r++) {
      var k = cols.map(function (c) { return String(H.leerValor(hoja, r, c)).toLowerCase(); }).join('\u0001');
      if (vistas[k]) continue;
      vistas[k] = true;
      var fila = [];
      for (var c2 = b.c1; c2 <= b.c2; c2++) fila.push({ crudo: H.leerCrudo(hoja, r, c2), fmt: H.leerFormato(hoja, r, c2) });
      filas.push(fila);
    }
    for (var r2 = inicio; r2 <= b.r2; r2++) {
      var f2 = filas[r2 - inicio];
      for (var c3 = b.c1; c3 <= b.c2; c3++) {
        if (f2) { H.escribir(hoja, r2, c3, f2[c3 - b.c1].crudo || ''); H.ponerFormato(hoja, r2, c3, null, f2[c3 - b.c1].fmt); }
        else { H.escribir(hoja, r2, c3, ''); H.ponerFormato(hoja, r2, c3, null, null); }
      }
    }
  }
};
function unirAreas(celdas) {
  // Junta celdas sueltas en franjas horizontales contiguas (para que SpecialCells no devuelva miles de áreas)
  celdas.sort(function (a, b) { return a.r1 - b.r1 || a.c1 - b.c1; });
  var out = [];
  celdas.forEach(function (x) {
    var u = out[out.length - 1];
    if (u && u.r1 === x.r1 && u.r2 === x.r2 && u.c2 + 1 === x.c1) u.c2 = x.c2;
    else out.push({ r1: x.r1, c1: x.c1, r2: x.r2, c2: x.c2 });
  });
  // y franjas iguales de filas seguidas en bloques
  var bloques = [];
  out.forEach(function (x) {
    var hecho = bloques.some(function (b) { if (b.c1 === x.c1 && b.c2 === x.c2 && b.r2 + 1 === x.r1) { b.r2 = x.r2; return true; } return false; });
    if (!hecho) bloques.push(x);
  });
  return bloques;
}
function comentarioObj(rango) {
  var H = rango.H(), b = rango.limites();
  return new ObjExcel('Comment', rango.modelo, {
    obtener: function (n, a, nm) {
      if (n === 'text') { var t = arg(a, nm, 0, 'text'); if (t !== undefined) { H.ponerComentario(rango.hoja, b.r1, b.c1, aTexto(v_(t))); return aTexto(v_(t)); } return H.comentario(rango.hoja, b.r1, b.c1) || ''; }
      if (n === 'delete') { H.ponerComentario(rango.hoja, b.r1, b.c1, ''); return VACIO; }
      if (n === 'visible' || n === 'shape') return false;
      if (n === 'author') return '';
      return NO_ENCONTRADO;
    },
    asignar: function (n) { if (n === 'visible') return; return NO_ENCONTRADO; }
  });
}
function validacionObj(rango) {
  var H = rango.H();
  return new ObjExcel('Validation', rango.modelo, {
    obtener: function (n, a, nm) {
      if (n === 'delete') { H.ponerValidacionLista && H.ponerValidacionLista(rango.hoja, rango.limites(), null); return VACIO; }
      if (n === 'add') {
        var tipo = aNumero(v_(arg(a, nm, 0, 'type', 3))), f1 = arg(a, nm, 3, 'formula1');
        if (tipo !== 3) throw err(32809, 'Solo se pueden crear validaciones de tipo lista desde VBA.');
        var t = aTexto(v_(f1));
        H.ponerValidacionLista && H.ponerValidacionLista(rango.hoja, rango.limites(), t.charAt(0) === '=' ? [t] : t.split(/[,;]/).map(function (x) { return x.trim(); }));
        return VACIO;
      }
      if (n === 'modify') return VACIO;
      if (n === 'type') return 3;
      return NO_ENCONTRADO;
    },
    asignar: function () { return; }
  });
}
