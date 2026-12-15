// Firebase "compat" simulado para pruebas: la página guarda una copia del servidor más sus
// escrituras pendientes (como Firestore), y el servidor vive en Node (colab/servidor.js).
(function () {
  var U = window.__fbUsuario || { uid: 'u1', email: 'a@prueba.cr', displayName: 'Ana' };
  var server = {};          // path -> datos (lo último que dijo el servidor)
  var pend = {};            // path -> [{id, op}]
  var listeners = [];       // {tipo:'doc'|'col', path, filtros, cb, err, visto:{path:json}, ultimo}
  var opSeq = 0, colaOffline = [];
  function clon(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function genId() { var s = '', a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; for (var i = 0; i < 20; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
  // ── valores especiales ──
  function FV(t, v) { this.__fv = t; this.v = v; }
  // Ruta de campo con nombres que pueden tener puntos (como la de Firestore)
  function FieldPath() { this.s = Array.prototype.slice.call(arguments); }
  var FieldValue = {
    delete: function () { return new FV('delete'); },
    serverTimestamp: function () { return new FV('ts'); },
    arrayUnion: function () { return new FV('union', Array.prototype.slice.call(arguments)); },
    arrayRemove: function () { return new FV('remove', Array.prototype.slice.call(arguments)); },
    increment: function (n) { return new FV('inc', n); }
  };
  function aPlano(v) { // los FV pasan a objetos simples para viajar
    if (v instanceof FV) return { __fv: v.__fv, v: v.v };
    if (Array.isArray(v)) return v.map(aPlano);
    if (v && typeof v === 'object') { var o = {}; for (var k in v) o[k] = aPlano(v[k]); return o; }
    return v;
  }
  // ── aplicar operaciones (igual que el servidor) ──
  window.__fbAplicar = function aplicar(base, op) {
    function resolver(v, viejo) {
      if (v && typeof v === 'object' && v.__fv) {
        if (v.__fv === 'ts') return Date.now();
        if (v.__fv === 'union') { var a = Array.isArray(viejo) ? viejo.slice() : []; v.v.forEach(function (x) { if (!a.some(function (y) { return JSON.stringify(y) === JSON.stringify(x); })) a.push(x); }); return a; }
        if (v.__fv === 'remove') { return (Array.isArray(viejo) ? viejo : []).filter(function (y) { return !v.v.some(function (x) { return JSON.stringify(y) === JSON.stringify(x); }); }); }
        if (v.__fv === 'inc') return (typeof viejo === 'number' ? viejo : 0) + v.v;
      }
      if (Array.isArray(v)) return v.map(function (x) { return resolver(x); });
      if (v && typeof v === 'object') { var o = {}; for (var k in v) { if (v[k] && v[k].__fv === 'delete') continue; o[k] = resolver(v[k], viejo && viejo[k]); } return o; }
      return v;
    }
    function ponerRuta(obj, partes, v) {
      var o = obj;
      for (var i = 0; i < partes.length - 1; i++) { if (!o[partes[i]] || typeof o[partes[i]] !== 'object') o[partes[i]] = {}; o = o[partes[i]]; }
      var ult = partes[partes.length - 1];
      if (v && v.__fv === 'delete') delete o[ult]; else o[ult] = resolver(v, o[ult]);
    }
    function mezclar(dest, src) {
      for (var k in src) {
        var v = src[k];
        if (v && v.__fv === 'delete') { delete dest[k]; continue; }
        if (v && typeof v === 'object' && !Array.isArray(v) && !v.__fv) { if (!dest[k] || typeof dest[k] !== 'object' || Array.isArray(dest[k])) dest[k] = {}; mezclar(dest[k], v); }
        else dest[k] = resolver(v, dest[k]);
      }
    }
    if (op.t === 'delete') return { ok: true, val: undefined };
    if (op.t === 'set') {
      if (op.merge) { var d = clon(base) || {}; mezclar(d, op.data); return { ok: true, val: d }; }
      return { ok: true, val: resolver(op.data) };
    }
    if (op.t === 'update') {
      if (base === undefined) return { ok: false, code: 'not-found' };
      var d2 = clon(base);
      Object.keys(op.data).forEach(function (k) { ponerRuta(d2, k.charAt(0) === '\u0001' ? JSON.parse(k.slice(1)) : k.split('.'), op.data[k]); });
      return { ok: true, val: d2 };
    }
    return { ok: false, code: 'invalid' };
  };
  function vista(path) {
    var v = clon(server[path]);
    (pend[path] || []).forEach(function (p) { var r = window.__fbAplicar(v, p.op); if (r.ok) v = r.val; });
    return v;
  }
  function padre(path) { var i = path.lastIndexOf('/'); return path.slice(0, i); }
  function campo(d, f) { if (f === '__name__') return d.__id; return String(f).split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, d); }
  function cumple(d, id, filtros) {
    var dd = Object.assign({ __id: id }, d);
    return filtros.every(function (w) {
      var v = campo(dd, w.f);
      switch (w.op) {
        case '==': return JSON.stringify(v) === JSON.stringify(w.v);
        case '!=': return JSON.stringify(v) !== JSON.stringify(w.v);
        case '<': return v < w.v; case '<=': return v <= w.v; case '>': return v > w.v; case '>=': return v >= w.v;
        case 'array-contains': return Array.isArray(v) && v.some(function (x) { return JSON.stringify(x) === JSON.stringify(w.v); });
        case 'array-contains-any': return Array.isArray(v) && v.some(function (x) { return w.v.some(function (y) { return JSON.stringify(x) === JSON.stringify(y); }); });
        case 'in': return w.v.some(function (y) { return JSON.stringify(v) === JSON.stringify(y); });
        default: return true;
      }
    });
  }
  function todosLosPaths() { var s = {}; Object.keys(server).forEach(function (p) { s[p] = 1; }); Object.keys(pend).forEach(function (p) { if (pend[p].length) s[p] = 1; }); return Object.keys(s); }
  function docSnap(path) {
    var d = vista(path), id = path.slice(path.lastIndexOf('/') + 1);
    return { id: id, exists: d !== undefined, ref: docRef(path), data: function () { return clon(d); }, get: function (f) { return d ? campo(d, f) : undefined; }, metadata: { hasPendingWrites: !!(pend[path] && pend[path].length), fromCache: false } };
  }
  function consultar(colPath, filtros, orden, lim) {
    var out = todosLosPaths().filter(function (p) { return padre(p) === colPath; }).map(function (p) { return docSnap(p); }).filter(function (s) { return s.exists && cumple(s.data(), s.id, filtros); });
    orden.forEach(function (o) { out.sort(function (a, b) { var x = campo(a.data(), o.f), y = campo(b.data(), o.f); return (x < y ? -1 : x > y ? 1 : 0) * (o.dir === 'desc' ? -1 : 1); }); });
    if (lim) out = out.slice(0, lim);
    return out;
  }
  function querySnap(docs, cambios) {
    return { docs: docs, size: docs.length, empty: !docs.length, forEach: function (fn) { docs.forEach(fn); }, docChanges: function () { return cambios || docs.map(function (d) { return { type: 'added', doc: d }; }); }, metadata: { hasPendingWrites: docs.some(function (d) { return d.metadata.hasPendingWrites; }), fromCache: false } };
  }
  function avisar() {
    listeners.slice().forEach(function (L) {
      if (L.muerto) return;
      if (L.tipo === 'doc') {
        var s = docSnap(L.path), firma = JSON.stringify([s.exists, s.data()]);   // (Firestore no avisa si solo cambia hasPendingWrites)
        if (firma === L.ultimo) return; L.ultimo = firma;
        try { L.cb(s); } catch (e) { console.error(e); }
      } else {
        var docs = consultar(L.path, L.filtros, L.orden, L.lim), cambios = [], nuevos = {};
        docs.forEach(function (d) { var f = JSON.stringify(d.data()); nuevos[d.id] = f; if (L.visto[d.id] === undefined) cambios.push({ type: 'added', doc: d }); else if (L.visto[d.id] !== f) cambios.push({ type: 'modified', doc: d }); });
        Object.keys(L.visto).forEach(function (id) { if (nuevos[id] === undefined) { var p = L.path + '/' + id; cambios.push({ type: 'removed', doc: { id: id, exists: false, ref: docRef(p), data: function () { return undefined; }, metadata: { hasPendingWrites: false } } }); } });
        var primera = !L.ya; L.ya = true; L.visto = nuevos;
        if (!cambios.length && !primera) return;
        try { L.cb(querySnap(docs, cambios)); } catch (e) { console.error(e); }
      }
    });
  }
  var avisoProgramado = false;
  function avisarLuego() { if (avisoProgramado) return; avisoProgramado = true; setTimeout(function () { avisoProgramado = false; avisar(); }, 0); }
  // ── escrituras ──
  function escribir(path, op) {
    op = aPlano(op);
    var id = ++opSeq;
    (pend[path] = pend[path] || []).push({ id: id, op: op });
    avisarLuego();
    return new Promise(function (ok, no) {
      var item = { path: path, op: op, id: id, ok: ok, no: no };
      if (!navigator.onLine) { colaOffline.push(item); return; }
      mandar(item);
    });
  }
  function mandar(item) {
    window.__fbEnviar({ path: item.path, op: item.op }).then(function (r) {
      pend[item.path] = (pend[item.path] || []).filter(function (p) { return p.id !== item.id; });
      avisarLuego();
      if (r.ok) item.ok(); else { var e = new Error('simulado: ' + r.code); e.code = r.code; item.no(e); }
    });
  }
  window.addEventListener('online', function () {
    window.__fbTodo().then(function (todo) { server = todo; avisarLuego(); var q = colaOffline; colaOffline = []; q.forEach(mandar); });
  });
  // El servidor avisa un cambio (a todas las páginas, incluida la que escribió, antes de confirmarle)
  window.__fbRecibir = function (cambio) { if (!navigator.onLine) return; if (cambio.val === undefined || cambio.val === null) delete server[cambio.path]; else server[cambio.path] = cambio.val; avisarLuego(); };
  window.__fbEstado = function () { return { server: server, pend: pend }; };
  // ── referencias ──
  function docRef(path) {
    return {
      id: path.slice(path.lastIndexOf('/') + 1), path: path,
      collection: function (c) { return colRef(path + '/' + c); },
      get: function () { return Promise.resolve(docSnap(path)); },
      set: function (data, opts) { return escribir(path, { t: 'set', data: data, merge: !!(opts && (opts.merge || opts.mergeFields)) }); },
      update: function (a, b) { var data = a; if (typeof a === 'string' || a instanceof FieldPath) { data = {}; var args = arguments; for (var i = 0; i < args.length; i += 2) data[args[i] instanceof FieldPath ? '\u0001' + JSON.stringify(args[i].s) : args[i]] = args[i + 1]; } return escribir(path, { t: 'update', data: data }); },
      delete: function () { return escribir(path, { t: 'delete' }); },
      onSnapshot: function (a, b, c) { var cb = typeof a === 'function' ? a : b, err = typeof a === 'function' ? b : c; var L = { tipo: 'doc', path: path, cb: cb, err: err }; listeners.push(L); avisarLuego(); return function () { L.muerto = true; }; }
    };
  }
  function query(path, filtros, orden, lim) {
    return {
      id: path.slice(path.lastIndexOf('/') + 1), path: path,
      where: function (f, op, v) { if (f && f.__docId) f = '__name__'; return query(path, filtros.concat([{ f: f, op: op, v: v }]), orden, lim); },
      orderBy: function (f, dir) { return query(path, filtros, orden.concat([{ f: f, dir: dir }]), lim); },
      limit: function (n) { return query(path, filtros, orden, n); },
      get: function () { return Promise.resolve(querySnap(consultar(path, filtros, orden, lim))); },
      onSnapshot: function (a, b, c) { var cb = typeof a === 'function' ? a : b, err = typeof a === 'function' ? b : c; var L = { tipo: 'col', path: path, filtros: filtros, orden: orden, lim: lim, cb: cb, err: err, visto: {} }; listeners.push(L); avisarLuego(); return function () { L.muerto = true; }; }
    };
  }
  function colRef(path) {
    var q = query(path, [], [], 0);
    q.doc = function (id) { return docRef(path + '/' + (id || genId())); };
    q.add = function (data) { var r = docRef(path + '/' + genId()); return r.set(data).then(function () { return r; }); };
    return q;
  }
  var db = {
    collection: function (c) { return colRef(c); },
    doc: function (p) { return docRef(p); },
    batch: function () { var ops = []; return { set: function (r, d, o) { ops.push(function () { return r.set(d, o); }); return this; }, update: function (r, d) { ops.push(function () { return r.update(d); }); return this; }, delete: function (r) { ops.push(function () { return r.delete(); }); return this; }, commit: function () { return Promise.all(ops.map(function (f) { return f(); })); } }; },
    runTransaction: function (fn) { var tx = { get: function (r) { return r.get(); }, set: function (r, d, o) { r.set(d, o); return tx; }, update: function (r, d) { r.update(d); return tx; }, delete: function (r) { r.delete(); return tx; } }; return Promise.resolve(fn(tx)); },
    enablePersistence: function () { return Promise.resolve(); },
    settings: function () {}
  };
  var usuario = { uid: U.uid, email: U.email, displayName: U.displayName, getIdToken: function () { return Promise.resolve('token'); } };
  var avisarSesion = [];
  var authObj = {
    currentUser: usuario,
    onAuthStateChanged: function (cb) { avisarSesion.push(cb); setTimeout(function () { cb(usuario); }, 0); return function () {}; },
    signOut: function () { authObj.currentUser = null; avisarSesion.forEach(function (cb) { setTimeout(function () { cb(null); }, 0); }); return Promise.resolve(); },
    signInWithEmailAndPassword: function () { return Promise.resolve({ user: usuario }); },
    createUserWithEmailAndPassword: function () { return Promise.resolve({ user: usuario }); },
    sendPasswordResetEmail: function () { return Promise.resolve(); }
  };
  var firestoreFn = function () { return db; };
  firestoreFn.FieldValue = FieldValue;
  firestoreFn.FieldPath = FieldPath;
  FieldPath.documentId = function () { return { __docId: true }; };
  firestoreFn.Timestamp = { now: function () { return { toMillis: function () { return Date.now(); } }; }, fromMillis: function (m) { return { toMillis: function () { return m; } }; } };
  var authFn = function () { return authObj; };
  authFn.GoogleAuthProvider = function () {};
  window.firebase = { apps: [], initializeApp: function (c) { var a = { options: c }; window.firebase.apps.push(a); return a; }, auth: authFn, firestore: firestoreFn, app: function () { return window.firebase.apps[0]; } };
})();
