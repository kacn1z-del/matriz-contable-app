// ════════════════════════════════════════════════════════════════
// 2) ANALIZADOR LÉXICO: texto VBA → lista de tokens
// Tipos: id, num, str, fecha, op, nl (fin de sentencia: salto de línea o ":"), eof
// ════════════════════════════════════════════════════════════════
function ErrorSintaxis(msg, linea, modulo) {
  var e = new Error(msg + (linea ? ' (línea ' + linea + (modulo ? ' de ' + modulo : '') + ')' : ''));
  e.esSintaxis = true; e.linea = linea; e.modulo = modulo;
  return e;
}
var RX_FECHA_LITERAL = /^#\s*(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4}(\s+\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?)?|\d{1,2}:\d{2}(:\d{2})?\s*(AM|PM)?)\s*#/i;
// "&" o "#" pegados a un nombre son sufijo de tipo (Dim n&, total# = 0) solo si
// después viene el final de la sentencia, una coma, un paréntesis, "=" o "As";
// si no, son el operador de concatenar (a& "x") o el número de archivo.
function esSufijoTipo(src, k) {
  var resto = src.substr(k, 12);
  return /^[ \t]*($|[\r\n,):=]|As\b)/i.test(resto) && !/^[ \t]*:=/.test(resto);
}
function tokenizar(src, modulo) {
  var toks = [], i = 0, n = src.length, linea = 1;
  // Une las líneas que terminan en " _" (continuación)
  src = src.replace(/[ \t]_[ \t]*\r?\n/g, function () { return '  '; });
  n = src.length;
  function push(t, v, extra) {
    var tk = { t: t, v: v, linea: linea };
    if (extra) for (var k in extra) tk[k] = extra[k];
    toks.push(tk);
    return tk;
  }
  var inicioLinea = true;
  while (i < n) {
    var c = src.charAt(i);
    if (c === '\n') { push('nl', '\n'); linea++; i++; inicioLinea = true; continue; }
    if (c === '\r') { i++; continue; }
    if (c === ' ' || c === '\t' || c === ' ') { i++; continue; }
    var espacio = i > 0 && /[ \t]/.test(src.charAt(i - 1));
    // Comentario: ' ...  o  Rem ...
    if (c === "'" || (/^rem\b/i.test(src.substr(i, 4)) && (inicioLinea || (toks.length && toks[toks.length - 1].t === 'nl')))) {
      while (i < n && src.charAt(i) !== '\n') i++;
      continue;
    }
    inicioLinea = false;
    if (c === ':') {
      if (src.charAt(i + 1) === '=') { push('op', ':='); i += 2; continue; }
      push('nl', ':'); i++; continue;
    }
    if (c === '"') {
      var s = ''; i++;
      while (i < n) {
        var ch = src.charAt(i);
        if (ch === '"') { if (src.charAt(i + 1) === '"') { s += '"'; i += 2; continue; } i++; break; }
        if (ch === '\n') break;
        s += ch; i++;
      }
      push('str', s); continue;
    }
    if (c === '#') {
      var mf = RX_FECHA_LITERAL.exec(src.substr(i, 40));
      if (mf) { push('fecha', mf[1].trim()); i += mf[0].length; continue; }
      push('op', '#'); i++; continue;
    }
    if (c === '&' && /[hHoO]/.test(src.charAt(i + 1))) {
      var base = /[hH]/.test(src.charAt(i + 1)) ? 16 : 8, j = i + 2, dig = '';
      while (j < n && (base === 16 ? /[0-9a-fA-F]/ : /[0-7]/).test(src.charAt(j))) dig += src.charAt(j++);
      if (dig) {
        if (/[&%^]/.test(src.charAt(j))) j++;
        var vNum = parseInt(dig, base);
        // &HFFFF (Integer) y &HFFFFFFFF (Long) son negativos en VBA
        if (src.charAt(j - 1) !== '&' && dig.length <= 4 && vNum > 0x7FFF) vNum -= 0x10000;
        else if (dig.length > 4 && dig.length <= 8 && vNum > 0x7FFFFFFF) vNum -= 0x100000000;
        push('num', vNum); i = j; continue;
      }
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src.charAt(i + 1)))) {
      var mN = /^(\d*\.?\d+(?:[eEdD][+\-]?\d+)?|\d+\.)/.exec(src.substr(i, 60));
      var txt = mN[0];
      i += txt.length;
      if (/[%&!#@^]/.test(src.charAt(i))) i++;
      push('num', parseFloat(txt.replace(/[dD]/, 'e')), { espacio: espacio }); continue;
    }
    if (c === '[') {
      var cierre = src.indexOf(']', i);
      if (cierre > i) { push('id', src.slice(i + 1, cierre), { espacio: espacio, corchete: true }); i = cierre + 1; continue; }
    }
    if (/[A-Za-z_À-ɏ]/.test(c)) {
      var j2 = i;
      while (j2 < n && /[A-Za-z0-9_À-ɏ]/.test(src.charAt(j2))) j2++;
      var nombre = src.slice(i, j2);
      // Sufijos de tipo: Left$, n%, x&, d#, s!, c@
      if (/[$%@]/.test(src.charAt(j2)) && !/[A-Za-z0-9_]/.test(src.charAt(j2 + 1) || '')) j2++;
      else if (/[&#]/.test(src.charAt(j2)) && esSufijoTipo(src, j2 + 1)) j2++;
      else if (src.charAt(j2) === '!' && !/[A-Za-z_\[]/.test(src.charAt(j2 + 1) || '')) j2++;
      push('id', nombre, { espacio: espacio, mayus: nombre.toUpperCase() });
      i = j2; continue;
    }
    var dos = src.substr(i, 2);
    if (dos === '<>' || dos === '<=' || dos === '>=' || dos === '=<' || dos === '=>') {
      push('op', dos === '=<' ? '<=' : dos === '=>' ? '>=' : dos, { espacio: espacio }); i += 2; continue;
    }
    if ('+-*/\\^&=<>(),.;!'.indexOf(c) !== -1) { push('op', c, { espacio: espacio }); i++; continue; }
    throw ErrorSintaxis('Carácter inesperado "' + c + '"', linea, modulo);
  }
  push('nl', '\n');
  push('eof', null);
  return toks;
}
