// TEXTO() con los formatos de número de Excel: científica, fracciones, escala con comas, colores,
// moneda [$₡-140A], contabilidad _( * ), plantillas 0000-0000, General, condiciones y fechas.
// Cada caso es [valor, formato, lo que muestra Excel en Costa Rica] (miles con espacio, decimales con coma).
// También: comillas dobles dentro de un texto ("a""b" es a"b).
const { chromium } = require('playwright');
const path = require('path');
const HTML = process.env.HTML || path.resolve(__dirname, '../../assets/hoja-matriz-contable.html');
let fallos = 0;
function ver(nombre, ok, info) { if (!ok) fallos++; console.log((ok ? 'OK    ' : 'FALLA ') + nombre + (ok ? '' : '  → ' + JSON.stringify(info))); }
const sp = (t) => String(t == null ? '' : t).replace(/[\u00a0\u202f]/g, ' ');
const CASOS = [
  [1234.5,"#,##0.00","1 234,50"],
  [0.256,"0%","26%"],
  [0.0525,"0.00%","5,25%"],
  [1234.5,"0.00E+00","1,23E+03"],
  [0.000123,"0.0E+0","1,2E-4"],
  [123456,"##0.0E+0","123,5E+3"],
  [-1234.5,"0.00E+00","-1,23E+03"],
  [0.75,"# ?/?"," 3/4"],
  [1.75,"# ?/?","1 3/4"],
  [2.5,"?/?","5/2"],
  [0.125,"# ?/8"," 1/8"],
  [0.3333,"# ??/??","  1/3 "],
  [3,"# ?/?","3    "],
  [-1.25,"# ?/?","-1 1/4"],
  [1234567,"#,##0,","1 235"],
  [1234567,"#,##0.0,,","1,2"],
  [1234567890,"[>=1000000]#,##0.0,,\"M\";#,##0","1 234,6M"],
  [500,"[>=1000000]#,##0.0,,\"M\";#,##0","500"],
  [1500,"[<1000]0;[<1000000]0.0,\"K\";0.0,,\"M\"","1,5K"],
  [1500000,"[<1000]0;[<1000000]0.0,\"K\";0.0,,\"M\"","1,5M"],
  [999,"[<1000]0;[<1000000]0.0,\"K\";0.0,,\"M\"","999"],
  [-5,"[Red]0.00;[Blue]-0.00","-5,00"],
  [5,"[Rojo]0.00","5,00"],
  [0,"0.00;-0.00;\"cero\"","cero"],
  [-3,"0;0;0","3"],
  ["texto","0;0;0;\"[\" @ \"]\"","[ texto ]"],
  ["abc","0.00","abc"],
  [5,"0;-0;;@","5"],
  [0,"0;-0;;@",""],
  [12,"00000","00012"],
  [12.3,"000.000","012,300"],
  [5,"\"Total: \"0","Total: 5"],
  [5,"0 \"unid.\"","5 unid."],
  [5,"\\$0","$5"],
  [1234.5,"#,##0.00 ₡","1 234,50 ₡"],
  [1234.5,"[$₡-140A]#,##0.00","₡1 234,50"],
  [1234.5,"[$USD] #,##0.00","USD 1 234,50"],
  [1234.5,"_(* #,##0.00_)"," 1 234,50 "],
  [1234.5,"_-* #,##0.00_-"," 1 234,50 "],
  [1.5,"[h]:mm","36:00"],
  [1.5,"[mm]:ss","2160:00"],
  [0.5,"h:mm AM/PM","12:00 PM"],
  [0.75,"h:mm AM/PM","6:00 PM"],
  [0.0416666667,"h:mm:ss","1:00:00"],
  [1.5,"[h] \"horas\"","36 horas"],
  [46000,"dddd","martes"],
  [46000,"mmm-yy","dic-25"],
  [46000,"mmmmm","D"],
  [46000,"dd \"de\" mmmm \"de\" yyyy","09 de diciembre de 2025"],
  [46000,"d/m/yy","9/12/25"],
  [46000.75,"dd/mm/yyyy hh:mm","09/12/2025 18:00"],
  [46000,"aaaa-mm-dd","2025-12-09"],
  [46000,"[$-140A]dddd","martes"],
  [46000,"d \"de\" mmmm","9 de diciembre"],
  [3.14159,"0.00","3,14"],
  [3.14159,"#.##","3,14"],
  [3,"#.##","3,"],
  [0.5,"#.##",",5"],
  [0,"#",""],
  [0,"0","0"],
  [-0.4,"0","-0"],
  [1234.5,"#,##0","1 235"],
  [1234,"0000-00","0012-34"],
  [88001234,"0000-0000","8800-1234"],
  [123456789,"0-0000-0000","1-2345-6789"],
  [1234.5,"0.00 \"colones\"","1234,50 colones"],
  [1234.5678,"#,##0.0#","1 234,57"],
  [1234.5,"#,##0.0#","1 234,5"],
  [1234.5,"General","1234,5"],
  [25,"0\" años\"","25 años"],
  [0.5,"0.0 %","50,0 %"],
  [1234.5,"#,##0.00;[Red]-#,##0.00","1 234,50"],
  [-1234.5,"#,##0.00;[Red]-#,##0.00","-1 234,50"],
  [-1234.5,"#,##0.00;(#,##0.00)","(1 234,50)"],
  [0,"#,##0.00;(#,##0.00);\"-\"","-"],
  [1000000000000000,"0","1000000000000000"],
  [123.456,"0.0?","123,46"],
  [0.1234,"0.0%","12,3%"],
  [1234567.891,"#,##0","1 234 568"],
  [1234.567,"$#,##0.00","$1 234,57"],
  [100000000000000000000,"0","100000000000000000000"],
  [-0.005,"#,##0.00","-0,01"],
  [42,"00000","00042"],
  [5551234567,"(###) ###-####","(555) 123-4567"],
  [1234.567,"#.##0,00","1 234,57"],
  [1234.56,"0,0","1234,6"],
  [-1234.567,"#,##0.00;(#,##0.00)","(1 234,57)"],
  [0,"#,##0.00;(#,##0.00);\"-\"","-"],
  [1234.5,"#,##0.00 \"€\"","1 234,50 €"],
  [0.5,"0%","50%"],
  [12,"0\" kg\"","12 kg"],
  [1.5,"0.00x","1,50x"],
  [-3,"0;0","3"],
  [45000,"dd/mm/yyyy","15/03/2023"],
  [1.25,"[h]:mm","30:00"],
  [1234567,"0.00E+00","1,23E+06"],
  [0.000001234,"General","1,234E-06"],
  [123456789012,"General","1,23457E+11"],
  [0.3333333333333333,"General","0,333333333"],
  [0,"General","0"],
  [-1234.5,"General","-1234,5"]
];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
  const page = await b.newPage(); page.on('dialog', d => d.accept());
  const errores = []; page.on('pageerror', e => errores.push(e.message));
  await page.route(/^https?:/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('kcn_onboarding_visto', '1'); } catch (e) {} });
  await page.goto('file://' + HTML);
  await page.waitForFunction(() => typeof buildTable === 'function' && document.getElementById('cell_A1'), null, { timeout: 60000 });
  const r = await page.evaluate((casos) => {
    const d = sheetData[activeSheet];
    return casos.map(([v, f], i) => {
      d['A' + (i + 1)] = v; d['B' + (i + 1)] = '=TEXTO(A' + (i + 1) + ';"' + f.replace(/"/g, '""') + '")';
      try { return String(computeValue('B' + (i + 1))); } catch (e) { return 'EXC ' + e; }
    });
  }, CASOS);
  CASOS.forEach(([v, f, esp], i) => ver('TEXTO(' + v + '; "' + f + '") = "' + esp + '"', sp(r[i]) === esp, { real: r[i] }));
  // Comillas dobles dentro de un texto
  const q = await page.evaluate(() => {
    const d = sheetData[activeSheet];
    d.D1 = '=LARGO("a""b")'; d.D2 = '="di ""hola"""'; d.D3 = 5; d.D4 = '=TEXTO(D3;"0 ""unid.""")';
    return [computeValue('D1'), computeValue('D2'), computeValue('D4')].map(String);
  });
  ver('LARGO("a""b") = 3', q[0] === '3', q);
  ver('="di ""hola""" = di "hola"', q[1] === 'di "hola"', q);
  ver('TEXTO(5;"0 ""unid.""") = 5 unid.', q[2] === '5 unid.', q);
  ver('sin errores de página', errores.length === 0, errores);
  console.log('FALLOS ' + fallos);
  await b.close();
  process.exit(fallos ? 1 : 0);
})();
