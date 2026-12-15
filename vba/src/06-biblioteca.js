// ════════════════════════════════════════════════════════════════
// 6) BIBLIOTECA DE VBA: funciones, constantes, Collection y Dictionary
// ════════════════════════════════════════════════════════════════
function arg(args, nombrados, i, nombre, def) {
  var v = i < args.length ? args[i] : undefined;
  if ((v === undefined || v === FALTANTE) && nombrados && nombre && nombrados[nombre] !== undefined) v = nombrados[nombre];
  if (v === undefined || v === FALTANTE) return def;
  return v;
}
function argReq(args, nombrados, i, nombre) {
  var v = arg(args, nombrados, i, nombre);
  if (v === undefined) throw err(449, 'Falta el argumento "' + nombre + '"');
  return v;
}
function N(args, n, i, nombre, def) { var v = arg(args, n, i, nombre, def); if (v === undefined) throw err(449, 'Falta el argumento "' + nombre + '"'); return aNumero(v_(v)); }
function T(args, n, i, nombre, def) { var v = arg(args, n, i, nombre, def); if (v === undefined) throw err(449, 'Falta el argumento "' + nombre + '"'); v = v_(v); if (v === NULO) return NULO; return aTexto(v); }
var COLORES_VB = { vbblack: 0, vbred: 255, vbgreen: 65280, vbyellow: 65535, vbblue: 16711680, vbmagenta: 16711935, vbcyan: 16776960, vbwhite: 16777215 };
var CONSTANTES = {
  'true': true, 'false': false, 'empty': VACIO, 'null': NULO, 'nothing': null,
  vbcrlf: '\r\n', vbnewline: '\r\n', vbcr: '\r', vblf: '\n', vbtab: '\t', vbnullstring: '', vbnullchar: '\0', vbback: '\b', vbformfeed: '\f', vbverticaltab: '\v',
  vbokonly: 0, vbokcancel: 1, vbabortretryignore: 2, vbyesnocancel: 3, vbyesno: 4, vbretrycancel: 5,
  vbcritical: 16, vbquestion: 32, vbexclamation: 48, vbinformation: 64, vbdefaultbutton1: 0, vbdefaultbutton2: 256, vbdefaultbutton3: 512, vbapplicationmodal: 0, vbsystemmodal: 4096, vbmsgboxsetforeground: 65536,
  vbok: 1, vbcancel: 2, vbabort: 3, vbretry: 4, vbignore: 5, vbyes: 6, vbno: 7,
  vbbinarycompare: 0, vbtextcompare: 1, vbdatabasecompare: 2,
  vbuppercase: 1, vblowercase: 2, vbpropercase: 3, vbunicode: 64, vbfromunicode: 128,
  vbsunday: 1, vbmonday: 2, vbtuesday: 3, vbwednesday: 4, vbthursday: 5, vbfriday: 6, vbsaturday: 7, vbusesystemdayofweek: 0, vbfirstjan1: 1, vbfirstfourdays: 2, vbfirstfullweek: 3,
  vbgeneraldate: 0, vblongdate: 1, vbshortdate: 2, vblongtime: 3, vbshorttime: 4,
  vbempty: 0, vbnull: 1, vbinteger: 2, vblong: 3, vbsingle: 4, vbdouble: 5, vbcurrency: 6, vbdate: 7, vbstring: 8, vbobject: 9, vberror: 10, vbboolean: 11, vbvariant: 12, vbdecimal: 14, vbbyte: 17, vbarray: 8192,
  vbusedefault: -2, vbtrue: -1, vbfalse: 0, vbobjecterror: -2147221504,
  vbblack: 0, vbred: 255, vbgreen: 65280, vbyellow: 65535, vbblue: 16711680, vbmagenta: 16711935, vbcyan: 16776960, vbwhite: 16777215,
  // Formularios (UserForm / MSForms)
  vbmodal: 1, vbmodeless: 0, vbformcontrolmenu: 0, vbformcode: 1, vbappwindows: 2, vbapptaskmanager: 3, vbformmdiform: 4,
  fmmultiselectsingle: 0, fmmultiselectmulti: 1, fmmultiselectextended: 2, fmstyledropdowncombo: 0, fmstyledropdownlist: 2,
  fmorientationauto: -1, fmorientationvertical: 0, fmorientationhorizontal: 1, fmtextalignleft: 1, fmtextaligncenter: 2, fmtextalignright: 3,
  fmborderstylenone: 0, fmborderstylesingle: 1, fmspecialeffectflat: 0, fmspecialeffectraised: 1, fmspecialeffectsunken: 2, fmspecialeffectetched: 3, fmspecialeffectbump: 6,
  fmbackstyletransparent: 0, fmbackstyleopaque: 1, fmscrollbarsnone: 0, fmscrollbarshorizontal: 1, fmscrollbarsvertical: 2, fmscrollbarsboth: 3,
  fmpicturesizemodeclip: 0, fmpicturesizemodestretch: 1, fmpicturesizemodezoom: 3, fmmatchentryfirstletter: 0, fmmatchentrycomplete: 1, fmmatchentrynone: 2,
  fmliststyleplain: 0, fmliststyleoption: 1, fmmousepointerdefault: 0, fmmousepointerarrow: 1, fmmousepointerhourglass: 11, fmenterfieldbehaviorselectall: 0, fmenterfieldbehaviorrecallselection: 1,
  fmcyclealltabs: 0, fmcyclecurrentform: 2, fmtabstyletabs: 0, fmtabstylebuttons: 1, fmtabstylenone: 2,
  vbkeyreturn: 13, vbkeyescape: 27, vbkeytab: 9, vbkeyback: 8, vbkeydelete: 46, vbkeyinsert: 45, vbkeyspace: 32, vbkeyup: 38, vbkeydown: 40, vbkeyleft: 37, vbkeyright: 39,
  vbkeyhome: 36, vbkeyend: 35, vbkeypageup: 33, vbkeypagedown: 34, vbkeyshift: 16, vbkeycontrol: 17, vbkeymenu: 18, vbkeyadd: 107, vbkeysubtract: 109, vbkeydecimal: 110,
  vbkeyf1: 112, vbkeyf2: 113, vbkeyf3: 114, vbkeyf4: 115, vbkeyf5: 116, vbkeyf6: 117, vbkeyf7: 118, vbkeyf8: 119, vbkeyf9: 120, vbkeyf10: 121, vbkeyf11: 122, vbkeyf12: 123, vbkey0: 48, vbkey1: 49, vbkey2: 50, vbkey3: 51, vbkey4: 52, vbkey5: 53, vbkey6: 54, vbkey7: 55, vbkey8: 56, vbkey9: 57, vbkeya: 65, vbkeyb: 66, vbkeyc: 67, vbkeyd: 68, vbkeye: 69, vbkeyf: 70, vbkeyg: 71, vbkeyh: 72, vbkeyi: 73, vbkeyj: 74, vbkeyk: 75, vbkeyl: 76, vbkeym: 77, vbkeyn: 78, vbkeyo: 79, vbkeyp: 80, vbkeyq: 81, vbkeyr: 82, vbkeys: 83, vbkeyt: 84, vbkeyu: 85, vbkeyv: 86, vbkeyw: 87, vbkeyx: 88, vbkeyy: 89, vbkeyz: 90,
  // Excel
  xlup: -4162, xldown: -4121, xltoleft: -4159, xltoright: -4161,
  xlvalues: -4163, xlformulas: -4123, xlcomments: -4144, xlpart: 2, xlwhole: 1, xlbyrows: 1, xlbycolumns: 2, xlnext: 1, xlprevious: 2,
  xlascending: 1, xldescending: 2, xlyes: 1, xlno: 2, xlguess: 0, xlsortonvalues: 0, xltoptobottom: 1, xllefttoright: 2,
  xlpastevalues: -4163, xlpasteformats: -4122, xlpasteall: -4104, xlpasteformulas: -4123, xlpastevaluesandnumberformats: 12, xlpastecolumnwidths: 8, xlpasteallexceptborders: 7,
  xlpastespecialoperationnone: -4142, xlpastespecialoperationadd: 2, xlpastespecialoperationsubtract: 3, xlpastespecialoperationmultiply: 4, xlpastespecialoperationdivide: 5,
  xlshiftdown: -4121, xlshifttoright: -4161, xlshiftup: -4162, xlshifttoleft: -4159,
  xlcenter: -4108, xlleft: -4131, xlright: -4152, xlgeneral: 1, xljustify: -4130, xltop: -4160, xlbottom: -4107, xlcenteracrossselection: 7, xlfill: 5, xldistributed: -4117,
  xlnone: -4142, xlautomatic: -4105, xlsolid: 1, xlcontinuous: 1, xldash: -4115, xldot: -4118, xldouble: -4119, xllinestylenone: -4142,
  xlthin: 2, xlmedium: -4138, xlthick: 4, xlhairline: 1,
  xledgeleft: 7, xledgetop: 8, xledgebottom: 9, xledgeright: 10, xlinsidevertical: 11, xlinsidehorizontal: 12, xldiagonaldown: 5, xldiagonalup: 6,
  xlcalculationmanual: -4135, xlcalculationautomatic: -4105, xlcalculationsemiautomatic: 2,
  xlportrait: 1, xllandscape: 2, xlpaperletter: 1, xlpapera4: 9, xlpaperlegal: 5, xldownthenover: 1, xloverthendown: 2,
  xlprinterrorsdisplayed: 0, xlprinterrorsblank: 1, xlprinterrorsdash: 2, xlprinterrorsna: 3, xlpagebreakmanual: -4135, xlpagebreakautomatic: -4105, xlpagebreaknone: -4142,
  xlcelltypeblanks: 4, xlcelltypeconstants: 2, xlcelltypeformulas: -4123, xlcelltypelastcell: 11, xlcelltypevisible: 12, xlcelltypecomments: -4144,
  xlworksheet: -4167, xlsheetvisible: -1, xlsheethidden: 0, xlsheetveryhidden: 2,
  xla1: 1, xlr1c1: -4150, xlerrdiv0: 2007, xlerrna: 2042, xlerrname: 2029, xlerrnull: 2000, xlerrnum: 2036, xlerrref: 2023, xlerrvalue: 2015,
  xlfilldefault: 0, xlfillcopy: 1, xlfillseries: 2, xlfillformats: 3, xlfillvalues: 4, xlgrowthtrend: 10, xllineartrend: 9,
  xlwait: 2, xldefault: -4143, xlnorthwestarrow: 1, xlibeam: 3,
  xlunderlinestylesingle: 2, xlunderlinestylenone: -4142, xlunderlinestyledouble: -4119,
  xlthemecoloraccent1: 5, xlthemecolordark1: 1, xlthemecolorlight1: 2,
  xlopenxmlworkbookmacroenabled: 52, xlopenxmlworkbook: 51, xlcsv: 6, xltypepdf: 0,
  xlfiltervalues: 7, xland: 1, xlor: 2, xltop10items: 3, xlfiltercopy: 2, xlfilterinplace: 1,
  xlinsideall: 0, msoTrue: -1, msofalse: 0, msotrue: -1,
  // Formas, controles de formulario y gráficos
  xlon: 1, xloff: -4146, xlmixed: 2,
  xlbuttoncontrol: 0, xlcheckbox: 1, xldropdown: 2, xleditbox: 3, xlgroupbox: 4, xllabel: 5, xllistbox: 6, xloptionbutton: 7, xlscrollbar: 8, xlspinner: 9,
  msoautoshape: 1, msocallout: 2, msochart: 3, msocomment: 4, msofreeform: 5, msogroup: 6, msoembeddedoleobject: 7, msoformcontrol: 8, msoline: 9, msolinkedoleobject: 10,
  msolinkedpicture: 11, msoolecontrolobject: 12, msopicture: 13, msoplaceholder: 14, msotexteffect: 15, msomedia: 16, msotextbox: 17, msosmartart: 24, msoshapetypemixed: -2,
  msoshaperectangle: 1, msoshaperoundedrectangle: 5, msoshapeoval: 9, msoshaperightarrow: 33, msoshapeleftarrow: 34, msoshapeuparrow: 35, msoshapedownarrow: 36, msoshapemixed: -2, msoshapenotprimitive: 138,
  msotextorientationhorizontal: 1, msotextorientationupward: 2, msotextorientationdownward: 3,
  msoalignleft: 1, msoaligncenter: 2, msoalignright: 3, msoanchortop: 1, msoanchormiddle: 3, msoanchorbottom: 4,
  msobringtofront: 0, msosendtoback: 1, msobringforward: 2, msosendbackward: 3,
  msoconnectorstraight: 1, xlmoveandsize: 1, xlmove: 2, xlfreefloating: 3,
  xlcolumnclustered: 51, xlcolumnstacked: 52, xlcolumnstacked100: 53, xl3dcolumnclustered: 54, xlbarclustered: 57, xlbarstacked: 58, xlline: 4, xllinemarkers: 65,
  xlpie: 5, xl3dpie: -4102, xldoughnut: -4120, xlarea: 1, xlareastacked: 76, xlxyscatter: -4169, xlxyscatterlines: 74, xlxyscatterlinesnomarkers: 75, xlradar: -4151, xlbubble: 15,
  xlwaterfall: 119, xlfunnel: 123, xlcolumns: 2, xlrows: 1
};
// ── Format() de VBA (lo más usado) ──
function formatearNumero(n, patron) {
  var secciones = patron.split(';');
  var sec = secciones[0];
  if (n < 0 && secciones[1] !== undefined) { sec = secciones[1]; n = -n; }
  else if (n === 0 && secciones[2] !== undefined) sec = secciones[2];
  var literalAntes = '', literalDespues = '';
  // Texto entre comillas y caracteres escapados
  sec = sec.replace(/"([^"]*)"/g, function (m, t) { return '\u0001' + t + '\u0002'; }).replace(/\\(.)/g, '\u0001$1\u0002');
  var pct = /%/.test(sec.replace(/\u0001[^\u0002]*\u0002/g, ''));
  if (pct) n *= 100;
  var mCient = /[eE][+\-]/.exec(sec);
  var cuerpo = sec.replace(/\u0001[^\u0002]*\u0002/g, '');
  var iNum = cuerpo.search(/[0#?]/), fNum = Math.max(cuerpo.lastIndexOf('0'), cuerpo.lastIndexOf('#'), cuerpo.lastIndexOf('?'));
  var bruto = sec;
  // separa la parte numérica del resto
  var mm = /^(.*?)([#0?,.]*[#0?](?:[#0?,.]*[#0?])?(?:[eE][+\-][0#]+)?|[#0?]?[.,][#0?]+)(.*)$/.exec(bruto);
  if (!mm) return bruto.replace(/[\u0001\u0002]/g, '');
  literalAntes = mm[1]; literalDespues = mm[3];
  var num = mm[2];
  var partes = num.split('.');
  var ent = partes[0], dec = partes[1] || '';
  var conMiles = /,/.test(ent);
  // Comas al final de la parte entera dividen entre 1000
  var escala = /,+$/.exec(ent); if (escala && !/[0#?]/.test(ent.slice(escala.index))) { n /= Math.pow(1000, escala[0].length); ent = ent.slice(0, escala.index); conMiles = /,/.test(ent); }
  var nDec = dec.replace(/[^0#?]/g, '').length, decMin = (dec.match(/0/g) || []).length;
  var txt;
  if (mCient) {
    txt = n.toExponential(nDec);
    var ex = /e([+\-])(\d+)/.exec(txt), mant = txt.split('e')[0];
    var digExp = (num.split(/[eE][+\-]/)[1] || '0').length;
    var expTxt = ex[2]; while (expTxt.length < digExp) expTxt = '0' + expTxt;
    txt = mant.replace('.', CONFIG.decimal) + 'E' + (ex[1] === '-' ? '-' : (/E\+/i.test(num) ? '+' : '')) + expTxt;
  } else {
    var fijo = (Math.round(Math.abs(n) * Math.pow(10, nDec) + 1e-9) / Math.pow(10, nDec)).toFixed(nDec);
    var pe = fijo.split('.'), e = pe[0], d = pe[1] || '';
    while (d.length > decMin && d.charAt(d.length - 1) === '0') d = d.slice(0, -1);
    var minEnt = (ent.match(/0/g) || []).length;
    if (e === '0' && minEnt === 0) e = '';
    while (e.length < minEnt) e = '0' + e;
    if (conMiles) e = e.replace(/\B(?=(\d{3})+(?!\d))/g, CONFIG.miles === '.' ? '.' : ',');
    txt = e + (d.length || /\.$/.test(num) || (dec && decMin) ? CONFIG.decimal + d : (dec.length && d.length ? CONFIG.decimal + d : ''));
    if (n < 0 && secciones.length < 2 && Number(fijo) !== 0) txt = '-' + txt;
  }
  return (literalAntes + txt + literalDespues).replace(/[\u0001\u0002]/g, '');
}
var NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
function formatearFecha(f, patron) {
  var c = componentesDeFecha(f);
  var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
  var out = '', i = 0, p = patron;
  var tieneAmPm = /am\/pm|a\/p/i.test(p);
  while (i < p.length) {
    var resto = p.slice(i), m;
    if ((m = /^"([^"]*)"/.exec(resto))) { out += m[1]; i += m[0].length; continue; }
    if (resto.charAt(0) === '\\') { out += resto.charAt(1); i += 2; continue; }
    if ((m = /^(yyyy|yy|aaaa|aa)/i.exec(resto))) { out += m[1].length === 4 ? c.a : dos(c.a % 100); i += m[0].length; continue; }
    if ((m = /^(dddd|ddd|dd|d)/i.exec(resto))) { var k = m[1].length; out += k === 4 ? cap(NOMBRES_DIA[c.ds]) : k === 3 ? cap(NOMBRES_DIA[c.ds].slice(0, 3)) : k === 2 ? dos(c.d) : c.d; i += k; continue; }
    if ((m = /^(hh|h)/i.exec(resto))) { var hh = tieneAmPm ? ((c.h + 11) % 12) + 1 : c.h; out += m[1].length === 2 ? dos(hh) : hh; i += m[1].length; continue; }
    if ((m = /^(nn|n)/i.exec(resto))) { out += m[1].length === 2 ? dos(c.mi) : c.mi; i += m[1].length; continue; }
    if ((m = /^(ss|s)/i.exec(resto))) { out += m[1].length === 2 ? dos(c.s) : c.s; i += m[1].length; continue; }
    if ((m = /^(mmmm|mmm|mm|m)/i.exec(resto))) {
      var km = m[1].length;
      // "mm" después de horas significa minutos
      var antes = out.replace(/\s+$/, '');
      var esMinuto = km <= 2 && (/[:]$/.test(antes) && /h/i.test(p.slice(0, i))) || (km <= 2 && /^m{1,2}:?s/i.test(resto.replace(/^m+/, function (x) { return x; })) && false);
      if (km <= 2 && /h{1,2}[^dmy]*$/i.test(p.slice(0, i))) esMinuto = true;
      if (esMinuto) out += km === 2 ? dos(c.mi) : c.mi;
      else out += km === 4 ? cap(MESES_ES[c.m - 1]) : km === 3 ? cap(MESES_ES[c.m - 1].slice(0, 3)) : km === 2 ? dos(c.m) : c.m;
      i += km; continue;
    }
    if ((m = /^am\/pm/i.exec(resto))) { out += c.h < 12 ? (m[0] === 'AM/PM' ? 'AM' : 'am') : (m[0] === 'AM/PM' ? 'PM' : 'pm'); i += 5; continue; }
    if ((m = /^a\/p/i.exec(resto))) { out += c.h < 12 ? 'a' : 'p'; i += 3; continue; }
    out += resto.charAt(0); i++;
  }
  return out;
}
function formatVBA(v, patron) {
  v = v_(v);
  if (v === NULO) return NULO;
  if (v === VACIO) return '';
  if (patron === undefined || patron === '') {
    if (typeof v === 'boolean') return v ? 'Verdadero' : 'Falso';
    return aTexto(v);
  }
  var pl = String(patron).toLowerCase();
  var NOMBRADOS = {
    'general number': null, 'currency': '₡#,##0.00;-₡#,##0.00', 'fixed': '0.00', 'standard': '#,##0.00', 'percent': '0.00%', 'scientific': '0.00E+00',
    'yes/no': 'yesno', 'true/false': 'truefalse', 'on/off': 'onoff', 'general date': 'gd', 'long date': 'dddd, d" de "mmmm" de "yyyy', 'medium date': 'dd-mmm-yy',
    'short date': 'dd/mm/yyyy', 'long time': 'hh:nn:ss', 'medium time': 'hh:nn AM/PM', 'short time': 'hh:nn'
  };
  if (pl in NOMBRADOS) {
    var np = NOMBRADOS[pl];
    if (np === null) return aTexto(aNumero(v));
    if (np === 'yesno') return aBooleano(v) ? 'Sí' : 'No';
    if (np === 'truefalse') return aBooleano(v) ? 'Verdadero' : 'Falso';
    if (np === 'onoff') return aBooleano(v) ? 'Activado' : 'Desactivado';
    if (np === 'gd') return textoDeFecha(aFecha(v));
    patron = np;
  }
  var esFecha = /[dyhns]|mmm|^m{1,2}$|[/:]m|m[/:]|aaaa/i.test(String(patron).replace(/"[^"]*"/g, '')) && !/[0#]/.test(String(patron).replace(/"[^"]*"/g, ''));
  if (esFecha) return formatearFecha(aFecha(v), String(patron));
  if (String(patron) === '@' || /^[@&]+$/.test(String(patron))) return aTexto(v);
  if (/^[<>!]$/.test(String(patron))) return String(patron) === '>' ? aTexto(v).toUpperCase() : aTexto(v).toLowerCase();
  var n;
  try { n = aNumero(v); } catch (e) { return aTexto(v); }
  return formatearNumero(n, String(patron));
}
// ── Funciones ──
// Solver: una celda o rango llega como su dirección; lo demás, como valor
function refSolver(v) { if (v === undefined || v === FALTANTE) return ''; if (esObjeto(v) && typeof v.direccion === 'function') return v.direccion(true, true); v = v_(v); return v === NULO ? '' : aTexto(v); }
function valSolver(v) { if (v === undefined || v === FALTANTE) return ''; v = v_(v); return v === NULO ? '' : v; }
function solverHost(ctx, op, a) { var host = ctx && ctx.proy && ctx.proy.host; return host && host.solver ? host.solver(op, a) : 13; }
function fnMsgBox(args, nm) {
  var host = this.proy.host;
  var texto = T(args, nm, 0, 'prompt'), botones = N(args, nm, 1, 'buttons', 0), titulo = T(args, nm, 2, 'title', 'Microsoft Excel');
  var porDefecto = (botones & 7) === 4 || (botones & 7) === 3 ? 6 : 1;
  return new Espera(host.msgbox ? host.msgbox(texto === NULO ? 'Null' : texto, botones, titulo) : Promise.resolve(porDefecto), porDefecto);
}
function fnInputBox(args, nm) {
  var host = this.proy.host;
  var texto = T(args, nm, 0, 'prompt'), titulo = T(args, nm, 1, 'title', 'Microsoft Excel'), def = T(args, nm, 2, 'default', '');
  return new Espera(Promise.resolve(host.inputbox ? host.inputbox(texto, titulo, def) : def).then(function (r) { return r === null || r === false ? '' : String(r); }), def);
}
function dimension(args, nm) { var a = argReq(args, nm, 0, 'arrayname'); var d = N(args, nm, 1, 'dimension', 1); if (!(a instanceof ArregloVBA)) throw err(13); if (!a.lim.length || d < 1 || d > a.lim.length) throw err(9); return a.lim[d - 1]; }
function intervaloFecha(i) {
  i = String(i).toLowerCase();
  if (['yyyy', 'q', 'm', 'y', 'd', 'w', 'ww', 'h', 'n', 's'].indexOf(i) === -1) throw err(5, 'Intervalo no válido: ' + i);
  return i;
}
function sumarFecha(intervalo, n, f) {
  var c = componentesDeFecha(f), frac = f.s - Math.floor(f.s);
  n = Math.trunc(n);
  switch (intervalo) {
    case 'yyyy': case 'q': case 'm': {
      var meses = intervalo === 'yyyy' ? n * 12 : intervalo === 'q' ? n * 3 : n;
      var total = c.a * 12 + (c.m - 1) + meses, a = Math.floor(total / 12), m = total % 12 + 1;
      var ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
      return fechaDeComponentes(a, m, Math.min(c.d, ultimo), c.h, c.mi, c.s);
    }
    case 'y': case 'd': case 'w': return new Fecha(f.s + n);
    case 'ww': return new Fecha(f.s + 7 * n);
    case 'h': return new Fecha(f.s + n / 24);
    case 'n': return new Fecha(f.s + n / 1440);
    case 's': return new Fecha(f.s + n / 86400);
  }
  return f;
}
function difFecha(intervalo, f1, f2, primerDia) {
  var c1 = componentesDeFecha(f1), c2 = componentesDeFecha(f2);
  switch (intervalo) {
    case 'yyyy': return c2.a - c1.a;
    case 'q': return (c2.a * 4 + Math.floor((c2.m - 1) / 3)) - (c1.a * 4 + Math.floor((c1.m - 1) / 3));
    case 'm': return (c2.a * 12 + c2.m) - (c1.a * 12 + c1.m);
    case 'y': case 'd': return Math.floor(f2.s) - Math.floor(f1.s);
    case 'w': return Math.trunc((Math.floor(f2.s) - Math.floor(f1.s)) / 7);
    case 'ww': {
      var pd = (primerDia || 1) - 1;
      var inicioSemana = function (s) { var ds = componentesDeFecha(new Fecha(s)).ds; return Math.floor(s) - ((ds - pd + 7) % 7); };
      return Math.round((inicioSemana(f2.s) - inicioSemana(f1.s)) / 7);
    }
    case 'h': return Math.floor(Math.round(f2.s * 24 * 3600) / 3600) - Math.floor(Math.round(f1.s * 24 * 3600) / 3600);
    case 'n': return Math.floor(Math.round(f2.s * 86400) / 60) - Math.floor(Math.round(f1.s * 86400) / 60);
    case 's': return Math.round(f2.s * 86400) - Math.round(f1.s * 86400);
  }
}
function diaSemana(f, primer) {
  var ds = componentesDeFecha(f).ds; // 0 = domingo
  primer = primer || 1;
  return ((ds - (primer - 1) + 7) % 7) + 1;
}
var aleatorioSemilla = null;
function aleatorio() { return Math.random(); }
var BIBLIOTECA = {
  msgbox: fnMsgBox, inputbox: fnInputBox,
  // Complemento Solver (Solver.xlam): SolverOk, SolverAdd, SolverSolve…
  solverreset: function () { return solverHost(this, 'reset', []); },
  solverok: function (a, n) { return solverHost(this, 'ok', [refSolver(arg(a, n, 0, 'setcell')), valSolver(arg(a, n, 1, 'maxminval')), valSolver(arg(a, n, 2, 'valueof')), refSolver(arg(a, n, 3, 'bychange')), valSolver(arg(a, n, 4, 'engine'))]); },
  solveradd: function (a, n) { return solverHost(this, 'add', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation')), refSolver(arg(a, n, 2, 'formulatext'))]); },
  solverchange: function (a, n) { solverHost(this, 'borrar', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation'))]); return solverHost(this, 'add', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation')), refSolver(arg(a, n, 2, 'formulatext'))]); },
  solverdelete: function (a, n) { return solverHost(this, 'borrar', [refSolver(arg(a, n, 0, 'cellref')), valSolver(arg(a, n, 1, 'relation'))]); },
  solveroptions: function (a, n) { return solverHost(this, 'opciones', [valSolver(arg(a, n, 8, 'assumenonneg'))]); },
  solversolve: function () { return solverHost(this, 'resolver', []); },
  solverfinish: function () { return 0; },
  solverfinishdialog: function () { return 0; },
  // Texto
  len: function (a, n) { var v = v_(argReq(a, n, 0, 'string')); if (v === NULO) return NULO; return aTexto(v).length; },
  left: function (a, n) { var t = T(a, n, 0, 'string'); if (t === NULO) return NULO; return t.slice(0, Math.max(0, N(a, n, 1, 'length'))); },
  right: function (a, n) { var t = T(a, n, 0, 'string'); if (t === NULO) return NULO; var k = N(a, n, 1, 'length'); return k <= 0 ? '' : t.slice(-k); },
  mid: function (a, n) { var t = T(a, n, 0, 'string'); if (t === NULO) return NULO; var i = N(a, n, 1, 'start'); if (i < 1) throw err(5); var l = arg(a, n, 2, 'length'); return l === undefined ? t.slice(i - 1) : t.substr(i - 1, Math.max(0, aNumero(v_(l)))); },
  ucase: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.toUpperCase(); },
  lcase: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.toLowerCase(); },
  trim: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.replace(/^ +| +$/g, ''); },
  ltrim: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.replace(/^ +/, ''); },
  rtrim: function (a, n) { var t = T(a, n, 0, 'string'); return t === NULO ? NULO : t.replace(/ +$/, ''); },
  space: function (a, n) { return new Array(Math.max(0, N(a, n, 0, 'number')) + 1).join(' '); },
  string: function (a, n) { var k = N(a, n, 0, 'number'), c = v_(argReq(a, n, 1, 'character')); var ch = typeof c === 'number' ? String.fromCharCode(c) : aTexto(c).charAt(0); return new Array(Math.max(0, k) + 1).join(ch); },
  instr: function (a, n) {
    var inicio = 1, i = 0;
    if (a.length >= 3 && typeof v_(a[0]) === 'number') { inicio = aNumero(v_(a[0])); i = 1; }
    var t = T(a, n, i, 'string1'), b = T(a, n, i + 1, 'string2'), modo = arg(a, n, i + 2, 'compare', 0);
    if (t === NULO || b === NULO) return NULO;
    if (aNumero(v_(modo)) === 1) { t = t.toLowerCase(); b = b.toLowerCase(); }
    if (inicio < 1) throw err(5);
    if (b === '') return inicio > t.length + 1 ? 0 : inicio;
    return t.indexOf(b, inicio - 1) + 1;
  },
  instrrev: function (a, n) {
    var t = T(a, n, 0, 'stringcheck'), b = T(a, n, 1, 'stringmatch'), inicio = N(a, n, 2, 'start', -1), modo = N(a, n, 3, 'compare', 0);
    if (modo === 1) { t = t.toLowerCase(); b = b.toLowerCase(); }
    if (inicio === -1) inicio = t.length;
    if (b === '') return inicio;
    return t.lastIndexOf(b, inicio - b.length) + 1;
  },
  replace: function (a, n) {
    var t = T(a, n, 0, 'expression'), b = T(a, n, 1, 'find'), r = T(a, n, 2, 'replace'), inicio = N(a, n, 3, 'start', 1), cuenta = N(a, n, 4, 'count', -1), modo = N(a, n, 5, 'compare', 0);
    if (b === '') return t.slice(inicio - 1);
    var s = t.slice(inicio - 1), out = '', hechos = 0, pos = 0;
    var buscar = modo === 1 ? s.toLowerCase() : s, bb = modo === 1 ? b.toLowerCase() : b;
    while (cuenta === -1 || hechos < cuenta) {
      var k = buscar.indexOf(bb, pos);
      if (k === -1) break;
      out += s.slice(pos, k) + r; pos = k + b.length; hechos++;
    }
    return out + s.slice(pos);
  },
  strreverse: function (a, n) { return T(a, n, 0, 'expression').split('').reverse().join(''); },
  strcomp: function (a, n) { var x = T(a, n, 0, 'string1'), y = T(a, n, 1, 'string2'), m = N(a, n, 2, 'compare', 0); if (m === 1) { x = x.toLowerCase(); y = y.toLowerCase(); } return x < y ? -1 : x > y ? 1 : 0; },
  strconv: function (a, n) {
    var t = T(a, n, 0, 'string'), c = N(a, n, 1, 'conversion');
    if ((c & 3) === 1) return t.toUpperCase();
    if ((c & 3) === 2) return t.toLowerCase();
    if ((c & 3) === 3) return t.toLowerCase().replace(/(^|[\s\-.,;:!?¿¡(])(\S)/g, function (m, p, l) { return p + l.toUpperCase(); });
    return t;
  },
  asc: function (a, n) { var t = T(a, n, 0, 'string'); if (!t.length) throw err(5); var c = t.charCodeAt(0); return c; },
  ascw: function (a, n) { var t = T(a, n, 0, 'string'); if (!t.length) throw err(5); return t.charCodeAt(0); },
  chr: function (a, n) { return String.fromCharCode(N(a, n, 0, 'charcode')); },
  chrw: function (a, n) { return String.fromCharCode(N(a, n, 0, 'charcode')); },
  split: function (a, n) {
    var t = T(a, n, 0, 'expression'), sep = T(a, n, 1, 'delimiter', ' '), lim = N(a, n, 2, 'limit', -1), modo = N(a, n, 3, 'compare', 0);
    if (t === '') return new ArregloVBA([[0, -1]]);
    var partes;
    if (sep === '') partes = [t];
    else if (modo === 1) partes = t.split(new RegExp(sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
    else partes = t.split(sep);
    if (lim > 0 && partes.length > lim) partes = partes.slice(0, lim - 1).concat([partes.slice(lim - 1).join(sep)]);
    return arregloDeLista(partes, 0);
  },
  join: function (a, n) {
    var arr = argReq(a, n, 0, 'sourcearray'), sep = T(a, n, 1, 'delimiter', ' ');
    if (!(arr instanceof ArregloVBA)) throw err(13);
    return arr.datos.map(function (x) { return aTexto(v_(x)); }).join(sep);
  },
  filter: function (a, n) {
    var arr = argReq(a, n, 0, 'sourcearray'), b = T(a, n, 1, 'match'), incluir = aBooleano(v_(arg(a, n, 2, 'include', true))), modo = N(a, n, 3, 'compare', 0);
    if (!(arr instanceof ArregloVBA)) throw err(13);
    var res = arr.datos.map(function (x) { return aTexto(v_(x)); }).filter(function (s) { var hay = modo === 1 ? s.toLowerCase().indexOf(b.toLowerCase()) !== -1 : s.indexOf(b) !== -1; return hay === incluir; });
    return res.length ? arregloDeLista(res, 0) : new ArregloVBA([[0, -1]]);
  },
  format: function (a, n) { return formatVBA(argReq(a, n, 0, 'expression'), arg(a, n, 1, 'format') !== undefined ? aTexto(v_(arg(a, n, 1, 'format'))) : undefined); },
  formatnumber: function (a, n) { var d = N(a, n, 1, 'numdigitsafterdecimal', 2); return formatearNumero(N(a, n, 0, 'expression'), '#,##0' + (d > 0 ? '.' + new Array(d + 1).join('0') : '')); },
  formatcurrency: function (a, n) { var d = N(a, n, 1, 'numdigitsafterdecimal', 2); var x = N(a, n, 0, 'expression'); return (x < 0 ? '-' : '') + '₡' + formatearNumero(Math.abs(x), '#,##0' + (d > 0 ? '.' + new Array(d + 1).join('0') : '')); },
  formatpercent: function (a, n) { var d = N(a, n, 1, 'numdigitsafterdecimal', 2); return formatearNumero(N(a, n, 0, 'expression'), '0' + (d > 0 ? '.' + new Array(d + 1).join('0') : '') + '%'); },
  formatdatetime: function (a, n) { var f = aFecha(v_(argReq(a, n, 0, 'date'))), m = N(a, n, 1, 'namedformat', 0); return [textoDeFecha(f), formatearFecha(f, 'dddd, d" de "mmmm" de "yyyy'), formatearFecha(f, 'dd/mm/yyyy'), formatearFecha(f, 'hh:nn:ss'), formatearFecha(f, 'hh:nn')][m] || textoDeFecha(f); },
  hex: function (a, n) { var x = Math.round(N(a, n, 0, 'number')); if (x < 0) x = x >>> 0; return x.toString(16).toUpperCase(); },
  oct: function (a, n) { var x = Math.round(N(a, n, 0, 'number')); if (x < 0) x = x >>> 0; return x.toString(8); },
  val: function (a, n) {
    var t = T(a, n, 0, 'string').replace(/[\s\t\n]/g, '');
    if (/^&H/i.test(t)) return parseInt(t.slice(2), 16) || 0;
    var m = /^[+\-]?(\d+\.?\d*|\.\d+)([eEdD][+\-]?\d+)?/.exec(t);
    return m ? parseFloat(m[0].replace(/[dD]/, 'e')) : 0;
  },
  str: function (a, n) { var x = N(a, n, 0, 'number'); var t = String(Number(x.toPrecision(15))); return x >= 0 ? ' ' + t : t; },
  // Conversión
  cstr: function (a, n) { return aTexto(v_(argReq(a, n, 0, 'expression'))); },
  cdbl: function (a, n) { return aNumero(v_(argReq(a, n, 0, 'expression'))); },
  csng: function (a, n) { return aNumero(v_(argReq(a, n, 0, 'expression'))); },
  cdec: function (a, n) { return aNumero(v_(argReq(a, n, 0, 'expression'))); },
  ccur: function (a, n) { return Math.round(aNumero(v_(argReq(a, n, 0, 'expression'))) * 10000) / 10000; },
  cint: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression')), -32768, 32767); },
  clng: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression')), -2147483648, 2147483647); },
  clnglng: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression'))); },
  cbyte: function (a, n) { return aEntero(v_(argReq(a, n, 0, 'expression')), 0, 255); },
  cbool: function (a, n) { return aBooleano(v_(argReq(a, n, 0, 'expression'))); },
  cdate: function (a, n) { return aFecha(v_(argReq(a, n, 0, 'expression'))); },
  cvdate: function (a, n) { return aFecha(v_(argReq(a, n, 0, 'expression'))); },
  cvar: function (a, n) { return v_(argReq(a, n, 0, 'expression')); },
  cverr: function (a, n) { return new ErrorCelda(N(a, n, 0, 'expression')); },
  // Comprobaciones
  isnumeric: function (a, n) {
    var v = v_(argReq(a, n, 0, 'expression'));
    if (typeof v === 'number' || typeof v === 'boolean' || v === VACIO) return true;
    if (typeof v === 'string') return !isNaN(numeroDeTexto(v, true));
    if (v instanceof Fecha) return false;
    return false;
  },
  isdate: function (a, n) { var v = v_(argReq(a, n, 0, 'expression')); if (v instanceof Fecha) return true; if (typeof v === 'string') return !!fechaDeTexto(v); return false; },
  isempty: function (a, n) { var v = v_(argReq(a, n, 0, 'expression')); return v === VACIO; },
  isnull: function (a, n) { return v_(argReq(a, n, 0, 'expression')) === NULO; },
  isobject: function (a, n) { var v = argReq(a, n, 0, 'expression'); return v === null || esObjeto(v); },
  isarray: function (a, n) { return argReq(a, n, 0, 'varname') instanceof ArregloVBA; },
  iserror: function (a, n) { return v_(argReq(a, n, 0, 'expression')) instanceof ErrorCelda; },
  ismissing: function (a, n) { return a[0] === FALTANTE; },
  typename: function (a, n) { return nombreTipo(argReq(a, n, 0, 'varname')); },
  vartype: function (a, n) { return codigoVarType(argReq(a, n, 0, 'varname')); },
  // Arreglos
  array: function (a, n, f) { var base = f && f.inst && f.inst.info.ast ? f.inst.info.ast.base : 0; return arregloDeLista(a.map(function (x) { return x === FALTANTE ? VACIO : x; }), base); },
  lbound: function (a, n) { return dimension(a, n)[0]; },
  ubound: function (a, n) { return dimension(a, n)[1]; },
  // Matemáticas
  abs: function (a, n) { return Math.abs(N(a, n, 0, 'number')); },
  sgn: function (a, n) { var x = N(a, n, 0, 'number'); return x > 0 ? 1 : x < 0 ? -1 : 0; },
  int: function (a, n) { return Math.floor(N(a, n, 0, 'number')); },
  fix: function (a, n) { return Math.trunc(N(a, n, 0, 'number')); },
  round: function (a, n) { return redondeoBanquero(N(a, n, 0, 'expression'), N(a, n, 1, 'numdecimalplaces', 0)); },
  sqr: function (a, n) { var x = N(a, n, 0, 'number'); if (x < 0) throw err(5); return Math.sqrt(x); },
  exp: function (a, n) { return Math.exp(N(a, n, 0, 'number')); },
  log: function (a, n) { var x = N(a, n, 0, 'number'); if (x <= 0) throw err(5); return Math.log(x); },
  sin: function (a, n) { return Math.sin(N(a, n, 0, 'number')); },
  cos: function (a, n) { return Math.cos(N(a, n, 0, 'number')); },
  tan: function (a, n) { return Math.tan(N(a, n, 0, 'number')); },
  atn: function (a, n) { return Math.atan(N(a, n, 0, 'number')); },
  rnd: function (a, n) { return aleatorio(); },
  randomize: function () { return VACIO; },
  rgb: function (a, n) { var c = function (x) { return Math.max(0, Math.min(255, Math.round(x))); }; return c(N(a, n, 0, 'red')) + c(N(a, n, 1, 'green')) * 256 + c(N(a, n, 2, 'blue')) * 65536; },
  qbcolor: function (a, n) { var p = [0, 8388608, 32768, 8421376, 128, 8388736, 32896, 12632256, 8421504, 16711680, 65280, 16776960, 255, 16711935, 65535, 16777215]; return p[N(a, n, 0, 'color') & 15]; },
  // Lógica
  iif: function (a, n) { return aBooleano(v_(argReq(a, n, 0, 'expression'))) ? arg(a, n, 1, 'truepart', VACIO) : arg(a, n, 2, 'falsepart', VACIO); },
  choose: function (a, n) { var i = Math.floor(N(a, n, 0, 'index')); return i >= 1 && i < a.length ? a[i] : NULO; },
  switch: function (a) { for (var i = 0; i + 1 < a.length; i += 2) if (aBooleano(v_(a[i]))) return a[i + 1]; return NULO; },
  nz: function (a, n) { var v = v_(a[0]); return v === NULO ? arg(a, n, 1, 'valueifnull', '') : v; },
  // Fechas
  now: function () { return ahoraFecha(); },
  date: function () { return new Fecha(Math.floor(ahoraFecha().s)); },
  time: function () { var s = ahoraFecha().s; return new Fecha(s - Math.floor(s)); },
  timer: function () { var d = new Date(); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; },
  year: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'date')))).a; },
  month: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'date')))).m; },
  day: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'date')))).d; },
  hour: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'time')))).h; },
  minute: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'time')))).mi; },
  second: function (a, n) { return componentesDeFecha(aFecha(v_(argReq(a, n, 0, 'time')))).s; },
  weekday: function (a, n) { return diaSemana(aFecha(v_(argReq(a, n, 0, 'date'))), N(a, n, 1, 'firstdayofweek', 1)); },
  weekdayname: function (a, n) { var d = N(a, n, 0, 'weekday'), abrev = aBooleano(v_(arg(a, n, 1, 'abbreviate', false))), p = N(a, n, 2, 'firstdayofweek', 1); var t = NOMBRES_DIA[(d - 1 + p - 1) % 7]; return abrev ? t.slice(0, 3) : t; },
  monthname: function (a, n) { var m = N(a, n, 0, 'month'), abrev = aBooleano(v_(arg(a, n, 1, 'abbreviate', false))); if (m < 1 || m > 12) throw err(5); var t = MESES_ES[m - 1]; return abrev ? t.slice(0, 3) : t; },
  dateserial: function (a, n) {
    var y = N(a, n, 0, 'year'), m = N(a, n, 1, 'month'), d = N(a, n, 2, 'day');
    if (y < 100) y += y < 30 ? 2000 : 1900;
    var t = Date.UTC(y, m - 1, d);
    return new Fecha(Math.round((t - EPOCA_OLE) / MS_DIA));
  },
  timeserial: function (a, n) { return new Fecha((N(a, n, 0, 'hour') * 3600 + N(a, n, 1, 'minute') * 60 + N(a, n, 2, 'second')) / 86400); },
  datevalue: function (a, n) { var f = aFecha(v_(argReq(a, n, 0, 'date'))); return new Fecha(Math.floor(f.s)); },
  timevalue: function (a, n) { var f = aFecha(v_(argReq(a, n, 0, 'time'))); return new Fecha(f.s - Math.floor(f.s)); },
  dateadd: function (a, n) { return sumarFecha(intervaloFecha(T(a, n, 0, 'interval')), N(a, n, 1, 'number'), aFecha(v_(argReq(a, n, 2, 'date')))); },
  datediff: function (a, n) { return difFecha(intervaloFecha(T(a, n, 0, 'interval')), aFecha(v_(argReq(a, n, 1, 'date1'))), aFecha(v_(argReq(a, n, 2, 'date2'))), N(a, n, 3, 'firstdayofweek', 1)); },
  datepart: function (a, n) {
    var i = intervaloFecha(T(a, n, 0, 'interval')), f = aFecha(v_(argReq(a, n, 1, 'date'))), c = componentesDeFecha(f);
    switch (i) {
      case 'yyyy': return c.a; case 'q': return Math.floor((c.m - 1) / 3) + 1; case 'm': return c.m; case 'y': return Math.floor(f.s) - Math.floor(fechaDeComponentes(c.a, 1, 1).s) + 1;
      case 'd': return c.d; case 'w': return diaSemana(f, N(a, n, 2, 'firstdayofweek', 1)); case 'ww': return difFecha('ww', fechaDeComponentes(c.a, 1, 1), f, N(a, n, 2, 'firstdayofweek', 1)) + 1;
      case 'h': return c.h; case 'n': return c.mi; case 's': return c.s;
    }
  },
  // Entorno
  environ: function (a, n) { var k = T(a, n, 0, 'expression').toLowerCase(); return { username: (this.proy.host.usuario && this.proy.host.usuario()) || 'usuario', computername: 'MatrizContable', os: 'MatrizContable' }[k] || ''; },
  unload: function (args) {
    var o = args[0];
    if (o && o.esFormulario) return new Diferido((function* () { yield* o.descargar(1); return VACIO; })());
    throw err(361, 'No se puede cargar o descargar este objeto');
  },
  load: function (args) {
    var o = args[0];
    if (o && o.esFormulario) return new Diferido((function* () { if (!o.cargado) { o.proy.iniciarVariablesModulo(o.inst, false); o.inicializado = false; } yield* o.cargar(); return VACIO; })());
    throw err(361, 'No se puede cargar o descargar este objeto');
  },
  doevents: function () { return new Espera(new Promise(function (r) { setTimeout(function () { r(0); }, 0); }), 0); },
  beep: function () { return VACIO; },
  shell: function () { throw err(32809, 'Shell (abrir programas de Windows) no está disponible.'); },
  sendkeys: function () { throw err(32809, 'SendKeys no está disponible.'); },
  dir: function () { throw err(32809, 'Dir (buscar archivos en el disco) no está disponible: la matriz no tiene acceso a las carpetas de tu equipo.'); },
  curdir: function () { return ''; },
  freefile: function () { return 1; },
  error: function (a, n) { var k = N(a, n, 0, 'errornumber', this.err.numero); return DESCRIPCIONES_ERROR[k] || (k ? 'Error definido por la aplicación o el objeto' : ''); },
  createobject: function (a, n) {
    var clase = T(a, n, 0, 'class').toLowerCase();
    var o = crearObjetoIncorporado(clase, this);
    if (o) return o;
    throw err(429, 'No se puede crear el objeto "' + clase + '"' + (/excel\.application|word|outlook|access/.test(clase) ? ': la matriz no puede abrir otros programas de Office.' : /filesystemobject|wscript|shell/.test(clase) ? ': no hay acceso a los archivos de tu equipo.' : '.'));
  },
  getobject: function () { throw err(429, 'GetObject no está disponible.'); },
  callbyname: function (a, n, f) {
    var obj = argReq(a, n, 0, 'object'), nombre = T(a, n, 1, 'procname'), tipo = N(a, n, 2, 'calltype', 1), resto = a.slice(3);
    var self = this;
    return new Espera(correrAsincrono((function* () {
      if (tipo === 4) { yield* self.asignarMiembro(obj, nombre, resto.slice(0, -1), resto[resto.length - 1], false, f); return VACIO; }
      return yield* self.obtenerMiembro(obj, nombre, resto, {}, f);
    })()), undefined);
  }
};
// ── Collection (1 a N, con claves opcionales) ──
function Coleccion() { this.items = []; this.claves = []; this.tipoNombre = 'Collection'; }
Coleccion.prototype = {
  posDe: function (i) {
    i = v_(i);
    if (typeof i === 'string') {
      var k = i.toLowerCase();
      for (var j = 0; j < this.claves.length; j++) if (this.claves[j] === k) return j;
      throw err(5, 'No hay ningún elemento con la clave "' + i + '"');
    }
    var n = Math.round(aNumero(i));
    if (n < 1 || n > this.items.length) throw err(9);
    return n - 1;
  },
  obtener: function (n, a, nm) {
    switch (n) {
      case 'count': return this.items.length;
      case '': case 'item': return this.items[this.posDe(argReq(a, nm, 0, 'index'))];
      case 'add': {
        var item = argReq(a, nm, 0, 'item'), clave = arg(a, nm, 1, 'key'), antes = arg(a, nm, 2, 'before'), despues = arg(a, nm, 3, 'after');
        var k = clave === undefined ? null : aTexto(v_(clave)).toLowerCase();
        if (k !== null && this.claves.indexOf(k) !== -1) throw err(457);
        var pos = this.items.length;
        if (antes !== undefined) pos = this.posDe(antes);
        else if (despues !== undefined) pos = this.posDe(despues) + 1;
        this.items.splice(pos, 0, item); this.claves.splice(pos, 0, k);
        return VACIO;
      }
      case 'remove': { var p = this.posDe(argReq(a, nm, 0, 'index')); this.items.splice(p, 1); this.claves.splice(p, 1); return VACIO; }
    }
    return NO_ENCONTRADO;
  },
  asignar: function () { return NO_ENCONTRADO; },
  elementos: function () { return this.items.slice(); }
};
// ── Scripting.Dictionary ──
function Diccionario() { this.mapa = new Map(); this.modo = 0; this.tipoNombre = 'Dictionary'; }
Diccionario.prototype = {
  clave: null,
  norm: function (k) {
    k = v_(k);
    if (typeof k === 'string') return 's:' + (this.modo === 1 ? k.toLowerCase() : k);
    if (typeof k === 'number') return 'n:' + k;
    if (typeof k === 'boolean') return 'b:' + k;
    if (k instanceof Fecha) return 'n:' + k.s;
    if (k === VACIO) return 'e:';
    if (esObjeto(k)) { if (!k.__idDic) k.__idDic = Math.random().toString(36).slice(2); return 'o:' + k.__idDic; }
    return 'x:' + String(k);
  },
  obtener: function (n, a, nm) {
    switch (n) {
      case 'count': return this.mapa.size;
      case 'comparemode': return this.modo;
      case 'add': {
        var k = argReq(a, nm, 0, 'key'), nk = this.norm(k);
        if (this.mapa.has(nk)) throw err(457, 'Esta clave ya existe en el Dictionary: ' + aTexto(v_(k)));
        this.mapa.set(nk, { k: v_(k), v: argReq(a, nm, 1, 'item') }); return VACIO;
      }
      case 'exists': return this.mapa.has(this.norm(argReq(a, nm, 0, 'key')));
      case '': case 'item': {
        var k2 = argReq(a, nm, 0, 'key'), nk2 = this.norm(k2);
        // Como en VBA: leer una clave que no existe la crea vacía
        if (!this.mapa.has(nk2)) this.mapa.set(nk2, { k: v_(k2), v: VACIO });
        return this.mapa.get(nk2).v;
      }
      case 'keys': { var ks = []; this.mapa.forEach(function (e) { ks.push(e.k); }); return arregloDeLista(ks, 0); }
      case 'items': { var vs = []; this.mapa.forEach(function (e) { vs.push(e.v); }); return arregloDeLista(vs, 0); }
      case 'remove': { var nk3 = this.norm(argReq(a, nm, 0, 'key')); if (!this.mapa.has(nk3)) throw err(32811, 'La clave no existe'); this.mapa.delete(nk3); return VACIO; }
      case 'removeall': this.mapa.clear(); return VACIO;
    }
    return NO_ENCONTRADO;
  },
  asignaConArgs: function (n) { return n === 'item' || n === 'key'; },
  asignar: function (n, a, valor) {
    if (n === '' || n === 'item') { var k = argReq(a, {}, 0, 'key'), nk = this.norm(k); var e = this.mapa.get(nk); if (e) e.v = valor; else this.mapa.set(nk, { k: v_(k), v: valor }); return; }
    if (n === 'comparemode') { this.modo = aNumero(valor); return; }
    if (n === 'key') {
      var vieja = this.norm(argReq(a, {}, 0, 'key'));
      var ent = this.mapa.get(vieja); if (!ent) throw err(32811);
      this.mapa.delete(vieja); this.mapa.set(this.norm(valor), { k: v_(valor), v: ent.v }); return;
    }
    return NO_ENCONTRADO;
  },
  elementos: function () { var ks = []; this.mapa.forEach(function (e) { ks.push(e.k); }); return ks; }
};
// ── VBScript.RegExp (muy usado para validar textos) ──
function ExpresionRegular() { this.patron = ''; this.global = false; this.ignorar = false; this.multilinea = false; this.tipoNombre = 'IRegExp2'; }
ExpresionRegular.prototype = {
  re: function () { return new RegExp(this.patron, (this.global ? 'g' : '') + (this.ignorar ? 'i' : '') + (this.multilinea ? 'm' : '')); },
  obtener: function (n, a, nm) {
    switch (n) {
      case 'pattern': return this.patron; case 'global': return this.global; case 'ignorecase': return this.ignorar; case 'multiline': return this.multilinea;
      case 'test': return this.re().test(T(a, nm, 0, 'sourcestring'));
      case 'replace': return T(a, nm, 0, 'sourcestring').replace(this.re(), T(a, nm, 1, 'replacestring'));
      case 'execute': {
        var t = T(a, nm, 0, 'sourcestring'), re = this.re(), lista = [], m;
        if (this.global) { while ((m = re.exec(t)) !== null) { lista.push(coincidencia(m)); if (m[0] === '') re.lastIndex++; } }
        else if ((m = re.exec(t))) lista.push(coincidencia(m));
        return new ListaSoloLectura(lista, 'MatchCollection');
      }
    }
    return NO_ENCONTRADO;
  },
  asignar: function (n, a, v) {
    if (n === 'pattern') this.patron = aTexto(v); else if (n === 'global') this.global = aBooleano(v);
    else if (n === 'ignorecase') this.ignorar = aBooleano(v); else if (n === 'multiline') this.multilinea = aBooleano(v);
    else return NO_ENCONTRADO;
  }
};
function coincidencia(m) {
  return {
    tipoNombre: 'Match',
    porDefecto: function () { return m[0]; },
    obtener: function (n, a) {
      if (n === 'value' || n === '') return m[0];
      if (n === 'firstindex') return m.index;
      if (n === 'length') return m[0].length;
      if (n === 'submatches') return new ListaSoloLectura(m.slice(1).map(function (x) { return x === undefined ? VACIO : x; }), 'SubMatches', 0);
      return NO_ENCONTRADO;
    },
    asignar: function () { return NO_ENCONTRADO; }
  };
}
function ListaSoloLectura(items, tipo, base) { this.items = items; this.tipoNombre = tipo; this.base = base === undefined ? 0 : base; }
ListaSoloLectura.prototype = {
  obtener: function (n, a) {
    if (n === 'count') return this.items.length;
    if (n === '' || n === 'item') { var i = aNumero(v_(a[0])) - this.base; if (i < 0 || i >= this.items.length) throw err(9); return this.items[i]; }
    return NO_ENCONTRADO;
  },
  asignar: function () { return NO_ENCONTRADO; },
  elementos: function () { return this.items.slice(); }
};
function crearObjetoIncorporado(clase, interprete) {
  clase = String(clase).toLowerCase();
  if (clase === 'collection' || clase === 'vba.collection') return new Coleccion();
  if (clase === 'scripting.dictionary' || clase === 'dictionary') return new Diccionario();
  if (clase === 'vbscript.regexp' || clase === 'regexp') return new ExpresionRegular();
  return null;
}
