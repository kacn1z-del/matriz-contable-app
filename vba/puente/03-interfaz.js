// ════════════════════════════════════════════════════════════════
// PUENTE: interfaz (MsgBox/InputBox, barra de seguridad, indicador de
// ejecución, ventana de Visual Basic con macros, código, inmediato y
// complementos)
// ════════════════════════════════════════════════════════════════
var VBA_CSS = [
  '#vbaDlgOv{position:fixed;inset:0;background:rgba(15,23,42,.38);z-index:100050;display:none;align-items:center;justify-content:center;padding:12px}',
  '#vbaDlgOv.show{display:flex}',
  '.vbaDlg{background:#fff;border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.3);width:min(440px,96vw);max-height:90vh;display:flex;flex-direction:column;font-family:inherit;overflow:hidden}',
  '.vbaDlgT{padding:10px 14px;font-weight:800;font-size:14px;background:#f3f6f1;border-bottom:1px solid #e3e9e0;color:#1f2d16}',
  '.vbaDlgB{padding:16px 16px 8px;display:flex;gap:12px;overflow:auto}',
  '.vbaDlgI{font-size:28px;line-height:1}',
  '.vbaDlgX{white-space:pre-wrap;word-break:break-word;font-size:14px;color:#1f2937;flex:1}',
  '.vbaDlgB input{width:100%;box-sizing:border-box;margin-top:10px;padding:8px 10px;border:1px solid #cbd5c4;border-radius:8px;font-size:14px}',
  '.vbaDlgF{display:flex;justify-content:flex-end;gap:8px;padding:10px 14px 14px;flex-wrap:wrap}',
  '.vbaBtn{border:1px solid #cbd5c4;background:#fff;border-radius:9px;padding:7px 14px;font-weight:700;font-size:13px;cursor:pointer;color:#1f2d16}',
  '.vbaBtn.ok{background:#2e7d32;border-color:#2e7d32;color:#fff}',
  '.vbaBtn.peligro{color:#b91c1c}',
  '.vbaBtn:disabled{opacity:.5;cursor:default}',
  '#vbaChip{position:fixed;right:14px;bottom:14px;z-index:100040;background:#1f2d16;color:#fff;border-radius:999px;padding:8px 8px 8px 14px;display:none;align-items:center;gap:10px;font-size:13px;box-shadow:0 8px 24px rgba(0,0,0,.25)}',
  '#vbaChip.show{display:flex}',
  '#vbaChip button{background:#b91c1c;color:#fff;border:0;border-radius:999px;padding:5px 12px;font-weight:800;cursor:pointer}',
  '#vbaBarra{position:fixed;left:0;right:0;margin:0 auto;width:max-content;top:6px;z-index:100030;background:#fff7d6;border:1px solid #e8c95a;border-radius:12px;padding:8px 10px 8px 14px;display:none;align-items:center;gap:10px;font-size:13px;color:#5b4500;box-shadow:0 6px 18px rgba(0,0,0,.15);max-width:96vw;flex-wrap:wrap}',
  '#vbaBarra.show{display:flex}',
  '#vbaOv{position:fixed;inset:0;background:rgba(15,23,42,.38);z-index:100000;display:none;align-items:center;justify-content:center;padding:10px}',
  '#vbaOv.show{display:flex}',
  '.vbaVen{background:#fff;border-radius:16px;width:min(980px,98vw);height:min(720px,94vh);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.3)}',
  '.vbaCab{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#1f2d16;color:#fff}',
  '.vbaCab b{flex:1;font-size:15px}',
  '.vbaCab button{background:transparent;border:0;color:#fff;font-size:20px;cursor:pointer}',
  '.vbaTabs{display:flex;gap:4px;padding:8px 10px 0;border-bottom:1px solid #e3e9e0;background:#f6f8f4;overflow-x:auto}',
  '.vbaTabs button{flex:none;border:0;background:transparent;padding:8px 12px;border-radius:10px 10px 0 0;font-weight:700;color:#475569;cursor:pointer;white-space:nowrap}',
  '.vbaTabs button.act{background:#fff;color:#1f2d16;box-shadow:0 -1px 0 #e3e9e0 inset}',
  '.vbaCuerpo{flex:1;overflow:auto;padding:12px 14px;font-size:13px;color:#1f2937}',
  '.vbaNota{background:#f3f6f1;border:1px solid #e3e9e0;border-radius:10px;padding:8px 10px;margin:8px 0;color:#334155}',
  '.vbaNota.alerta{background:#fff7d6;border-color:#e8c95a;color:#5b4500}',
  '.vbaLista{border:1px solid #e3e9e0;border-radius:12px;overflow:hidden;margin:8px 0}',
  '.vbaFila{display:flex;align-items:center;gap:10px;padding:8px 10px;border-top:1px solid #eef2ec}',
  '.vbaFila:first-child{border-top:0}',
  '.vbaFila .n{flex:1;min-width:0}',
  '.vbaFila .n b{font-family:Consolas,Menlo,monospace}',
  '.vbaFila .n small{display:block;color:#64748b}',
  '.vbaH{font-weight:800;margin:14px 0 4px;color:#1f2d16}',
  '.vbaEd{display:flex;gap:10px;height:100%;min-height:380px}',
  '.vbaMods{width:200px;flex:none;display:flex;flex-direction:column;gap:6px}',
  '.vbaMods .lst{flex:1;overflow:auto;border:1px solid #e3e9e0;border-radius:10px}',
  '.vbaMods .it{padding:7px 9px;cursor:pointer;border-top:1px solid #eef2ec;font-family:Consolas,Menlo,monospace;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.vbaMods .it.act{background:#e8f3e5;font-weight:800}',
  '.vbaMods .it small{color:#64748b;font-family:inherit}',
  '.vbaCod{flex:1;display:flex;flex-direction:column;gap:6px;min-width:0}',
  '.vbaCod textarea{flex:1;width:100%;box-sizing:border-box;font-family:Consolas,Menlo,monospace;font-size:13px;line-height:1.45;border:1px solid #cbd5c4;border-radius:10px;padding:8px 10px;resize:none;white-space:pre;overflow:auto;tab-size:4;color:#0f172a}',
  '.vbaErr{color:#b91c1c;font-size:12.5px;white-space:pre-wrap}',
  '.vbaBarraEd{display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
  '.vbaInm{display:flex;flex-direction:column;height:100%;min-height:300px;gap:8px}',
  '.vbaInm pre{flex:1;margin:0;background:#0f172a;color:#e2e8f0;border-radius:10px;padding:10px;overflow:auto;font-family:Consolas,Menlo,monospace;font-size:12.5px;white-space:pre-wrap}',
  '.vbaInm input{font-family:Consolas,Menlo,monospace;padding:8px 10px;border:1px solid #cbd5c4;border-radius:10px;font-size:13px}',
  '.vbaSw{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#334155}',
  '@media (max-width:640px){.vbaEd{flex-direction:column}.vbaMods{width:auto}.vbaMods .lst{max-height:120px}.vbaCod textarea{min-height:300px}}'
].join('\n');
function vbaUI() {
  if (document.getElementById('vbaDlgOv')) return;
  var st = document.createElement('style'); st.textContent = VBA_CSS; document.head.appendChild(st);
  var d = document.createElement('div'); d.id = 'vbaDlgOv'; document.body.appendChild(d);
  var chip = document.createElement('div'); chip.id = 'vbaChip';
  chip.innerHTML = '<span id="vbaChipT">⏳ Ejecutando macro…</span><button type="button" title="Detener (Esc)">■ Detener</button>';
  chip.querySelector('button').addEventListener('click', vbaDetener);
  document.body.appendChild(chip);
  var barra = document.createElement('div'); barra.id = 'vbaBarra';
  barra.innerHTML = '<span>🛡️ <b>Advertencia de seguridad</b> — Este libro tiene macros VBA y están deshabilitadas.</span>' +
    '<button type="button" class="vbaBtn ok" id="vbaBarraSi">Habilitar contenido</button><button type="button" class="vbaBtn" id="vbaBarraVer">Ver código</button><button type="button" class="vbaBtn" id="vbaBarraNo" title="Cerrar">✕</button>';
  document.body.appendChild(barra);
  document.getElementById('vbaBarraSi').addEventListener('click', vbaHabilitarContenido);
  document.getElementById('vbaBarraVer').addEventListener('click', function () { vbaAbrir('codigo'); });
  document.getElementById('vbaBarraNo').addEventListener('click', function () { barra.classList.remove('show'); vbaEstado.barraCerrada = vbaFirmaCodigo(vbaDatos()); });
  var ov = document.createElement('div'); ov.id = 'vbaOv';
  ov.innerHTML = '<div class="vbaVen" role="dialog" aria-label="Visual Basic"><div class="vbaCab"><span>📜</span><b>Visual Basic para Aplicaciones</b><button type="button" id="vbaCerrar" title="Cerrar">✕</button></div>' +
    '<div class="vbaTabs"><button type="button" data-t="macros">▶ Macros</button><button type="button" data-t="codigo">📝 Código</button><button type="button" data-t="inmediato">⌨ Inmediato</button><button type="button" data-t="complementos">🧩 Complementos</button><button type="button" data-t="ayuda">ℹ Compatibilidad</button></div>' +
    '<div class="vbaCuerpo" id="vbaCuerpo"></div></div>';
  document.body.appendChild(ov);
  document.getElementById('vbaCerrar').addEventListener('click', vbaCerrarVentana);
  ov.addEventListener('mousedown', function (e) { if (e.target === ov) vbaCerrarVentana(); });
  ov.querySelectorAll('.vbaTabs button').forEach(function (b) { b.addEventListener('click', function () { vbaAbrir(b.getAttribute('data-t')); }); });
  var inp = document.createElement('input'); inp.type = 'file'; inp.id = 'vbaArchivoComp'; inp.accept = '.xlam,.xla,.xlsm,.xls,.xlsb,.bas,.cls,.txt'; inp.style.display = 'none';
  inp.addEventListener('change', vbaAlElegirComplemento);
  document.body.appendChild(inp);
  var inp2 = document.createElement('input'); inp2.type = 'file'; inp2.id = 'vbaArchivoMod'; inp2.accept = '.bas,.cls,.txt,.xlsm,.xls,.xlsb,.xlam'; inp2.style.display = 'none';
  inp2.addEventListener('change', vbaAlImportarModulo);
  document.body.appendChild(inp2);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && vbaRun.corriendo && !document.getElementById('vbaDlgOv').classList.contains('show') && !(typeof vbaUFAbierto === 'function' && vbaUFAbierto())) { vbaDetener(); e.preventDefault(); return; }
    if (e.altKey && (e.key === 'F11' || e.keyCode === 122)) { e.preventDefault(); vbaAbrir('codigo'); }
    else if (e.altKey && (e.key === 'F8' || e.keyCode === 119)) { e.preventDefault(); vbaAbrir('macros'); }
  }, true);
}
function vbaEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

// ── Cuadros de diálogo (MsgBox, InputBox, errores) ──
var vbaColaDialogos = Promise.resolve();
function vbaDialogo(o) {
  vbaUI();
  var p = vbaColaDialogos.then(function () {
    return new Promise(function (resolver) {
      var ov = document.getElementById('vbaDlgOv');
      var botones = o.botones && o.botones.length ? o.botones : [{ texto: 'Aceptar', valor: 1, ok: true }];
      ov.innerHTML = '<div class="vbaDlg" role="alertdialog"><div class="vbaDlgT">' + vbaEsc(o.titulo || 'Microsoft Excel') + '</div><div class="vbaDlgB">' +
        (o.icono ? '<div class="vbaDlgI">' + o.icono + '</div>' : '') + '<div style="flex:1;min-width:0"><div class="vbaDlgX">' + vbaEsc(o.texto) + '</div>' +
        (o.entrada ? '<input type="text" id="vbaDlgIn" autocomplete="off">' : '') + '</div></div><div class="vbaDlgF"></div></div>';
      var pie = ov.querySelector('.vbaDlgF'), hecho = false;
      function terminar(b) {
        if (hecho) return; hecho = true;
        var inp = document.getElementById('vbaDlgIn');
        ov.classList.remove('show'); ov.innerHTML = '';
        document.removeEventListener('keydown', teclas, true);
        resolver({ valor: b.valor, texto: inp ? inp.value : null, cancelado: !!b.cancelar });
      }
      botones.forEach(function (b) {
        var el = document.createElement('button'); el.type = 'button'; el.className = 'vbaBtn' + (b.ok ? ' ok' : ''); el.textContent = b.texto;
        el.addEventListener('click', function () { terminar(b); });
        pie.appendChild(el);
      });
      function teclas(e) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); var c = botones.filter(function (b) { return b.cancelar; })[0] || (botones.length === 1 ? botones[0] : null); if (c) terminar(c); }
        else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); terminar(botones.filter(function (b) { return b.ok; })[0] || botones[0]); }
      }
      document.addEventListener('keydown', teclas, true);
      ov.classList.add('show');
      var inp = document.getElementById('vbaDlgIn');
      if (inp) { inp.value = o.entrada.valor || ''; setTimeout(function () { inp.focus(); inp.select(); }, 30); }
      else { var bOk = pie.querySelector('.ok') || pie.querySelector('button'); if (bOk) setTimeout(function () { bOk.focus(); }, 30); }
    });
  });
  vbaColaDialogos = p.then(function () {}, function () {});
  return p;
}
var VBA_BOTONES_MSG = {
  0: [['Aceptar', 1]], 1: [['Aceptar', 1], ['Cancelar', 2, 1]], 2: [['Anular', 3], ['Reintentar', 4], ['Omitir', 5]],
  3: [['Sí', 6], ['No', 7], ['Cancelar', 2, 1]], 4: [['Sí', 6], ['No', 7]], 5: [['Reintentar', 4], ['Cancelar', 2, 1]]
};
function vbaMsgBox(texto, botones, titulo) {
  botones = botones | 0;
  if (vbaRun.corriendo) vbaPintar(false);
  var juego = VBA_BOTONES_MSG[botones & 7] || VBA_BOTONES_MSG[0], def = (botones >> 8) & 3;
  var icono = { 16: '⛔', 32: '❓', 48: '⚠️', 64: 'ℹ️' }[botones & 0x70] || '';
  var lista = juego.map(function (b, i) { return { texto: b[0], valor: b[1], ok: i === Math.min(def, juego.length - 1), cancelar: !!b[2] }; });
  if (juego.length === 1) lista[0].cancelar = true;
  return vbaDialogo({ titulo: titulo || 'Microsoft Excel', icono: icono, texto: String(texto), botones: lista }).then(function (r) { return r.valor; });
}
function vbaInputBox(texto, titulo, def, tipo) {
  if (vbaRun.corriendo) vbaPintar(false);
  var botones = [{ texto: 'Cancelar', valor: 0, cancelar: true }, { texto: 'Aceptar', valor: 1, ok: true }];
  var extra = (tipo & 8) ? '\n\n(Escribí una referencia, por ejemplo B2:D10)' : '';
  var sel = (tipo & 8) && vbaRun.corriendo ? vbaHost().seleccion() : null;
  var valor = def || (sel ? cellId(sel.r1, sel.c1) + (sel.r1 !== sel.r2 || sel.c1 !== sel.c2 ? ':' + cellId(sel.r2, sel.c2) : '') : '');
  return vbaDialogo({ titulo: titulo || 'Microsoft Excel', texto: String(texto) + extra, entrada: { valor: valor }, botones: botones }).then(function (r) { return r.valor === 1 ? r.texto : null; });
}

// ── Indicador "Ejecutando…" y detener ──
var vbaNombreEnCurso = '';
function vbaChipNombre(n) { vbaNombreEnCurso = String(n || '').replace(/^.*\./, ''); }
function vbaChip(si) {
  vbaUI();
  var c = document.getElementById('vbaChip');
  if (si) { document.getElementById('vbaChipT').textContent = '⏳ Ejecutando' + (vbaNombreEnCurso ? ' «' + vbaNombreEnCurso + '»' : ' macro') + '…'; c.classList.add('show'); }
  else { c.classList.remove('show'); vbaNombreEnCurso = ''; }
}
function vbaDetener() { if (vbaEstado.proyecto) vbaEstado.proyecto.cancelar(); }

// ── Barra "Habilitar contenido" ──
function vbaActualizarBarra() {
  vbaUI();
  var b = document.getElementById('vbaBarra'), v = vbaDatos();
  var mostrar = !!v && !vbaConfiable() && vbaEstado.barraCerrada !== vbaFirmaCodigo(v);
  b.classList.toggle('show', mostrar);
}
function vbaHabilitarContenido() {
  vbaConfiar(); vbaReiniciarProyecto(); vbaActualizarBarra();
  if (typeof renderAllCells === 'function') renderAllCells();
  var p = vbaAsegurarProyecto();
  var st = document.getElementById('saveStatus');
  if (p && p.errores.length && st) st.textContent = '⚠ VBA: ' + p.errores.length + ' error(es) de sintaxis — revisalos en Visual Basic';
  else if (st) st.textContent = '🛡️ Macros habilitadas para este libro';
  vbaAlAbrirLibro();
  if (document.getElementById('vbaOv').classList.contains('show')) vbaAbrir(vbaPestana);
}

// ── Consola (ventana Inmediato) ──
function vbaConsolaAgregar(t) {
  String(t).split(/\r?\n/).forEach(function (l) { vbaRun.consola.push(l); });
  if (vbaRun.consola.length > 2000) vbaRun.consola.splice(0, vbaRun.consola.length - 2000);
  var pre = document.getElementById('vbaInmSalida');
  if (pre) { pre.textContent = vbaRun.consola.join('\n'); pre.scrollTop = pre.scrollHeight; }
  if (window.console) console.log('[VBA] ' + t);
}

// ── Ventana de Visual Basic ──
var vbaPestana = 'macros', vbaModSel = 0;
function vbaCerrarVentana() { var ov = document.getElementById('vbaOv'); if (ov) ov.classList.remove('show'); }
function vbaAbrir(pestana, opciones) {
  vbaUI();
  vbaPestana = pestana || vbaPestana || 'macros';
  var ov = document.getElementById('vbaOv');
  ov.classList.add('show');
  ov.querySelectorAll('.vbaTabs button').forEach(function (b) { b.classList.toggle('act', b.getAttribute('data-t') === vbaPestana); });
  var cu = document.getElementById('vbaCuerpo');
  ({ macros: vbaPintarMacros, codigo: vbaPintarCodigo, inmediato: vbaPintarInmediato, complementos: vbaPintarComplementos, ayuda: vbaPintarAyuda }[vbaPestana] || vbaPintarMacros)(cu, opciones || {});
}
function vbaAvisoConfianza() {
  var v = vbaDatos();
  if (!v || vbaConfiable()) return '';
  return '<div class="vbaNota alerta">🛡️ Las macros de este libro están <b>deshabilitadas</b>. Revisá el código en la pestaña Código y, si confiás en su origen, habilitalas. ' +
    '<button type="button" class="vbaBtn ok" data-acc="habilitar">Habilitar contenido</button></div>';
}
function vbaEnlazarAcciones(cu) {
  cu.querySelectorAll('[data-acc]').forEach(function (b) {
    b.addEventListener('click', function () {
      var a = b.getAttribute('data-acc'), x = b.getAttribute('data-x');
      if (a === 'habilitar') vbaHabilitarContenido();
      else if (a === 'correr') vbaEjecutarMacro(x);
      else if (a === 'ir') { var p = x.split('|'); vbaAbrir('codigo', { modulo: p[0], linea: +p[1] }); }
      else if (a === 'codigo') vbaAbrir('codigo');
      else if (a === 'instalar') document.getElementById('vbaArchivoComp').click();
    });
  });
}
function vbaPintarMacros(cu) {
  var v = vbaDatos(), html = vbaAvisoConfianza();
  if (!v) {
    html += '<div class="vbaNota">Este libro todavía no tiene código VBA.<br>• Abrí un libro con macros (<b>.xlsm</b>, <b>.xls</b>, <b>.xlsb</b>) desde <b>Importar Excel</b>: el código se trae solo.<br>• O escribí tus propias macros en la pestaña <b>Código</b>.</div>' +
      '<button type="button" class="vbaBtn ok" data-acc="codigo">📝 Escribir una macro</button>';
  }
  var p = vbaAsegurarProyecto(), conf = vbaConfiable();
  if (v) {
    var lista = [];
    if (p && conf) lista = p.macros();
    else {
      v.modulos.forEach(function (m) {
        if (m.tipo !== 'modulo') return;
        var re = /^[ \t]*(?:Public[ \t]+)?Sub[ \t]+([A-Za-z_À-ɏ][\wÀ-ɏ]*)[ \t]*\([ \t]*\)/gim, mm;
        while ((mm = re.exec(m.codigo))) lista.push({ nombre: mm[1], modulo: m.nombre, completo: m.nombre + '.' + mm[1], linea: m.codigo.slice(0, mm.index).split('\n').length });
      });
    }
    html += '<div class="vbaH">Macros' + (v.archivo ? ' de ' + vbaEsc(v.archivo) : '') + '</div>';
    if (!lista.length) html += '<div class="vbaNota">No hay macros que se puedan ejecutar sin argumentos (Sub públicas).</div>';
    else html += '<div class="vbaLista">' + lista.map(function (m) {
      return '<div class="vbaFila"><div class="n"><b>' + vbaEsc(m.nombre) + '</b><small>' + vbaEsc(m.modulo) + '</small></div>' +
        '<button type="button" class="vbaBtn" data-acc="ir" data-x="' + vbaEsc(m.modulo + '|' + (m.linea || 1)) + '">Ver</button>' +
        '<button type="button" class="vbaBtn ok" data-acc="correr" data-x="' + vbaEsc(m.completo) + '"' + (conf ? '' : ' disabled') + '>▶ Ejecutar</button></div>';
    }).join('') + '</div>';
  }
  if (p) {
    var fns = p.funciones();
    if (fns.length) {
      html += '<div class="vbaH">Funciones para usar en celdas</div><div class="vbaNota">Se escriben como cualquier fórmula, por ejemplo <b>=' + vbaEsc(fns[0].nombre) + '(' + vbaEsc(fns[0].params.map(function (x, i) { return i ? 'B' + (i + 1) : 'A2'; }).join(';')) + ')</b></div>' +
        '<div class="vbaLista">' + fns.map(function (f) { return '<div class="vbaFila"><div class="n"><b>' + vbaEsc(f.nombre) + '(' + vbaEsc(f.params.join('; ')) + ')</b><small>' + (f.deComplemento ? '🧩 complemento · ' : '') + vbaEsc(f.modulo) + '</small></div></div>'; }).join('') + '</div>';
    }
    var evs = [];
    p.modulos.forEach(function (m) { if (m.ast && m.tipo === 'documento') m.ast.orden.forEach(function (k) { if (/^(workbook|worksheet)_/i.test(m.ast.procs[k].nombre)) evs.push(m.nombre + '.' + m.ast.procs[k].nombre); }); });
    if (evs.length) html += '<div class="vbaH">Eventos</div><div class="vbaNota">' + evs.map(vbaEsc).join(' · ') + '</div>';
    if (p.errores.length) html += '<div class="vbaH">Errores de compilación</div>' + p.errores.map(function (e) { return '<div class="vbaErr">⛔ ' + vbaEsc(e.modulo) + (e.linea ? ' línea ' + e.linea : '') + ': ' + vbaEsc(e.mensaje) + '</div>'; }).join('');
  }
  cu.innerHTML = html;
  vbaEnlazarAcciones(cu);
}
function vbaNombreModuloLibre(base) {
  var v = vbaDatos(), usados = {}, i = 1;
  (v ? v.modulos : []).forEach(function (m) { usados[m.nombre.toLowerCase()] = 1; });
  while (usados[(base + i).toLowerCase()]) i++;
  return base + i;
}
function vbaAsegurarDatos() {
  if (!opcionesLibro.vba || !opcionesLibro.vba.modulos) opcionesLibro.vba = { proyecto: 'VBAProject', archivo: '', modulos: [], codigos: {} };
  return opcionesLibro.vba;
}
function vbaGuardarCodigoEditado(confiarYa) {
  var v = vbaDatos();
  if (v && confiarYa) vbaConfiar(); // lo que escribís vos es de confianza
  vbaEstado.version++; vbaEstado.proyecto = null; vbaEstado.firma = null;
  if (typeof invalidarCalculoTodo === 'function') invalidarCalculoTodo();
  if (typeof renderAllCells === 'function') renderAllCells();
  autoSave(); vbaActualizarBarra();
}
function vbaPintarCodigo(cu, op) {
  var v = vbaDatos(), mods = v ? v.modulos : [];
  if (op.modulo) { var ix = mods.map(function (m) { return m.nombre.toLowerCase(); }).indexOf(String(op.modulo).toLowerCase()); if (ix !== -1) vbaModSel = ix; }
  if (vbaModSel >= mods.length) vbaModSel = 0;
  var icono = { modulo: '📄', clase: '🧱', documento: '📗', formulario: '🪟' };
  var html = vbaAvisoConfianza() + '<div class="vbaEd"><div class="vbaMods"><div class="lst">' +
    (mods.length ? mods.map(function (m, i) {
      var det = m.tipo === 'documento' ? (v.codigos && v.codigos[m.nombre] ? ' (' + v.codigos[m.nombre] + ')' : '') : '';
      return '<div class="it' + (i === vbaModSel ? ' act' : '') + '" data-i="' + i + '">' + (icono[m.tipo] || '📄') + ' ' + vbaEsc(m.nombre) + '<small>' + vbaEsc(det) + '</small></div>';
    }).join('') : '<div class="it" style="cursor:default;color:#64748b">(sin módulos)</div>') +
    '</div><div class="vbaBarraEd"><button type="button" class="vbaBtn" id="vbaNuevoMod">+ Módulo</button><button type="button" class="vbaBtn" id="vbaNuevaClase">+ Clase</button><button type="button" class="vbaBtn" id="vbaNuevoForm" title="Nuevo formulario (UserForm)">+ Formulario</button><button type="button" class="vbaBtn" id="vbaImpMod" title="Importar .bas / .cls o el código de otro libro">📥 Importar</button></div></div>' +
    '<div class="vbaCod">';
  if (mods.length) {
    var m = mods[vbaModSel];
    html += '<div class="vbaBarraEd"><b style="font-family:Consolas,Menlo,monospace">' + vbaEsc(m.nombre) + '</b><span style="flex:1"></span>' +
      '<button type="button" class="vbaBtn ok" id="vbaGuardar">💾 Guardar</button>' +
      (m.tipo === 'formulario' ? '<button type="button" class="vbaBtn" id="vbaDisenar" title="Diseñar el formulario (Mayús+F7)">🪟 Diseño</button><button type="button" class="vbaBtn" id="vbaCorrerAqui" title="Muestra el formulario (F5)">▶ Mostrar</button>'
        : '<button type="button" class="vbaBtn" id="vbaCorrerAqui" title="Ejecuta la Sub donde está el cursor (F5)">▶ Ejecutar</button>') +
      '<button type="button" class="vbaBtn" id="vbaRenMod">Renombrar</button><button type="button" class="vbaBtn" id="vbaExpMod">📤 Exportar</button>' +
      (m.tipo === 'documento' ? '' : '<button type="button" class="vbaBtn peligro" id="vbaBorrarMod">Quitar</button>') + '</div>' +
      '<textarea id="vbaTexto" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea><div class="vbaErr" id="vbaErrores"></div>';
  } else html += '<div class="vbaNota">Creá un módulo con <b>+ Módulo</b> y escribí, por ejemplo:<pre style="margin:6px 0 0">Sub Saludar()\n    MsgBox "Hola desde VBA"\n    Range("A1").Value = Date\nEnd Sub</pre></div>';
  html += '</div></div>';
  cu.innerHTML = html;
  vbaEnlazarAcciones(cu);
  cu.querySelectorAll('.vbaMods .it[data-i]').forEach(function (el) { el.addEventListener('click', function () { if (vbaCambiosSinGuardar() === false) return; vbaModSel = +el.getAttribute('data-i'); vbaPintarCodigo(cu, {}); }); });
  document.getElementById('vbaNuevoMod').addEventListener('click', function () { vbaCrearModulo('modulo'); });
  document.getElementById('vbaNuevaClase').addEventListener('click', function () { vbaCrearModulo('clase'); });
  document.getElementById('vbaNuevoForm').addEventListener('click', function () { if (vbaCambiosSinGuardar() === false) return; vbaCrearFormulario(); });
  document.getElementById('vbaImpMod').addEventListener('click', function () { document.getElementById('vbaArchivoMod').click(); });
  if (!mods.length) return;
  var ta = document.getElementById('vbaTexto'), mod = mods[vbaModSel];
  ta.value = mod.codigo; ta.dataset.original = mod.codigo;
  vbaMostrarErroresModulo(mod);
  ta.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') { e.preventDefault(); var s = ta.selectionStart; ta.setRangeText('    ', s, ta.selectionEnd, 'end'); }
    else if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) { e.preventDefault(); vbaGuardarModulo(); }
    else if (e.key === 'F5') { e.preventDefault(); vbaCorrerEnCursor(); }
    else if (e.key === 'F7' && e.shiftKey && mod.tipo === 'formulario') { e.preventDefault(); if (ta.value !== ta.dataset.original) vbaGuardarModulo(); vbaAbrirDisenador(mod.nombre); }
  });
  document.getElementById('vbaGuardar').addEventListener('click', vbaGuardarModulo);
  document.getElementById('vbaCorrerAqui').addEventListener('click', vbaCorrerEnCursor);
  var dis = document.getElementById('vbaDisenar');
  if (dis) dis.addEventListener('click', function () { if (ta.value !== ta.dataset.original) vbaGuardarModulo(); vbaAbrirDisenador(mod.nombre); });
  document.getElementById('vbaExpMod').addEventListener('click', function () { vbaExportarModulo(mod); });
  document.getElementById('vbaRenMod').addEventListener('click', function () {
    var confRen = vbaConfiable();
    vbaDialogo({ titulo: 'Renombrar módulo', texto: 'Nombre nuevo para «' + mod.nombre + '»:', entrada: { valor: mod.nombre }, botones: [{ texto: 'Cancelar', valor: 0, cancelar: true }, { texto: 'Aceptar', valor: 1, ok: true }] }).then(function (r) {
      if (r.valor !== 1) return;
      var n = String(r.texto || '').trim();
      if (!/^[A-Za-zÀ-ɏ][\wÀ-ɏ]{0,30}$/.test(n)) { aviso('Nombre no válido: usá letras, números y _ (sin espacios).'); return; }
      if (mods.some(function (x) { return x !== mod && x.nombre.toLowerCase() === n.toLowerCase(); })) { aviso('Ya hay un módulo con ese nombre.'); return; }
      if (mod.tipo === 'documento' && v.codigos && v.codigos[mod.nombre] !== undefined) { v.codigos[n] = v.codigos[mod.nombre]; delete v.codigos[mod.nombre]; }
      mod.codigo = mod.codigo.replace(/(Attribute\s+VB_Name\s*=\s*")[^"]*"/i, '$1' + n + '"');
      mod.nombre = n; vbaGuardarCodigoEditado(confRen); vbaPintarCodigo(cu, {});
    });
  });
  var bb = document.getElementById('vbaBorrarMod');
  if (bb) bb.addEventListener('click', function () {
    confirmarPro('¿Quitar el módulo «' + mod.nombre + '»? Su código se borra del libro.').then(function (ok) {
      if (!ok) return;
      var conf = vbaConfiable();
      mods.splice(vbaModSel, 1); vbaModSel = 0;
      if (!mods.length) delete opcionesLibro.vba;
      vbaGuardarCodigoEditado(conf); vbaPintarCodigo(cu, {});
    });
  });
  if (op.linea) setTimeout(function () { vbaIrALinea(ta, op.linea); }, 30);
}
function vbaCambiosSinGuardar() {
  var ta = document.getElementById('vbaTexto');
  if (ta && ta.value !== ta.dataset.original) { vbaGuardarModulo(); }
  return true;
}
function vbaMostrarErroresModulo(mod) {
  var el = document.getElementById('vbaErrores'); if (!el) return;
  try { MotorVBA.parsearModulo(mod.codigo, mod.nombre); el.textContent = ''; }
  catch (e) { el.innerHTML = '⛔ Error de sintaxis' + (e.linea ? ' en la línea ' + e.linea : '') + ': ' + vbaEsc(e.message) + (e.linea ? ' <a href="#" id="vbaIrErr">ir</a>' : ''); var a = document.getElementById('vbaIrErr'); if (a) a.addEventListener('click', function (ev) { ev.preventDefault(); vbaIrALinea(document.getElementById('vbaTexto'), e.linea); }); }
}
function vbaIrALinea(ta, linea) {
  if (!ta) return;
  var l = ta.value.split('\n'), ini = 0;
  for (var i = 0; i < Math.min(linea - 1, l.length); i++) ini += l[i].length + 1;
  var fin = ini + (l[linea - 1] || '').length;
  ta.focus(); ta.setSelectionRange(ini, fin);
  var alto = parseFloat(getComputedStyle(ta).lineHeight) || 19;
  ta.scrollTop = Math.max(0, (linea - 5) * alto);
}
function vbaGuardarModulo() {
  var v = vbaDatos(), ta = document.getElementById('vbaTexto'); if (!v || !ta) return;
  var mod = v.modulos[vbaModSel]; if (!mod) return;
  var conf = vbaConfiable();
  mod.codigo = ta.value.replace(/\r\n?/g, '\n'); ta.dataset.original = mod.codigo;
  vbaGuardarCodigoEditado(conf);
  vbaMostrarErroresModulo(mod);
  var st = document.getElementById('saveStatus'); if (st) st.textContent = '💾 Módulo ' + mod.nombre + ' guardado';
}
function vbaCorrerEnCursor() {
  var ta = document.getElementById('vbaTexto'), v = vbaDatos(); if (!ta || !v) return;
  if (ta.value !== ta.dataset.original) vbaGuardarModulo();
  var mod = v.modulos[vbaModSel], antes = ta.value.slice(0, ta.selectionStart), lineas = antes.split('\n'), nombre = null;
  if (mod.tipo === 'formulario') { vbaMostrarFormulario(mod.nombre); return; }
  for (var i = lineas.length - 1; i >= 0; i--) {
    var m = /^\s*(?:(?:Public|Private|Static)\s+)*Sub\s+([A-Za-z_À-ɏ][\wÀ-ɏ]*)/i.exec(lineas[i]);
    if (m) { nombre = m[1]; break; }
    if (/^\s*End\s+Sub\b/i.test(lineas[i]) && i < lineas.length - 1) break;
  }
  if (!nombre) { vbaAbrir('macros'); return; }
  vbaEjecutarMacro(mod.nombre + '.' + nombre);
}
function vbaCrearModulo(tipo) {
  var v = vbaAsegurarDatos(), conf = vbaConfiable() || v.modulos.length === 0;
  var n = vbaNombreModuloLibre(tipo === 'clase' ? 'Clase' : 'Módulo');
  v.modulos.push({ nombre: n, tipo: tipo, codigo: 'Option Explicit\n\n' + (tipo === 'clase' ? "' Módulo de clase: se usa con  Dim x As New " + n + '\n' : 'Sub NuevaMacro()\n    \nEnd Sub\n') });
  vbaModSel = v.modulos.length - 1;
  vbaGuardarCodigoEditado(conf);
  vbaAbrir('codigo');
}
function vbaDescargar(nombre, texto) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }));
  a.download = nombre; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function vbaExportarModulo(mod) {
  var cod = mod.codigo;
  if (!/Attribute\s+VB_Name/i.test(cod)) cod = 'Attribute VB_Name = "' + mod.nombre + '"\n' + cod;
  if (mod.tipo === 'clase' && !/^VERSION/i.test(cod)) cod = 'VERSION 1.0 CLASS\nBEGIN\n  MultiUse = -1  \'True\nEND\n' + cod;
  vbaDescargar(mod.nombre + (mod.tipo === 'clase' ? '.cls' : '.bas'), cod);
}
function vbaPintarInmediato(cu) {
  cu.innerHTML = '<div class="vbaInm"><div class="vbaNota">Lo que tus macros escriben con <b>Debug.Print</b> aparece acá. También podés escribir una instrucción y tocar Enter: <b>? Range("A1").Value</b>, <b>? Date</b>, <b>Range("B2") = 5</b>.</div>' +
    '<pre id="vbaInmSalida"></pre><div style="display:flex;gap:6px"><input id="vbaInmIn" placeholder="? expresión  o  instrucción VBA" style="flex:1" autocomplete="off" spellcheck="false"><button type="button" class="vbaBtn" id="vbaInmLimpiar">Limpiar</button></div></div>';
  var pre = document.getElementById('vbaInmSalida'); pre.textContent = vbaRun.consola.join('\n'); pre.scrollTop = pre.scrollHeight;
  document.getElementById('vbaInmLimpiar').addEventListener('click', function () { vbaRun.consola = []; pre.textContent = ''; });
  var inp = document.getElementById('vbaInmIn'), hist = [], hi = 0;
  inp.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowUp' && hist.length) { hi = Math.max(0, hi - 1); inp.value = hist[hi]; e.preventDefault(); return; }
    if (e.key === 'ArrowDown' && hist.length) { hi = Math.min(hist.length, hi + 1); inp.value = hist[hi] || ''; e.preventDefault(); return; }
    if (e.key !== 'Enter') return;
    var t = inp.value.trim(); if (!t) return;
    hist.push(t); hi = hist.length; inp.value = '';
    vbaConsolaAgregar(t);
    vbaEjecutarInmediato(t).then(function () { inp.focus(); });
  });
  setTimeout(function () { inp.focus(); }, 30);
}
function vbaEjecutarInmediato(t) {
  if (vbaRun.corriendo) { vbaConsolaAgregar('(hay una macro en ejecución)'); return Promise.resolve(); }
  var p = vbaAsegurarProyecto();
  if (!p) {
    if (vbaDatos() && !vbaConfiable()) { vbaConsolaAgregar('Las macros de este libro están deshabilitadas.'); return Promise.resolve(); }
    p = MotorVBA.crearProyecto({ host: vbaHost(), modulos: [] }); vbaEstado.proyecto = p; vbaEstado.firma = '-|';
  }
  var cuerpo = /^\?/.test(t) ? 'Debug.Print ' + t.slice(1) : t;
  var info = p.agregarModulo({ nombre: '__Inmediato', tipo: 'modulo', codigo: 'Sub Inmediato__()\n' + cuerpo + '\nEnd Sub\n' });
  p.modulos.pop();
  if (info.error) { vbaConsolaAgregar('⛔ ' + info.error); p.errores.pop(); return Promise.resolve(); }
  var inst = p.crearInstancia(info);
  return p.correr({ proc: info.ast.procs['inmediato__'], inst: inst }, []).then(function () {}, function (e) {
    if (vbaEsCancelacion(e)) vbaConsolaAgregar('■ Detenido'); else vbaConsolaAgregar('⛔ Error ' + e.numero + ': ' + (e.descripcion || e.message));
  });
}
function vbaPintarComplementos(cu) {
  var lista = vbaComplementos();
  var html = '<div class="vbaNota">Un complemento de Excel (<b>.xlam</b> o <b>.xla</b>) agrega funciones y macros que quedan disponibles en <b>todos tus libros</b> de este dispositivo. Sus funciones se usan en las celdas como cualquier otra.</div>' +
    '<button type="button" class="vbaBtn ok" data-acc="instalar">📥 Instalar complemento…</button>';
  if (!lista.length) html += '<div class="vbaNota">No hay complementos instalados.</div>';
  else html += '<div class="vbaLista">' + lista.map(function (c, i) {
    var nf = 0, nm = 0;
    (c.modulos || []).forEach(function (m) { if (m.tipo !== 'modulo') return; nf += (m.codigo.match(/^\s*(?:Public\s+)?Function\s+/gim) || []).length; nm += (m.codigo.match(/^\s*(?:Public\s+)?Sub\s+/gim) || []).length; });
    return '<div class="vbaFila"><div class="n"><b>' + vbaEsc(c.nombre) + '</b><small>' + vbaEsc(c.archivo || '') + ' · ' + nf + ' funciones · ' + nm + ' macros</small></div>' +
      '<label class="vbaSw"><input type="checkbox" data-i="' + i + '" class="vbaCompAct"' + (c.activo !== false ? ' checked' : '') + '> Activo</label>' +
      '<button type="button" class="vbaBtn peligro vbaCompDel" data-i="' + i + '">Quitar</button></div>';
  }).join('') + '</div>';
  html += '<div class="vbaNota">⚠️ Los complementos <b>.xll</b> y <b>COM</b> (archivos .dll compilados para Windows) no contienen código VBA: son programas nativos de Windows y solo funcionan dentro de Excel de escritorio.</div>';
  cu.innerHTML = html;
  vbaEnlazarAcciones(cu);
  cu.querySelectorAll('.vbaCompAct').forEach(function (el) { el.addEventListener('change', function () { var l = vbaComplementos().slice(); l[+el.getAttribute('data-i')].activo = el.checked; vbaGuardarComplementos(l); if (typeof renderAllCells === 'function') renderAllCells(); }); });
  cu.querySelectorAll('.vbaCompDel').forEach(function (el) {
    el.addEventListener('click', function () {
      var l = vbaComplementos().slice(), c = l[+el.getAttribute('data-i')];
      confirmarPro('¿Quitar el complemento «' + c.nombre + '»?').then(function (ok) { if (!ok) return; l.splice(+el.getAttribute('data-i'), 1); vbaGuardarComplementos(l); if (typeof renderAllCells === 'function') renderAllCells(); vbaAbrir('complementos'); });
    });
  });
}
function vbaPintarAyuda(cu) {
  cu.innerHTML = '<div class="vbaH">Qué corre</div><div class="vbaNota">El código VBA de tus libros (.xlsm, .xls, .xlsb) y de complementos .xlam/.xla se ejecuta acá mismo, sobre la hoja: ' +
    'Sub y Function, módulos de clase, formularios (UserForm) con sus controles y eventos, Type, Enum, On Error, With, colecciones, Dictionary, RegExp, MsgBox e InputBox, y el modelo de Excel más usado ' +
    '(Range, Cells, Worksheets, Workbook, Application, WorksheetFunction, Find, Sort, AutoFilter, Copy/PasteSpecial, formatos, nombres, comentarios…). ' +
    'Las funciones de los módulos se usan en las celdas, y corren los eventos Workbook_Open, Worksheet_Change, Worksheet_Activate/Deactivate y Workbook_SheetChange.</div>' +
    '<div class="vbaH">Qué no corre (no es posible fuera de Windows)</div><div class="vbaNota">• Llamadas a DLL de Windows (<b>Declare</b>), objetos COM/ActiveX externos (Outlook, Word, Scripting.FileSystemObject sobre carpetas del disco, ADO).<br>' +
    '• Complementos <b>.xll</b> y <b>COM</b>.<br>• Controles ActiveX de terceros (calendarios, grillas…) dentro de un formulario: se ven como un recuadro con su nombre.<br>• Leer o escribir archivos del disco (Open … For Input, Dir, Kill).<br>' +
    '• Los eventos que disparan las propias macros al escribir celdas (Excel sí los dispara; acá solo los disparan tus ediciones).</div>' +
    '<div class="vbaH">Seguridad</div><div class="vbaNota">El código de un libro importado no corre hasta que tocás <b>Habilitar contenido</b>, igual que en Excel. El permiso queda guardado para ese código en este dispositivo; si el código cambia, se vuelve a pedir.</div>' +
    '<div class="vbaH">Al exportar a Excel</div><div class="vbaNota">Si el libro tiene código VBA, <b>Exportar a Excel</b> genera un <b>.xlsm</b> con las macros adentro: módulos, clases, el código de cada hoja y de ThisWorkbook. Excel lo abre con la barra de seguridad de siempre. Los formularios (UserForm) se exportan con su diseño. También podés bajar un módulo suelto con <b>📤 Exportar</b> (.bas/.cls).</div>' +
    '<div class="vbaNota">Atajos: <b>Alt+F11</b> abre el código, <b>Alt+F8</b> la lista de macros, <b>F5</b> ejecuta la Sub del cursor, <b>Esc</b> detiene una macro.</div>';
}
