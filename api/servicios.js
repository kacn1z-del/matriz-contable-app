/**
 * api/servicios.js
 * Una sola función de Vercel que atiende 13 rutas (el plan Hobby permite 12 funciones):
 * avisos-vencimientos, consultar-estado, drive-config, enviar-aviso, enviar-correo-factura,
 * notificar-cambio, paypal-config, paypal-suscripcion, paypal-estado, revisar-pendientes, sibo-chat, webproxy y base-datos.
 * Las direcciones de siempre (/api/sibo-chat, etc.) siguen iguales gracias a vercel.json.
 * Este archivo junta el código de esos 13 archivos tal cual; los originales quedan en el
 * repo pero .vercelignore evita que Vercel los cuente como funciones.
 */
// api/avisos-vencimientos.js
import crypto from "crypto";
var PROYECTO = "matriz-contable-cr-app";
var BASE_FS = "https://firestore.googleapis.com/v1/projects/" + PROYECTO + "/databases/(default)/documents/";
var URL_LLAVES = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var URL_APP = "https://kacn1z-del.github.io/matriz-contable-app/assets/hoja-matriz-contable.html";
var llavesCache = { llaves: null, vence: 0 };
function base64urlADatos(s) {
  return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}
async function llavesGoogle() {
  if (llavesCache.llaves && Date.now() < llavesCache.vence) return llavesCache.llaves;
  const r = await fetch(URL_LLAVES);
  const llaves = await r.json();
  const m = /max-age=(\d+)/.exec(r.headers.get("cache-control") || "");
  llavesCache = { llaves, vence: Date.now() + (m ? Number(m[1]) * 1e3 : 36e5) };
  return llaves;
}
async function verificarToken(token) {
  const partes = String(token || "").split(".");
  if (partes.length !== 3) throw new Error("Inici\xE1 sesi\xF3n de nuevo");
  const cabecera = JSON.parse(base64urlADatos(partes[0]).toString("utf8"));
  const datos = JSON.parse(base64urlADatos(partes[1]).toString("utf8"));
  if (cabecera.alg !== "RS256") throw new Error("token inv\xE1lido");
  const cert = (await llavesGoogle())[cabecera.kid];
  if (!cert) throw new Error("token vencido o inv\xE1lido");
  const ok = crypto.createVerify("RSA-SHA256").update(partes[0] + "." + partes[1]).verify(cert, base64urlADatos(partes[2]));
  if (!ok) throw new Error("firma inv\xE1lida");
  const ahora = Math.floor(Date.now() / 1e3);
  if (datos.aud !== PROYECTO || datos.iss !== "https://securetoken.google.com/" + PROYECTO) throw new Error("token de otro proyecto");
  if (!datos.exp || datos.exp < ahora - 60) throw new Error("token vencido");
  if (!datos.email || !datos.user_id) throw new Error("la cuenta no tiene correo");
  return datos;
}
var tokenGoogleCache = { token: null, vence: 0 };
function base64url(x) {
  return Buffer.from(x).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function tokenGoogle() {
  if (tokenGoogleCache.token && Date.now() < tokenGoogleCache.vence) return tokenGoogleCache.token;
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
  if (!sa.client_email || !sa.private_key) throw new Error("Falta FIREBASE_SERVICE_ACCOUNT en Vercel");
  const ahora = Math.floor(Date.now() / 1e3);
  const cabecera = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const datos = base64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/datastore", aud: "https://oauth2.googleapis.com/token", iat: ahora, exp: ahora + 3600 }));
  const firma = crypto.createSign("RSA-SHA256").update(cabecera + "." + datos).sign(sa.private_key.replace(/\\n/g, "\n"));
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + cabecera + "." + datos + "." + base64url(firma)
  });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Error("Google no acept\xF3 la cuenta de servicio");
  tokenGoogleCache = { token: d.access_token, vence: Date.now() + 50 * 6e4 };
  return d.access_token;
}
function aCampos(o) {
  const f = {};
  Object.keys(o).forEach((k) => {
    const v = o[k];
    if (typeof v === "boolean") f[k] = { booleanValue: v };
    else if (typeof v === "number") f[k] = { integerValue: String(Math.round(v)) };
    else if (v && typeof v === "object") f[k] = { mapValue: { fields: aCampos(v) } };
    else f[k] = { stringValue: String(v == null ? "" : v) };
  });
  return f;
}
function deCampos(f) {
  const o = {};
  Object.keys(f || {}).forEach((k) => {
    const v = f[k];
    if ("booleanValue" in v) o[k] = v.booleanValue;
    else if ("integerValue" in v) o[k] = Number(v.integerValue);
    else if ("mapValue" in v) o[k] = deCampos(v.mapValue.fields);
    else if ("stringValue" in v) o[k] = v.stringValue;
    else if ("timestampValue" in v) o[k] = v.timestampValue;
  });
  return o;
}
async function guardarDoc(uid, datos) {
  const token = await tokenGoogle();
  const mascara = Object.keys(datos).map((k) => "updateMask.fieldPaths=" + k).join("&");
  const r = await fetch(BASE_FS + "avisosVencimientos/" + uid + "?" + mascara, {
    method: "PATCH",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ fields: aCampos(datos) })
  });
  if (!r.ok) throw new Error("No se pudo guardar en Firebase (" + r.status + ")");
}
async function leerDoc(uid) {
  const token = await tokenGoogle();
  const r = await fetch(BASE_FS + "avisosVencimientos/" + uid, { headers: { Authorization: "Bearer " + token } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error("No se pudo leer de Firebase (" + r.status + ")");
  return deCampos((await r.json()).fields);
}
async function listarDocs() {
  const token = await tokenGoogle(), lista = [];
  let pagina2 = "";
  do {
    const r = await fetch(BASE_FS + "avisosVencimientos?pageSize=300" + (pagina2 ? "&pageToken=" + encodeURIComponent(pagina2) : ""), { headers: { Authorization: "Bearer " + token } });
    if (!r.ok) throw new Error("No se pudo listar (" + r.status + ")");
    const d = await r.json();
    (d.documents || []).forEach((doc) => lista.push({ uid: doc.name.split("/").pop(), datos: deCampos(doc.fields) }));
    pagina2 = d.nextPageToken || "";
  } while (pagina2);
  return lista;
}
function hoyCR() {
  const t = new Date(Date.now() - 6 * 36e5);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()));
}
function vencimientos(hoy) {
  const prox = (dia, meses) => {
    const y = hoy.getUTCFullYear();
    const c = meses.map((m) => {
      let d = new Date(Date.UTC(y, m, dia));
      if (d < hoy) d = new Date(Date.UTC(y + 1, m, dia));
      return d;
    });
    return c.sort((a, b) => a - b)[0];
  };
  const todos = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const it = [
    { id: "planilla", nombre: "Planilla CCSS mensual", fecha: prox(5, todos) },
    { id: "iva", nombre: "IVA (D-104) mensual", fecha: prox(15, todos) },
    { id: "parcial", nombre: "Pago parcial de renta", fecha: [prox(30, [5, 8]), prox(31, [11])].sort((a, b) => a - b)[0] },
    { id: "d151", nombre: "D-151 informativa anual", fecha: prox(28, [1]) },
    { id: "renta", nombre: "Renta D-101 anual", fecha: prox(15, [2]) }
  ];
  it.forEach((x) => {
    x.dias = Math.round((x.fecha - hoy) / 864e5);
  });
  return it.sort((a, b) => a.dias - b.dias);
}
var fechaTxt = (d) => d.toLocaleDateString("es-CR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
function escapar(t) {
  return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
async function mandarCorreo(para, items, prueba) {
  const asunto = prueba ? "\u{1F514} Prueba: avisos de vencimientos activos" : (items[0].dias === 0 ? "\u26A0\uFE0F Hoy vence: " : "\u{1F5D3} Pronto vence: ") + items.map((x) => x.nombre).join(", ");
  const filas = items.map((x) => '<tr><td style="padding:8px 10px;border-bottom:1px solid #eef2ee"><b>' + escapar(x.nombre) + '</b><br><span style="color:#6b7280">' + escapar(fechaTxt(x.fecha)) + '</span></td><td style="padding:8px 10px;border-bottom:1px solid #eef2ee;text-align:right;font-weight:700;color:' + (x.dias <= 1 ? "#b91c1c" : "#b45309") + '">' + (x.dias === 0 ? "HOY" : x.dias === 1 ? "ma\xF1ana" : "en " + x.dias + " d\xEDas") + "</td></tr>").join("");
  const html = '<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:auto;padding:20px;border:1px solid #e5e7eb;border-radius:14px"><h2 style="margin:0 0 6px;color:#1f7a44">' + escapar(prueba ? "Tus avisos de vencimientos est\xE1n activos" : "Vencimientos pr\xF3ximos") + "</h2>" + (prueba ? '<p style="color:#374151">As\xED te van a llegar. Estos son los pr\xF3ximos:</p>' : "") + '<table style="width:100%;border-collapse:collapse;font-size:15px">' + filas + '</table><p style="margin-top:16px"><a href="' + URL_APP + '" style="background:#1f7a44;color:#fff;padding:10px 16px;border-radius:10px;text-decoration:none">Abrir Matriz Contable CR</a></p><p style="color:#9ca3af;font-size:12px">Fechas habituales en Costa Rica; confirmalas con Hacienda o la CCSS. Para dejar de recibir estos correos, desactivalos en Contabilidad CR \u2192 Avisos de vencimientos.</p></div>';
  const texto = items.map((x) => x.nombre + ": " + fechaTxt(x.fecha) + " (" + (x.dias === 0 ? "hoy" : "en " + x.dias + " d\xEDas") + ")").join("\n");
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.RESEND_FROM, to: [para], subject: asunto, html, text: texto })
  });
  if (!r.ok) throw new Error("Resend respondi\xF3 " + r.status);
}
async function revisarTodos() {
  const hoy = hoyCR(), hoyTxt = hoy.toISOString().slice(0, 10), lista = vencimientos(hoy);
  const res = { personas: 0, correos: 0, errores: [] };
  for (const p of await listarDocs()) {
    const d = p.datos;
    if (!d.correo || !d.email) continue;
    res.personas++;
    const dias = Math.max(1, Math.min(14, Number(d.dias) || 3));
    const enviados = d.enviados || {};
    const tocan = lista.filter((x) => (x.dias === dias || x.dias === 0) && enviados[x.id + "_" + x.fecha.toISOString().slice(0, 10) + "_" + x.dias] === void 0);
    if (!tocan.length) continue;
    try {
      await mandarCorreo(d.email, tocan, false);
      res.correos++;
      const nuevos = {};
      Object.keys(enviados).forEach((k) => {
        const f = k.split("_")[1];
        if (f && f >= hoyTxt) nuevos[k] = enviados[k];
      });
      tocan.forEach((x) => {
        nuevos[x.id + "_" + x.fecha.toISOString().slice(0, 10) + "_" + x.dias] = hoyTxt;
      });
      await guardarDoc(p.uid, { enviados: nuevos });
    } catch (e) {
      res.errores.push(p.uid + ": " + e.message);
    }
  }
  return res;
}
async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-cron-secret");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Us\xE1 POST" });
    return;
  }
  if (req.headers["x-cron-secret"]) {
    if (!process.env.CRON_SECRET || req.headers["x-cron-secret"] !== process.env.CRON_SECRET) {
      res.status(403).json({ error: "No autorizado." });
      return;
    }
    try {
      res.status(200).json(await revisarTodos());
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
    return;
  }
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }
  body = body || {};
  try {
    const quien = await verificarToken(body.idToken);
    const uid = quien.user_id, email = String(quien.email).toLowerCase();
    if (body.accion === "guardar") {
      const dias = Math.max(1, Math.min(14, parseInt(body.dias, 10) || 3));
      await guardarDoc(uid, { email, dias, correo: !!body.correo, app: body.app !== false, actualizado: (/* @__PURE__ */ new Date()).toISOString() });
      res.status(200).json({ ok: true });
    } else if (body.accion === "leer") {
      const d = await leerDoc(uid) || {};
      res.status(200).json({ dias: d.dias || 3, correo: !!d.correo, app: d.app !== false });
    } else if (body.accion === "probar") {
      await mandarCorreo(email, vencimientos(hoyCR()).slice(0, 3), true);
      res.status(200).json({ ok: true });
    } else {
      res.status(400).json({ error: "Acci\xF3n desconocida" });
    }
  } catch (err) {
    res.status(400).json({ error: String(err && err.message || err) });
  }
}

// api/consultar-estado.js
var CERTIFICADOS_WORKER_URL = (process.env.CERTIFICADOS_WORKER_URL || "https://matriz-certificados.kacn1z.workers.dev").trim().replace(/\/+$/, "");
async function leerJsonSeguro(respuesta) {
  const texto = await respuesta.text();
  try {
    return JSON.parse(texto);
  } catch {
    return { error: "Respuesta no v\xE1lida (" + respuesta.status + "): " + texto.slice(0, 200) };
  }
}
function limpiarMensajeHacienda(texto) {
  if (!texto) return texto;
  return String(texto).replace(/&#13;/g, "\n").replace(/&#10;/g, "\n").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();
}
async function obtenerAccessToken(entorno, usuario, password) {
  const realm = entorno === "production" ? "rut" : "rut-stag";
  const clientId = entorno === "production" ? "api-prod" : "api-stag";
  const cuerpo = new URLSearchParams({
    grant_type: "password",
    client_id: clientId,
    username: usuario,
    password
  });
  const respuesta = await fetch(
    "https://idp.comprobanteselectronicos.go.cr/auth/realms/" + realm + "/protocol/openid-connect/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: cuerpo.toString()
    }
  );
  if (!respuesta.ok) {
    const texto = await respuesta.text().catch(() => "");
    throw new Error(
      "No se pudo autenticar con Hacienda (status " + respuesta.status + "): " + (texto || respuesta.statusText)
    );
  }
  const datos = await respuesta.json();
  return datos.access_token;
}
async function verificarIdToken(idToken) {
  if (!idToken || !process.env.FIREBASE_API_KEY) return null;
  try {
    const respuesta = await fetch(
      "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + process.env.FIREBASE_API_KEY,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken })
      }
    );
    if (!respuesta.ok) return null;
    const datos = await respuesta.json();
    const usuario = datos.users && datos.users[0];
    return usuario ? usuario.localId : null;
  } catch {
    return null;
  }
}
async function verificarLimiteRemoto(clave, limite, ventanaSegundos) {
  try {
    const respuesta = await fetch(CERTIFICADOS_WORKER_URL + "/verificar-limite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secreto: process.env.FIRMA_SERVICE_SECRET,
        clave,
        limite,
        ventanaSegundos
      })
    });
    if (!respuesta.ok) return true;
    const datos = await respuesta.json();
    return datos.permitido !== false;
  } catch {
    return true;
  }
}
function cedulaDeClave(clave) {
  const d = String(clave || "").replace(/[^0-9]/g, "");
  return d.length === 50 ? d.substr(9, 12) : "";
}
async function handler2(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "M\xE9todo no permitido, us\xE1 POST." });
    return;
  }
  if (!process.env.FIRMA_SERVICE_SECRET) {
    res.status(500).json({ error: "Falta configurar FIRMA_SERVICE_SECRET en Vercel." });
    return;
  }
  try {
    const { idToken, clave } = req.body || {};
    const uid = await verificarIdToken(idToken);
    if (!uid) {
      res.status(401).json({ error: "Sesi\xF3n inv\xE1lida o expirada. Volv\xE9 a iniciar sesi\xF3n e intent\xE1 de nuevo." });
      return;
    }
    if (!await verificarLimiteRemoto("consultar:" + uid, 30, 300)) {
      res.status(429).json({ error: "Demasiadas consultas. Esper\xE1 un momento y prob\xE1 de nuevo." });
      return;
    }
    if (!clave) {
      res.status(400).json({ error: "Falta la clave a consultar." });
      return;
    }
    const claveLimpia = String(clave).replace(/[^0-9]/g, "");
    if (claveLimpia.length !== 50) {
      res.status(400).json({ error: "La clave debe tener 50 d\xEDgitos. Revis\xE1 que la copiaste completa." });
      return;
    }
    const respCert = await fetch(CERTIFICADOS_WORKER_URL + "/obtener-certificado-firma", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, secreto: process.env.FIRMA_SERVICE_SECRET, cedulaEmisor: cedulaDeClave(claveLimpia) || void 0 })
    });
    const datosCert = await leerJsonSeguro(respCert);
    if (!respCert.ok) {
      res.status(502).json({
        error: "No se pudo obtener tus credenciales de Hacienda: " + (datosCert.error || "error desconocido")
      });
      return;
    }
    const { usuarioHacienda, passwordHacienda, ambiente } = datosCert;
    if (!usuarioHacienda || !passwordHacienda) {
      res.status(400).json({
        error: 'Este usuario todav\xEDa no complet\xF3 su configuraci\xF3n de Hacienda. And\xE1 a "Factura Electr\xF3nica" en la app y complet\xE1 esos datos primero.'
      });
      return;
    }
    const entorno = ambiente === "production" ? "production" : "sandbox";
    const baseUrl = entorno === "production" ? "https://api.comprobanteselectronicos.go.cr/recepcion/v1" : "https://api.comprobanteselectronicos.go.cr/recepcion-sandbox/v1";
    const token = await obtenerAccessToken(entorno, usuarioHacienda, passwordHacienda);
    const consultaRes = await fetch(baseUrl + "/recepcion/" + claveLimpia, {
      headers: { Authorization: "Bearer " + token }
    });
    if (consultaRes.status === 404) {
      res.status(200).json({
        ok: true,
        estado: "no_encontrado",
        clave: claveLimpia,
        ambiente: entorno,
        mensaje: "Hacienda no tiene ning\xFAn comprobante con esa clave en este ambiente (" + entorno + "). Revis\xE1 que la clave est\xE9 completa y que sea del ambiente correcto (sandbox vs producci\xF3n)."
      });
      return;
    }
    if (!consultaRes.ok) {
      const texto = await consultaRes.text().catch(() => "");
      throw new Error("Hacienda respondi\xF3 con status " + consultaRes.status + ": " + texto);
    }
    const datosEstado = await consultaRes.json();
    const indEstado = datosEstado["ind-estado"];
    let motivoRechazo = null;
    if (indEstado === "rechazado" && datosEstado["respuesta-xml"]) {
      try {
        const xmlRespuesta = Buffer.from(datosEstado["respuesta-xml"], "base64").toString("utf-8");
        const coincidencia = xmlRespuesta.match(/<DetalleMensaje>([^<]*)<\/DetalleMensaje>/i);
        if (coincidencia) motivoRechazo = limpiarMensajeHacienda(coincidencia[1]);
      } catch {
      }
    }
    res.status(200).json({
      ok: true,
      estado: indEstado || "desconocido",
      motivoRechazo,
      clave: claveLimpia,
      ambiente: entorno
    });
  } catch (err) {
    console.error("Error al consultar estado:", err);
    res.status(500).json({
      error: "No se pudo consultar el estado: " + (err && err.message ? err.message : String(err))
    });
  }
}

// api/drive-config.js
function handler3(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({ clientId: process.env.GOOGLE_DRIVE_CLIENT_ID || "" });
}

// api/enviar-aviso.js
import crypto2 from "crypto";
var PROYECTO2 = "matriz-contable-cr-app";
var URL_LLAVES2 = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
var llavesCache2 = { llaves: null, vence: 0 };
function base64urlADatos2(s) {
  return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}
async function llavesGoogle2() {
  if (llavesCache2.llaves && Date.now() < llavesCache2.vence) return llavesCache2.llaves;
  const r = await fetch(URL_LLAVES2);
  const llaves = await r.json();
  const cc = r.headers.get("cache-control") || "";
  const m = /max-age=(\d+)/.exec(cc);
  llavesCache2 = { llaves, vence: Date.now() + (m ? Number(m[1]) * 1e3 : 36e5) };
  return llaves;
}
async function verificarToken2(token) {
  const partes = String(token || "").split(".");
  if (partes.length !== 3) throw new Error("token inv\xE1lido");
  const cabecera = JSON.parse(base64urlADatos2(partes[0]).toString("utf8"));
  const datos = JSON.parse(base64urlADatos2(partes[1]).toString("utf8"));
  if (cabecera.alg !== "RS256") throw new Error("token inv\xE1lido");
  const llaves = await llavesGoogle2();
  const cert = llaves[cabecera.kid];
  if (!cert) throw new Error("token vencido o inv\xE1lido");
  const ok = crypto2.createVerify("RSA-SHA256").update(partes[0] + "." + partes[1]).verify(cert, base64urlADatos2(partes[2]));
  if (!ok) throw new Error("firma inv\xE1lida");
  const ahora = Math.floor(Date.now() / 1e3);
  if (datos.aud !== PROYECTO2 || datos.iss !== "https://securetoken.google.com/" + PROYECTO2) throw new Error("token de otro proyecto");
  if (!datos.exp || datos.exp < ahora - 60) throw new Error("token vencido");
  if (!datos.email) throw new Error("la cuenta no tiene correo");
  return datos;
}
async function personasDeMatriz(matrizId, token) {
  const url = "https://firestore.googleapis.com/v1/projects/" + PROYECTO2 + "/databases/(default)/documents/matrices/" + encodeURIComponent(matrizId) + "?mask.fieldPaths=ownerEmail&mask.fieldPaths=sharedWith";
  const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
  if (!r.ok) throw new Error("sin acceso a la matriz");
  const doc = await r.json();
  const campos = doc.fields || {};
  const lista = [];
  if (campos.ownerEmail && campos.ownerEmail.stringValue) lista.push(campos.ownerEmail.stringValue.toLowerCase());
  const sw = campos.sharedWith && campos.sharedWith.arrayValue && campos.sharedWith.arrayValue.values;
  (sw || []).forEach((v) => {
    if (v.stringValue) lista.push(v.stringValue.toLowerCase());
  });
  return lista;
}
function escapar2(t) {
  return String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
async function handler4(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Us\xE1 POST" });
    return;
  }
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }
  body = body || {};
  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM) {
    res.status(500).json({ error: "Falta configurar " + (!process.env.RESEND_API_KEY ? "RESEND_API_KEY" : "RESEND_FROM") + " en Vercel.", motivo: "config" });
    return;
  }
  let quien;
  try {
    quien = await verificarToken2(body.idToken);
  } catch (err) {
    res.status(401).json({ error: String(err && err.message || err), motivo: "token" });
    return;
  }
  try {
    const para = String(body.para || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(para)) throw new Error("correo de destino inv\xE1lido");
    if (body.matrizId) {
      const gente = await personasDeMatriz(String(body.matrizId), body.idToken);
      if (gente.indexOf(para) === -1) {
        res.status(403).json({ error: "ese correo no tiene acceso a la matriz", motivo: "acceso" });
        return;
      }
    } else if (para !== String(quien.email).toLowerCase()) {
      res.status(403).json({ error: "sin matriz de la nube solo se puede avisar a tu propio correo", motivo: "acceso" });
      return;
    }
    const prueba = body.prueba === true && !body.matrizId;
    const asunto = prueba ? "\u{1F9EA} Prueba de avisos de Matriz Contable CR" : String(body.asunto || "\u{1F514} Aviso de Matriz Contable CR").slice(0, 150);
    const texto = prueba ? "Si te lleg\xF3 este correo, los avisos de @menciones funcionan: cuando alguien te mencione en un comentario de una matriz compartida con vos, te va a llegar un correo como este." : String(body.texto || "").slice(0, 3e3);
    const html = '<div style="font-family:-apple-system,Segoe UI,sans-serif;max-width:560px;margin:auto;padding:20px;border:1px solid #e5e7eb;border-radius:14px"><h2 style="margin:0 0 10px;color:#217346">' + escapar2(asunto) + '</h2><pre style="white-space:pre-wrap;font-family:inherit;font-size:15px;color:#1f2937;margin:0">' + escapar2(texto) + '</pre><p style="color:#9ca3af;font-size:12px;margin-top:18px">' + (prueba ? "Prueba pedida desde la app por " + escapar2(quien.email) + "." : body.tipo === "mencion" ? escapar2(quien.email) + " te mencion\xF3 en un comentario de Matriz Contable CR. Abr\xED la matriz y busc\xE1 el comentario en \u{1F4AC} Comentarios \u2192 @ Para m\xED." : "Este aviso lo configur\xF3 una regla en Matriz Contable CR. El cambio lo hizo " + escapar2(quien.email) + ".") + "</p></div>";
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.RESEND_FROM, to: [para], subject: asunto, html, text: texto })
    });
    const respuesta = await r.json().catch(() => ({}));
    if (r.ok) res.status(200).json({ ok: true, id: respuesta.id || null });
    else res.status(502).json({ ok: false, motivo: "resend", error: String(respuesta.message || respuesta.error || "Resend respondi\xF3 " + r.status).slice(0, 300), estado: r.status });
  } catch (err) {
    const msg = String(err && err.message || err);
    res.status(400).json({ error: msg, motivo: /acceso/.test(msg) ? "acceso" : "datos" });
  }
}

// api/enviar-correo-factura.js
var RESEND_API_URL = "https://api.resend.com/emails";
var CERTIFICADOS_WORKER_URL2 = (process.env.CERTIFICADOS_WORKER_URL || "https://matriz-certificados.kacn1z.workers.dev").trim().replace(/\/+$/, "");
async function verificarLimiteRemoto2(clave, limite, ventanaSegundos) {
  try {
    const respuesta = await fetch(CERTIFICADOS_WORKER_URL2 + "/verificar-limite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secreto: process.env.FIRMA_SERVICE_SECRET,
        clave,
        limite,
        ventanaSegundos
      })
    });
    if (!respuesta.ok) return true;
    const datos = await respuesta.json();
    return datos.permitido !== false;
  } catch {
    return true;
  }
}
function escaparHtml(texto) {
  return String(texto || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
async function handler5(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "M\xE9todo no permitido, us\xE1 POST." });
    return;
  }
  if (!process.env.RESEND_API_KEY) {
    res.status(500).json({ error: "Falta configurar RESEND_API_KEY en Vercel." });
    return;
  }
  if (!process.env.RESEND_FROM) {
    res.status(500).json({ error: "Falta configurar RESEND_FROM en Vercel (remitente con dominio verificado en Resend)." });
    return;
  }
  try {
    const {
      receptorEmail,
      receptorNombre,
      emisorNombre,
      emisorEmail,
      clave,
      numeroConsecutivo,
      pdfBase64,
      xmlBase64,
      nombreArchivo
    } = req.body || {};
    if (!receptorEmail) {
      res.status(400).json({ error: "Falta el correo del receptor." });
      return;
    }
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "sin-ip").split(",")[0].trim();
    if (!await verificarLimiteRemoto2("correo:" + ip, 15, 3600)) {
      res.status(429).json({ error: "Demasiados correos enviados desde esta conexi\xF3n. Esper\xE1 un rato y prob\xE1 de nuevo." });
      return;
    }
    if (!pdfBase64) {
      res.status(400).json({ error: "Falta el PDF de la factura." });
      return;
    }
    const nombreBase = nombreArchivo || "factura-" + (numeroConsecutivo || clave || Date.now());
    const attachments = [{ filename: nombreBase + ".pdf", content: pdfBase64 }];
    if (xmlBase64) {
      attachments.push({ filename: nombreBase + ".xml", content: xmlBase64 });
    }
    const asunto = "Factura electr\xF3nica de " + (emisorNombre || "tu proveedor") + (numeroConsecutivo ? " \u2014 N\xB0 " + numeroConsecutivo : "");
    const html = "<p>Hola" + (receptorNombre ? " " + escaparHtml(receptorNombre) : "") + ",</p><p>Adjunto encontr\xE1s tu factura electr\xF3nica" + (emisorNombre ? " de <b>" + escaparHtml(emisorNombre) + "</b>" : "") + ", ya aceptada por el Ministerio de Hacienda.</p>" + (clave ? "<p><b>Clave:</b> " + escaparHtml(clave) + "</p>" : "") + (numeroConsecutivo ? "<p><b>Consecutivo:</b> " + escaparHtml(numeroConsecutivo) + "</p>" : "") + "<p>Se adjunta el comprobante en PDF" + (xmlBase64 ? " y el XML firmado (requerido para fines tributarios)" : "") + '.</p><p style="color:#888;font-size:12px;">Este correo fue generado autom\xE1ticamente por Matriz Contable CR.</p>';
    const cuerpo = {
      from: process.env.RESEND_FROM,
      to: [receptorEmail],
      subject: asunto,
      html,
      attachments
    };
    if (emisorEmail) {
      cuerpo.reply_to = emisorEmail;
    }
    const respuesta = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(cuerpo)
    });
    const texto = await respuesta.text();
    let datos;
    try {
      datos = JSON.parse(texto);
    } catch {
      datos = { raw: texto };
    }
    if (!respuesta.ok) {
      res.status(502).json({
        error: "Resend rechaz\xF3 el env\xEDo (status " + respuesta.status + "): " + (datos.message || texto)
      });
      return;
    }
    res.status(200).json({ ok: true, id: datos.id });
  } catch (err) {
    console.error("Error al enviar correo de factura:", err);
    res.status(500).json({
      error: "No se pudo enviar el correo: " + (err && err.message ? err.message : String(err))
    });
  }
}

// api/notificar-cambio.js
var MAX_TOKENS = 50;
function limpiarTexto(t, max) {
  return String(t == null ? "" : t).replace(/[\u0000-\u001f]/g, " ").slice(0, max);
}
async function handler6(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Us\xE1 POST" });
    return;
  }
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }
  body = body || {};
  const tokens = Array.isArray(body.tokens) ? body.tokens.filter((t) => typeof t === "string" && /^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/.test(t)).filter((t, i, a) => a.indexOf(t) === i).slice(0, MAX_TOKENS) : [];
  if (!tokens.length) {
    res.status(400).json({ error: "No hay tokens v\xE1lidos" });
    return;
  }
  const titulo = limpiarTexto(body.titulo || "Matriz Contable CR", 80);
  const cuerpo = limpiarTexto(body.cuerpo || "Hubo cambios en una matriz compartida", 180);
  const matrizId = body.datos && typeof body.datos.matrizId === "string" ? body.datos.matrizId.slice(0, 64) : "";
  const mensajes = tokens.map((to) => ({
    to,
    title: titulo,
    body: cuerpo,
    sound: "default",
    data: { tipo: "cambioMatriz", matrizId }
  }));
  try {
    const r = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(mensajes)
    });
    const respuesta = await r.json().catch(() => ({}));
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, enviados: tokens.length, expo: respuesta });
  } catch (err) {
    res.status(500).json({ error: String(err && err.message || err) });
  }
}

// api/_paypal.js
import crypto3 from "crypto";
var PROYECTO_FIREBASE = "matriz-contable-cr-app";
var PLANES = [
  { clave: 'mensual', env: 'PAYPAL_PLAN_ID', tipo: 'pro', nombre: 'Pro mensual', precio: '$21', periodo: 'al mes', nota: 'Todas las funciones Pro' },
  { clave: 'anual', env: 'PAYPAL_PLAN_ID_ANUAL', tipo: 'pro', nombre: 'Pro anual', precio: '$210', periodo: 'al año', nota: '2 meses gratis' },
  { clave: 'contador', env: 'PAYPAL_PLAN_ID_CONTADOR', tipo: 'contador', nombre: 'Contador mensual', precio: '$49', periodo: 'al mes', nota: 'Todo Pro + empresas sin límite' },
  { clave: 'contadorAnual', env: 'PAYPAL_PLAN_ID_CONTADOR_ANUAL', tipo: 'contador', nombre: 'Contador anual', precio: '$490', periodo: 'al año', nota: 'Contador con 2 meses gratis' },
  { clave: 'legal', env: 'PAYPAL_PLAN_ID_LEGAL', tipo: 'pro', da: ['legal'], nombre: 'WC Legal mensual', precio: '$21', periodo: 'al mes', nota: 'Todas las funciones Pro de WC Legal' },
  { clave: 'legalAnual', env: 'PAYPAL_PLAN_ID_LEGAL_ANUAL', tipo: 'pro', da: ['legal'], nombre: 'WC Legal anual', precio: '$210', periodo: 'al año', nota: '2 meses gratis' },
  { clave: 'ambas', env: 'PAYPAL_PLAN_ID_AMBAS', tipo: 'pro', da: ['mx', 'legal'], nombre: 'Matriz + WC Legal mensual', precio: '$35', periodo: 'al mes', nota: 'Las dos apps, con Pro' },
  { clave: 'ambasAnual', env: 'PAYPAL_PLAN_ID_AMBAS_ANUAL', tipo: 'pro', da: ['mx', 'legal'], nombre: 'Matriz + WC Legal anual', precio: '$350', periodo: 'al año', nota: 'Las dos apps, con 2 meses gratis' },
]
// Qué productos da un plan. Los de siempre son de Matriz ('mx'); 'legal' es WC Legal.
function productosDe(plan) {
  return (plan && plan.da) || ['mx']
}
// Dónde se anota cada producto en planes/{uid}
const CAMPOS_PRODUCTO = {
  mx: { hasta: 'pagadoHasta', sus: 'paypalSuscripcion', estado: 'paypalEstado' },
  legal: { hasta: 'legalHasta', sus: 'legalSuscripcion', estado: 'legalEstado' },
}
// Los planes que ofrece cada página: Matriz sigue viendo solo los suyos
function planesDeApp(app) {
  return planesConfigurados().filter((p) => (app === 'legal' ? productosDe(p).includes('legal') : !productosDe(p).includes('legal')))
}
function planesConfigurados() {
  return PLANES.filter((p) => process.env[p.env]).map((p) => Object.assign({ id: process.env[p.env] }, p));
}
function baseApiPaypal() {
  return process.env.PAYPAL_ENTORNO === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com";
}
function ponerCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}
function leerCuerpo(req) {
  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch (e) {
      body = {};
    }
  }
  return body || {};
}
async function tokenPaypal() {
  const credencial = Buffer.from(process.env.PAYPAL_CLIENT_ID + ":" + process.env.PAYPAL_SECRET).toString("base64");
  const r = await fetch(baseApiPaypal() + "/v1/oauth2/token", {
    method: "POST",
    headers: { Authorization: "Basic " + credencial, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials"
  });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Error("PayPal no dio acceso: revis\xE1 PAYPAL_CLIENT_ID y PAYPAL_SECRET");
  return d.access_token;
}
async function leerSuscripcion(id, token) {
  if (!/^I-[A-Z0-9]+$/.test(String(id || ""))) throw new Error("ID de suscripci\xF3n inv\xE1lido");
  const r = await fetch(baseApiPaypal() + "/v1/billing/subscriptions/" + encodeURIComponent(id), {
    headers: { Authorization: "Bearer " + (token || await tokenPaypal()), "Content-Type": "application/json" }
  });
  const d = await r.json();
  if (!r.ok) throw new Error("PayPal no encontr\xF3 la suscripci\xF3n");
  return d;
}
function pagadoHastaDeSuscripcion(s) {
  const prox = s && s.billing_info && s.billing_info.next_billing_time;
  const ultimo = s && s.billing_info && s.billing_info.last_payment && s.billing_info.last_payment.time;
  let base = prox ? new Date(prox) : null;
  if (!base && ultimo) {
    base = new Date(ultimo);
    base.setMonth(base.getMonth() + 1);
  }
  if (!base || isNaN(base)) return null;
  return new Date(base.getTime() + 3 * 864e5);
}
var tokenGoogleCache2 = { token: null, vence: 0 };
function base64url2(x) {
  return Buffer.from(x).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}
async function tokenGoogle2() {
  if (tokenGoogleCache2.token && Date.now() < tokenGoogleCache2.vence) return tokenGoogleCache2.token;
  const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT || "{}");
  if (!sa.client_email || !sa.private_key) throw new Error("Falta FIREBASE_SERVICE_ACCOUNT en Vercel");
  const ahora = Math.floor(Date.now() / 1e3);
  const cabecera = base64url2(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const datos = base64url2(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: ahora,
    exp: ahora + 3600
  }));
  const firma = crypto3.createSign("RSA-SHA256").update(cabecera + "." + datos).sign(sa.private_key.replace(/\\n/g, "\n"));
  const jwt = cabecera + "." + datos + "." + base64url2(firma);
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=" + jwt
  });
  const d = await r.json();
  if (!r.ok || !d.access_token) throw new Error("Google no acept\xF3 la cuenta de servicio");
  tokenGoogleCache2 = { token: d.access_token, vence: Date.now() + 50 * 6e4 };
  return d.access_token;
}
async function activarPlanPro(uid, hasta, datosSuscripcion, tipoPlan, productos, ocupados) {
  if (!/^[A-Za-z0-9]{10,64}$/.test(String(uid || ''))) throw new Error('La suscripción no trae una cuenta válida')
  const da = productos || ['mx']
  const token = await tokenGoogle2()
  const url = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO_FIREBASE + '/databases/(default)/documents/planes/' + uid
  const actual = await fetch(url, { headers: { Authorization: 'Bearer ' + token } }).then((r) => (r.ok ? r.json() : null))
  const campos = {
    actualizadoPor: { stringValue: 'paypal' },
    actualizado: { timestampValue: new Date().toISOString() },
  }
  let final = null
  for (const q of da) {
    const c = CAMPOS_PRODUCTO[q]
    const anterior = actual && actual.fields && actual.fields[c.hasta] && actual.fields[c.hasta].timestampValue
    const h = anterior && new Date(anterior) > hasta ? new Date(anterior) : hasta
    campos[c.hasta] = { timestampValue: h.toISOString() }
    if (!final) final = h
    // Si otra suscripción vigente ya lleva este producto, no se le quita el lugar
    if (ocupados && ocupados.includes(q)) continue
    campos[c.sus] = { stringValue: datosSuscripcion.id || '' }
    campos[c.estado] = { stringValue: datosSuscripcion.status || '' }
    if (q === 'mx') campos.tipoPlan = { stringValue: tipoPlan || 'pro' }
  }
  const mascara = Object.keys(campos).map((k) => 'updateMask.fieldPaths=' + k).join('&')
  const r = await fetch(url + '?' + mascara, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: campos }),
  })
  if (!r.ok) throw new Error('No se pudo guardar el plan en Firebase (' + r.status + ')')
  return final
}
// Cancela una suscripción en PayPal (si ya estaba cancelada, PayPal responde 422 y no pasa nada)
async function cancelarSuscripcion(id, token, motivo) {
  if (!/^I-[A-Z0-9]+$/.test(String(id || ''))) return
  const r = await fetch(baseApiPaypal() + '/v1/billing/subscriptions/' + encodeURIComponent(id) + '/cancel', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + (token || (await tokenPaypal())), 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason: String(motivo || 'Suscripción repetida').slice(0, 120) }),
  })
  if (!r.ok && r.status !== 422) throw new Error('PayPal no dejó cancelar la suscripción repetida (' + r.status + ')')
}

// Lee planes/{uid} con la cuenta de servicio: hasta cuándo está pagado y qué suscripción tiene guardada
async function leerPlanGuardado(uid) {
  if (!/^[A-Za-z0-9]{10,64}$/.test(String(uid || ''))) return null
  const token = await tokenGoogle2()
  const url = 'https://firestore.googleapis.com/v1/projects/' + PROYECTO_FIREBASE + '/databases/(default)/documents/planes/' + uid
  const d = await fetch(url, { headers: { Authorization: 'Bearer ' + token } }).then((r) => (r.ok ? r.json() : null))
  const f = (d && d.fields) || {}
  return {
    pagadoHasta: (f.pagadoHasta && f.pagadoHasta.timestampValue) || null,
    paypalSuscripcion: (f.paypalSuscripcion && f.paypalSuscripcion.stringValue) || '',
    legalHasta: (f.legalHasta && f.legalHasta.timestampValue) || null,
    legalSuscripcion: (f.legalSuscripcion && f.legalSuscripcion.stringValue) || '',
    email: (f.email && f.email.stringValue) || '',
  }
}

const ESTADOS_VIGENTES = ['ACTIVE', 'APPROVED']
function momentoDe(s) {
  return Date.parse((s && (s.create_time || s.start_time)) || '') || 0
}

// Una cuenta solo puede tener una suscripción. Si aparece otra (pagó dos veces, o cambió de plan),
// se queda la más nueva y la otra se cancela en PayPal para que no le cobren doble.
// Una suspendida (PayPal no pudo cobrarla) siempre se cancela frente a una activa.
async function resolverRepetida(s, token, plan) {
  const guardado = await leerPlanGuardado(s.custom_id)
  if (!guardado) return null
  const da = productosDe(plan)
  const canceladas = []
  const ocupados = []
  const vistas = {}
  for (const q of da) {
    const otraId = guardado[CAMPOS_PRODUCTO[q].sus]
    if (!otraId || otraId === s.id) continue
    if (vistas[otraId]) {
      if (vistas[otraId] === 'queda') ocupados.push(q)
      continue
    }
    vistas[otraId] = 'nada'
    let otra = null
    try {
      otra = await leerSuscripcion(otraId, token)
    } catch (e) {
      continue
    }
    if (!otra || otra.custom_id !== s.custom_id) continue
    const suspendida = otra.status === 'SUSPENDED'
    const vigente = ESTADOS_VIGENTES.indexOf(otra.status) !== -1
    if (!suspendida && !vigente) continue
    const planOtra = planesConfigurados().find((p) => p.id === otra.plan_id)
    const daOtra = planOtra ? productosDe(planOtra) : [q]
    const iguales = daOtra.length === da.length && da.every((x) => daOtra.includes(x))
    const laCubre = daOtra.every((x) => da.includes(x)) && !(planOtra && planOtra.tipo === 'contador')
    if (iguales || laCubre) {
      if (suspendida || momentoDe(s) >= momentoDe(otra)) {
        await cancelarSuscripcion(otra.id, token, 'Reemplazada por una suscripción nueva de la misma cuenta')
        canceladas.push(otra.id)
        continue
      }
      if (iguales) {
        await cancelarSuscripcion(s.id, token, 'Repetida: la cuenta ya tiene una suscripción más nueva')
        return { cancelarEsta: true, vigente: otra.id }
      }
    }
    if (vigente) {
      vistas[otraId] = 'queda'
      ocupados.push(q)
    }
  }
  return canceladas.length || ocupados.length ? { cancelada: canceladas[0] || null, canceladas, ocupados } : null
}

// Lo que necesita la página de pago antes de mostrar los botones: ¿esta cuenta ya paga?
async function estadoDeCuenta(uid, app) {
  if (!/^[A-Za-z0-9]{10,64}$/.test(String(uid || ''))) throw new Error('Cuenta inválida')
  const c = CAMPOS_PRODUCTO[app === 'legal' ? 'legal' : 'mx']
  const g = await leerPlanGuardado(uid)
  if (g && g[c.hasta] && new Date(g[c.hasta]).getFullYear() >= 2999) return { activa: false, siempre: true }
  if (!g || !g[c.sus]) return { activa: false }
  let s = null
  try {
    s = await leerSuscripcion(g[c.sus])
  } catch (e) {
    return { activa: false }
  }
  if (s.custom_id !== uid) return { activa: false }
  const plan = planesConfigurados().find((p) => p.id === s.plan_id)
  const base = { plan: plan ? plan.clave : '', nombre: plan ? plan.nombre : '', proximoCobro: (s.billing_info && s.billing_info.next_billing_time) || null }
  if (ESTADOS_VIGENTES.indexOf(s.status) !== -1) return Object.assign({ activa: true }, base)
  if (s.status === 'SUSPENDED') return Object.assign({ activa: false, suspendida: true }, base)
  return { activa: false }
}

async function procesarSuscripcion(id) {
  const token = await tokenPaypal()
  const s = await leerSuscripcion(id, token)
  const plan = planesConfigurados().find((p) => p.id === s.plan_id)
  if (!plan) throw new Error('Esa suscripción no es de un plan de Matriz Contable')
  if (s.status !== 'ACTIVE') return { activo: false, estado: s.status }
  const hasta = pagadoHastaDeSuscripcion(s)
  if (!hasta) return { activo: false, estado: 'SIN_FECHA' }
  const repetida = await resolverRepetida(s, token, plan)
  if (repetida && repetida.cancelarEsta) return { activo: false, estado: 'REPETIDA_CANCELADA', vigente: repetida.vigente }
  const final = await activarPlanPro(s.custom_id, hasta, s, plan.tipo, productosDe(plan), repetida && repetida.ocupados)
  return { activo: true, hasta: final.toISOString(), uid: s.custom_id, plan: plan.clave, tipo: plan.tipo, canceladaAnterior: (repetida && repetida.cancelada) || null }
}

// api/paypal-config.js
function handler7(req, res) {
  ponerCors(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).json({
    clientId: process.env.PAYPAL_CLIENT_ID || "",
    planId: process.env.PAYPAL_PLAN_ID || "",
    planes: planesDeApp(String(req.query && req.query.app || "")).map((p) => ({ clave: p.clave, id: p.id, tipo: p.tipo, nombre: p.nombre, precio: p.precio, periodo: p.periodo, nota: p.nota })),
    entorno: process.env.PAYPAL_ENTORNO === "sandbox" ? "sandbox" : "live"
  });
}

// api/paypal-suscripcion.js
async function handler8(req, res) {
  ponerCors(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "Us\xE1 POST" });
    return;
  }
  try {
    const { subscriptionID } = leerCuerpo(req);
    let r = await procesarSuscripcion(subscriptionID);
    for (let i = 0; i < 3 && !r.activo && r.estado === "APPROVED"; i++) {
      await new Promise((ok) => setTimeout(ok, 2500));
      r = await procesarSuscripcion(subscriptionID);
    }
    res.status(200).json(r);
  } catch (err) {
    res.status(400).json({ error: String(err && err.message || err) });
  }
}

// api/paypal-estado.js
async function handlerEstado(req, res) {
  ponerCors(res);
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  try {
    const uid = String(req.query && req.query.uid || "");
    res.status(200).json(await estadoDeCuenta(uid, String(req.query && req.query.app || "")));
  } catch (err) {
    res.status(400).json({ error: String(err && err.message || err) });
  }
}

// api/revisar-pendientes.js
var CERTIFICADOS_WORKER_URL3 = (process.env.CERTIFICADOS_WORKER_URL || "https://matriz-certificados.kacn1z.workers.dev").trim().replace(/\/+$/, "");
async function leerJsonSeguro2(respuesta) {
  const texto = await respuesta.text();
  try {
    return JSON.parse(texto);
  } catch {
    return { error: "Respuesta no v\xE1lida (" + respuesta.status + "): " + texto.slice(0, 200) };
  }
}
function limpiarMensajeHacienda2(texto) {
  if (!texto) return texto;
  return String(texto).replace(/&#13;/g, "\n").replace(/&#10;/g, "\n").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+\n/g, "\n").replace(/\n{2,}/g, "\n").trim();
}
async function obtenerAccessToken2(entorno, usuario, password) {
  const realm = entorno === "production" ? "rut" : "rut-stag";
  const clientId = entorno === "production" ? "api-prod" : "api-stag";
  const cuerpo = new URLSearchParams({ grant_type: "password", client_id: clientId, username: usuario, password });
  const respuesta = await fetch(
    "https://idp.comprobanteselectronicos.go.cr/auth/realms/" + realm + "/protocol/openid-connect/token",
    { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: cuerpo.toString() }
  );
  if (!respuesta.ok) throw new Error("No se pudo autenticar con Hacienda (status " + respuesta.status + ")");
  const datos = await respuesta.json();
  return datos.access_token;
}
function cedulaDeClave2(clave) {
  const d = String(clave || "").replace(/[^0-9]/g, "");
  return d.length === 50 ? d.substr(9, 12) : "";
}
async function handler9(req, res) {
  if (req.method !== "POST" && req.method !== "GET") {
    res.status(405).json({ error: "M\xE9todo no permitido." });
    return;
  }
  if (!process.env.CRON_SECRET) {
    res.status(500).json({ error: "Falta configurar CRON_SECRET en Vercel." });
    return;
  }
  const secretoRecibido = req.headers["x-cron-secret"] || req.query.secreto;
  if (secretoRecibido !== process.env.CRON_SECRET) {
    res.status(403).json({ error: "No autorizado." });
    return;
  }
  const resultado = { revisadas: 0, resueltas: 0, errores: [] };
  try {
    const respPendientes = await fetch(CERTIFICADOS_WORKER_URL3 + "/listar-pendientes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secreto: process.env.FIRMA_SERVICE_SECRET })
    });
    const datosPendientes = await leerJsonSeguro2(respPendientes);
    if (!respPendientes.ok) {
      res.status(502).json({ error: "No se pudo listar pendientes: " + (datosPendientes.error || "error desconocido") });
      return;
    }
    const pendientes = datosPendientes.pendientes || [];
    for (const item of pendientes) {
      resultado.revisadas++;
      try {
        const respCert = await fetch(CERTIFICADOS_WORKER_URL3 + "/obtener-certificado-firma", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uid: item.negocioId, secreto: process.env.FIRMA_SERVICE_SECRET, cedulaEmisor: cedulaDeClave2(item.clave) || void 0 })
        });
        const datosCert = await leerJsonSeguro2(respCert);
        if (!respCert.ok || !datosCert.usuarioHacienda) {
          resultado.errores.push(item.clave + ": sin certificado disponible");
          continue;
        }
        const entorno = datosCert.ambiente === "production" ? "production" : "sandbox";
        const baseUrl = entorno === "production" ? "https://api.comprobanteselectronicos.go.cr/recepcion/v1" : "https://api.comprobanteselectronicos.go.cr/recepcion-sandbox/v1";
        const token = await obtenerAccessToken2(entorno, datosCert.usuarioHacienda, datosCert.passwordHacienda);
        const consultaRes = await fetch(baseUrl + "/recepcion/" + item.clave, {
          headers: { Authorization: "Bearer " + token }
        });
        if (!consultaRes.ok) {
          resultado.errores.push(item.clave + ": Hacienda respondi\xF3 " + consultaRes.status);
          continue;
        }
        const estadoHacienda = await consultaRes.json();
        const indEstado = estadoHacienda["ind-estado"];
        if (indEstado !== "aceptado" && indEstado !== "rechazado") {
          continue;
        }
        let motivoRechazo = null;
        if (indEstado === "rechazado" && estadoHacienda["respuesta-xml"]) {
          try {
            const xmlRespuesta = Buffer.from(estadoHacienda["respuesta-xml"], "base64").toString("utf-8");
            const coincidencia = xmlRespuesta.match(/<DetalleMensaje>([^<]*)<\/DetalleMensaje>/i);
            if (coincidencia) motivoRechazo = limpiarMensajeHacienda2(coincidencia[1]);
          } catch {
          }
        }
        await fetch(CERTIFICADOS_WORKER_URL3 + "/actualizar-historial-y-notificar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            secreto: process.env.FIRMA_SERVICE_SECRET,
            clave: item.clave,
            negocioId: item.negocioId,
            estado: indEstado,
            motivoRechazo
          })
        });
        resultado.resueltas++;
      } catch (err) {
        resultado.errores.push(item.clave + ": " + err.message);
      }
    }
    res.status(200).json(resultado);
  } catch (err) {
    console.error("Error en revisar-pendientes:", err);
    res.status(500).json({ error: "No se pudo completar la revisi\xF3n: " + (err && err.message ? err.message : String(err)) });
  }
}

// api/sibo-chat.js
async function handler10(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ error: "M\xE9todo no permitido, us\xE1 POST." });
    return;
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "Falta configurar ANTHROPIC_API_KEY en Vercel." });
    return;
  }
  const { message, history, sheetContext } = req.body || {};
  if (!message || typeof message !== "string") {
    res.status(400).json({ error: 'Falta "message" en el body.' });
    return;
  }
  const pastMessages = (Array.isArray(history) ? history : []).slice(-10).map((h) => ({ role: h.user ? "user" : "assistant", content: String(h.texto || "") }));
  const pregunta = String(message).slice(0, 16e3);
  const userContent = sheetContext ? "Contexto del libro (resumen de las hojas y la celda seleccionada):\n" + String(sheetContext).slice(0, 12e3) + "\n\nPregunta del usuario: " + pregunta : pregunta;
  pastMessages.push({ role: "user", content: userContent });
  try {
    const apiRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 500,
        system: 'Sos Sib\xF6, el asistente contable de la app Matriz Contable CR (Costa Rica). Respond\xE9 siempre en espa\xF1ol costarricense, de forma breve, clara y pr\xE1ctica. Tu especialidad es contabilidad, IVA (13%), CCSS, planillas, facturaci\xF3n electr\xF3nica 4.3, aguinaldo, cesant\xEDa, preaviso, renta del trabajo, y el uso de las f\xF3rmulas y plantillas de esta hoja de c\xE1lculo. Si te preguntan algo totalmente fuera de ese tema, respond\xE9 brevemente igual pero redirig\xED con amabilidad hacia temas contables. Si el mensaje incluye un "Contexto de la hoja activa", \xFAsalo para responder preguntas concretas sobre los datos (por ejemplo cu\xE1nto suma una columna, o qu\xE9 celda tiene un valor). Cuando sugieras una f\xF3rmula para que el usuario la use, escribila siempre completa y sola en su propia l\xEDnea empezando con "=", por ejemplo: =SUMA(A1:A10) \u2014 as\xED la app puede detectarla y ofrecer insertarla directo en la celda seleccionada.',
        messages: pastMessages
      })
    });
    const data = await apiRes.json();
    if (data.error) {
      res.status(502).json({ error: data.error.message || "Error de la API de Anthropic." });
      return;
    }
    const text = (data.content || []).map((b) => b.text || "").join("");
    res.status(200).json({ text: text || "(sin respuesta)" });
  } catch (err) {
    res.status(502).json({ error: "No se pudo contactar a la API de Anthropic.", detail: String(err) });
  }
}

// api/webproxy.js
var ALLOWED_HOSTS = [
  "api.hacienda.go.cr",
  "www.bccr.fi.cr",
  "gee.bccr.fi.cr",
  "api.exchangerate-api.com",
  "restcountries.com"
];
function isAllowed(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== "https:") return false;
    return ALLOWED_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith("." + h));
  } catch (e) {
    return false;
  }
}
async function handler11(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  const targetUrl = req.query.url;
  if (!targetUrl || typeof targetUrl !== "string") {
    res.status(400).json({ error: "Falta el par\xE1metro ?url=" });
    return;
  }
  if (!isAllowed(targetUrl)) {
    res.status(403).json({
      error: "Dominio no permitido. Agregalo a ALLOWED_HOSTS en api/webproxy.js.",
      host: (() => {
        try {
          return new URL(targetUrl).hostname;
        } catch (e) {
          return null;
        }
      })()
    });
    return;
  }
  try {
    const response = await fetch(targetUrl, {
      headers: { "User-Agent": "MatrizContableCR/1.0" }
    });
    const text = await response.text();
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.status(response.status).send(text);
  } catch (err) {
    res.status(502).json({ error: "No se pudo obtener el recurso.", detail: String(err) });
  }
}

// api/base-datos.js
import dns from "node:dns/promises";
import net from "node:net";
import pg from "pg";
import mysql from "mysql2/promise";
import mssql from "mssql";
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1114, (v) => v);
var MAX_BYTES = 35e5;
var MAX_FILAS_PAGINA = 5e4;
var TIEMPO_MS = 25e3;
function responder(res, codigo, obj) {
  res.statusCode = codigo;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(obj));
}
async function leerCuerpo2(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch (e) {
      return {};
    }
  }
  const partes = [];
  for await (const p of req) partes.push(p);
  try {
    return JSON.parse(Buffer.concat(partes).toString("utf8") || "{}");
  } catch (e) {
    return {};
  }
}
async function verificarUsuario(idToken) {
  if (!idToken) return null;
  const key = process.env.FIREBASE_API_KEY;
  if (!key) throw new Error("Falta FIREBASE_API_KEY en Vercel");
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + key, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken })
  });
  if (!r.ok) return null;
  const d = await r.json();
  const u = d.users && d.users[0];
  return u ? { uid: u.localId, email: String(u.email || "").toLowerCase() } : null;
}
function conexionesGuardadas() {
  try {
    return JSON.parse(process.env.BD_CONEXIONES || "{}") || {};
  } catch (e) {
    return {};
  }
}
function puedeUsar(cx, usuario) {
  const lista = Array.isArray(cx.usuarios) ? cx.usuarios.map((x) => String(x).toLowerCase()) : [];
  return lista.includes("*") || usuario.email && lista.includes(usuario.email);
}
function ipPrivada(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && b === 168 || a === 100 && b >= 64 && b <= 127 || a >= 224;
  }
  const x = ip.toLowerCase();
  return x === "::1" || x === "::" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe80") || x.startsWith("::ffff:127.") || x.startsWith("::ffff:10.") || x.startsWith("::ffff:192.168.");
}
async function revisarHost(host) {
  const h = String(host || "").trim();
  if (!h || /[\s/\\]/.test(h)) throw new Error("El servidor no es v\xE1lido.");
  const ips = net.isIP(h) ? [{ address: h }] : await dns.lookup(h, { all: true }).catch(() => {
    throw new Error('No se encontr\xF3 el servidor "' + h + '".');
  });
  if (!ips.length || ips.some((i) => ipPrivada(i.address))) throw new Error("Ese servidor es una direcci\xF3n interna; el puente solo se conecta a servidores accesibles desde internet.");
}
function sqlSoloLectura(sql) {
  let s = String(sql || "");
  const sinTextos = s.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, " ").replace(/'(?:[^']|'')*'/g, "''").replace(/"(?:[^"]|"")*"/g, '""').replace(/\[[^\]]*\]/g, "[]").replace(/`[^`]*`/g, "``");
  const limpio = sinTextos.trim().replace(/;\s*$/, "");
  if (!limpio) throw new Error("La consulta est\xE1 vac\xEDa.");
  if (limpio.includes(";")) throw new Error("Solo se permite una instrucci\xF3n a la vez.");
  if (!/^(select|with)\b/i.test(limpio)) throw new Error("Solo se permiten consultas de lectura (SELECT).");
  const prohibidas = /\b(insert|update|delete|merge|drop|alter|create|truncate|grant|revoke|exec|execute|call|into|rename|lock|set|use|declare|copy|vacuum|attach|load|handler|kill|shutdown|backup|restore|openrowset|opendatasource|bulk|pg_sleep|sleep|benchmark|waitfor|xp_\w+|sp_\w+|dblink\w*|lo_\w+|pg_read\w*|pg_write\w*|load_file|outfile|dumpfile)\b/i;
  const m = prohibidas.exec(limpio);
  if (m) throw new Error('La consulta usa "' + m[1].toUpperCase() + '", que no se permite (el puente es solo de lectura).');
  return s.trim().replace(/;\s*$/, "");
}
function valorJson(v) {
  if (v === null || v === void 0) return null;
  if (v instanceof Date) return isNaN(v) ? null : v.toISOString();
  if (typeof v === "bigint") return v.toString();
  if (Buffer.isBuffer(v)) return "0x" + v.toString("hex").slice(0, 200);
  if (typeof v === "object") return JSON.stringify(v);
  return v;
}
async function abrir(cx) {
  const tipo = String(cx.tipo || "").toLowerCase();
  const puerto = Number(cx.puerto) || void 0;
  if (tipo === "postgres" || tipo === "postgresql") {
    const c = new pg.Client({ host: cx.host, port: puerto || 5432, database: cx.base, user: cx.usuario, password: cx.clave, ssl: cx.ssl ? { rejectUnauthorized: false } : false, connectionTimeoutMillis: 1e4, statement_timeout: TIEMPO_MS, query_timeout: TIEMPO_MS + 2e3, application_name: "MatrizContable" });
    await c.connect();
    return {
      tipo: "postgres",
      async correr(sql, desde) {
        await c.query("BEGIN READ ONLY");
        try {
          const r = await c.query({ text: "SELECT * FROM (" + sql + ") AS _mc LIMIT " + (MAX_FILAS_PAGINA + 1) + " OFFSET " + desde, rowMode: "array" });
          return { columnas: r.fields.map((f) => f.name), filas: r.rows, base: desde };
        } finally {
          await c.query("ROLLBACK").catch(() => {
          });
        }
      },
      tablas: "SELECT table_schema AS esquema, table_name AS tabla, table_type AS tipo FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema') ORDER BY 1,2",
      columnas: (t) => ({ sql: "SELECT column_name AS columna, data_type AS tipo FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position", p: t }),
      async meta(q) {
        const r = await c.query(q.sql || q, q.p || []);
        return { columnas: r.fields.map((f) => f.name), filas: r.rows.map((o) => r.fields.map((f) => o[f.name])) };
      },
      cerrar: () => c.end().catch(() => {
      })
    };
  }
  if (tipo === "mysql" || tipo === "mariadb") {
    const c = await mysql.createConnection({ host: cx.host, port: puerto || 3306, database: cx.base, user: cx.usuario, password: cx.clave, ssl: cx.ssl ? { rejectUnauthorized: false } : void 0, connectTimeout: 1e4, dateStrings: true, charset: "utf8mb4", supportBigNumbers: true, bigNumberStrings: true, multipleStatements: false });
    return {
      tipo: "mysql",
      async correr(sql, desde) {
        await c.query("START TRANSACTION READ ONLY");
        try {
          const [filas, campos] = await c.query({ sql: "SELECT * FROM (" + sql + ") AS _mc LIMIT " + (MAX_FILAS_PAGINA + 1) + " OFFSET " + desde, rowsAsArray: true, timeout: TIEMPO_MS });
          return { columnas: (campos || []).map((f) => f.name), filas, base: desde };
        } finally {
          await c.query("ROLLBACK").catch(() => {
          });
        }
      },
      tablas: "SELECT table_schema AS esquema, table_name AS tabla, table_type AS tipo FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY 2",
      columnas: (t) => ({ sql: "SELECT column_name AS columna, column_type AS tipo FROM information_schema.columns WHERE table_schema = ? AND table_name = ? ORDER BY ordinal_position", p: t }),
      async meta(q) {
        const [filas, campos] = await c.query({ sql: q.sql || q, values: q.p || [], rowsAsArray: true });
        return { columnas: campos.map((f) => f.name), filas };
      },
      cerrar: () => c.end().catch(() => {
      })
    };
  }
  if (tipo === "sqlserver" || tipo === "mssql") {
    const pool = await new mssql.ConnectionPool({ server: cx.host, port: puerto || 1433, database: cx.base, user: cx.usuario, password: cx.clave, connectionTimeout: 1e4, requestTimeout: TIEMPO_MS, options: { encrypt: !!cx.ssl, trustServerCertificate: true, appName: "MatrizContable", readOnlyIntent: true }, pool: { max: 1, min: 0 } }).connect();
    return {
      tipo: "sqlserver",
      async correr(sql, desde) {
        const rq = pool.request();
        rq.arrayRowMode = true;
        const r = await rq.query(sql);
        const cols = r.columns && r.columns[0] ? r.columns[0].map((c) => c.name) : Object.keys(r.recordset && r.recordset.columns || {});
        return { columnas: cols, filas: r.recordset || [], base: 0 };
      },
      tablas: "SELECT TABLE_SCHEMA AS esquema, TABLE_NAME AS tabla, TABLE_TYPE AS tipo FROM INFORMATION_SCHEMA.TABLES ORDER BY 1,2",
      columnas: (t) => ({ sql: "SELECT COLUMN_NAME AS columna, DATA_TYPE AS tipo FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = @p0 AND TABLE_NAME = @p1 ORDER BY ORDINAL_POSITION", p: t }),
      async meta(q) {
        const rq = pool.request();
        (q.p || []).forEach((v, i) => rq.input("p" + i, v));
        const r = await rq.query(q.sql || q);
        const cols = Object.keys(r.recordset && r.recordset.columns || {});
        return { columnas: cols, filas: (r.recordset || []).map((o) => cols.map((k) => o[k])) };
      },
      cerrar: () => pool.close().catch(() => {
      })
    };
  }
  throw new Error("Tipo de base de datos no soportado: us\xE1 postgres, mysql o sqlserver.");
}
function pagina(resultado, desde) {
  const filas = resultado.filas || [], base = resultado.base || 0;
  const salida = [];
  let bytes = 200 + JSON.stringify(resultado.columnas).length;
  for (let i = desde - base; i < filas.length && salida.length < MAX_FILAS_PAGINA; i++) {
    const f = filas[i].map(valorJson);
    bytes += JSON.stringify(f).length + 1;
    if (bytes > MAX_BYTES && salida.length) break;
    salida.push(f);
  }
  const fin = desde + salida.length;
  return { columnas: resultado.columnas, filas: salida, desde, siguiente: fin < base + filas.length ? fin : null };
}
async function handler12(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method !== "POST") return responder(res, 405, { error: "Us\xE1 POST." });
  const t0 = Date.now();
  let con = null;
  try {
    const b = await leerCuerpo2(req);
    const usuario = await verificarUsuario(b.idToken);
    if (!usuario) return responder(res, 401, { error: "Ten\xE9s que iniciar sesi\xF3n en Matriz Contable para usar bases de datos." });
    const guardadas = conexionesGuardadas();
    if (b.accion === "conexiones") {
      const lista = Object.keys(guardadas).filter((k) => puedeUsar(guardadas[k], usuario)).map((k) => ({ alias: k, tipo: guardadas[k].tipo, base: guardadas[k].base || "" }));
      return responder(res, 200, { conexiones: lista, directa: process.env.BD_PERMITIR_DIRECTA !== "0" });
    }
    let cx;
    if (b.alias) {
      cx = guardadas[b.alias];
      if (!cx || !puedeUsar(cx, usuario)) return responder(res, 403, { error: 'La conexi\xF3n "' + b.alias + '" no existe o no est\xE1 habilitada para ' + (usuario.email || "este usuario") + "." });
    } else {
      if (process.env.BD_PERMITIR_DIRECTA === "0") return responder(res, 403, { error: "Las conexiones directas est\xE1n apagadas en el servidor." });
      cx = b.conexion || {};
      if (!cx.host || !cx.usuario) return responder(res, 400, { error: "Faltan el servidor o el usuario de la base." });
    }
    await revisarHost(cx.host);
    con = await abrir(cx);
    if (b.accion === "probar") {
      await con.meta("SELECT 1 AS ok");
      return responder(res, 200, { ok: true, tipo: con.tipo, ms: Date.now() - t0 });
    }
    if (b.accion === "tablas") {
      const r = await con.meta(con.tablas);
      return responder(res, 200, Object.assign({ ms: Date.now() - t0 }, r));
    }
    if (b.accion === "columnas") {
      const p = String(b.tabla || "").split(".");
      const q = con.columnas(p.length > 1 ? [p[0], p.slice(1).join(".")] : [con.tipo === "sqlserver" ? "dbo" : con.tipo === "postgres" ? "public" : cx.base, p[0]]);
      const r = await con.meta(q);
      return responder(res, 200, Object.assign({ ms: Date.now() - t0 }, r));
    }
    if (b.accion === "consulta") {
      const sql = sqlSoloLectura(b.sql);
      const desde = Math.max(0, Number(b.desde) || 0);
      const r = await con.correr(sql, desde);
      return responder(res, 200, Object.assign(pagina(r, desde), { ms: Date.now() - t0 }));
    }
    return responder(res, 400, { error: "Acci\xF3n desconocida." });
  } catch (e) {
    const msg = String(e && e.message || e);
    return responder(res, 400, { error: msg.replace(/password[^,;]*/gi, "clave ***").slice(0, 500) });
  } finally {
    if (con) await con.cerrar();
  }
}

// entry.js
var RUTAS = {
  "avisos-vencimientos": handler,
  "consultar-estado": handler2,
  "drive-config": handler3,
  "enviar-aviso": handler4,
  "enviar-correo-factura": handler5,
  "notificar-cambio": handler6,
  "paypal-config": handler7,
  "paypal-suscripcion": handler8,
  "paypal-estado": handlerEstado,
  "revisar-pendientes": handler9,
  "sibo-chat": handler10,
  "webproxy": handler11,
  "base-datos": handler12
};
async function handler13(req, res) {
  const q = req.query || {};
  let ruta = String(q.__ruta || "");
  if (!ruta) {
    const m = /\/api\/([a-z0-9-]+)/.exec(String(req.url || ""));
    if (m && m[1] !== "servicios") ruta = m[1];
  }
  const fn = RUTAS[ruta];
  if (!fn) {
    res.statusCode = 404;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ error: "Ruta no encontrada", ruta, disponibles: Object.keys(RUTAS) }));
    return;
  }
  if (req.query) delete req.query.__ruta;
  return fn(req, res);
}
export {
  handler13 as default
};
