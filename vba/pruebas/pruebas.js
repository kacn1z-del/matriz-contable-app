// Pruebas del motor VBA:  node vba/pruebas/pruebas.js
const M = require('../motor-vba.js');
const crearHost = require('./host-memoria.js');
let ok = 0, mal = 0;
const soloEsta = process.argv[2];
async function caso(nombre, codigo, esperado, opciones) {
  if (soloEsta && nombre.indexOf(soloEsta) === -1) return;
  opciones = opciones || {};
  const host = crearHost(opciones.hojas);
  if (opciones.preparar) opciones.preparar(host);
  let error = null;
  try {
    const p = M.crearProyecto({ host, modulos: [{ nombre: 'Module1', tipo: 'modulo', codigo }].concat(opciones.otros || []), codigosHoja: opciones.codigos });
    if (p.errores.length) throw new Error('Sintaxis: ' + p.errores.map(e => e.mensaje).join('; '));
    if (opciones.funcion) host.salida.push(String(M.valores.aTexto(p.llamarFuncion(opciones.funcion, opciones.args || []))));
    else await p.ejecutar(opciones.macro || 'Prueba', opciones.llamador ? { llamador: opciones.llamador } : undefined);
  } catch (e) { error = e; }
  let obtenido = host.salida.join('|');
  if (opciones.verificar) { try { obtenido = opciones.verificar(host, error); error = null; } catch (e) { error = e; } }
  if (opciones.error) { obtenido = error ? 'ERROR ' + (error.numero !== undefined ? error.numero : '') : 'sin error'; error = null; }
  if (!error && obtenido === esperado) { ok++; return; }
  mal++;
  console.log('✗ ' + nombre + '\n   esperado: ' + JSON.stringify(esperado) + '\n   obtenido: ' + JSON.stringify(obtenido) + (error ? '\n   error: ' + (error.stack || error.message) : ''));
}
// Formas y controles en memoria (lo mínimo que pide el motor para Shapes/CheckBoxes/ChartObjects)
function conFormas(h) {
  const objs = [
    { ref: 'g:1', nombre: 'Rectangle 1', clase: 'forma', forma: 'rect', left: 10, top: 20, width: 100, height: 40, visible: true, texto: 'Hola', relleno: '#4472c4', linea: '#2f528f', tipoMso: 1, autoShape: 1, macro: 'Prueba', tam: 11 },
    { ref: 'g:2', nombre: 'Chart 2', clase: 'grafico', forma: '', left: 200, top: 0, width: 300, height: 200, visible: true, texto: '', titulo: 'Ventas', tipoGrafico: 'bar', tipoMso: 3, autoShape: -2 },
    { ref: 'c:B2', nombre: 'Check Box 3', clase: 'control', ctl: 'checkbox', celda: 'B2', left: 48, top: 15, width: 48, height: 15, visible: true, texto: 'Pagado', valor: 1, tipoMso: 8, autoShape: -2 }
  ];
  h.objetos = () => objs.map(o => Object.assign({}, o));
  h.objeto = (hoja, ref) => { const o = objs.find(x => x.ref === ref); return o ? Object.assign({}, o) : null; };
  h.cambiarObjeto = (hoja, ref, prop, v) => { const o = objs.find(x => x.ref === ref); if (prop === 'tipoGrafico') prop = 'tipoGrafico'; o[prop] = v; };
  h.borrarObjeto = (hoja, ref) => { objs.splice(objs.findIndex(x => x.ref === ref), 1); };
  h.agregarObjeto = (hoja, spec) => { const ref = 'g:' + (objs.length + 10); objs.push(Object.assign({ ref, nombre: (spec.forma === 'ellipse' ? 'Oval ' : 'Shape ') + (objs.length + 10), clase: spec.clase, texto: '', visible: true, tipoMso: 1, autoShape: 9 }, spec)); return ref; };
  h.rectCelda = (hoja, r, c) => ({ left: c * 48, top: r * 15, width: 48, height: 15 });
  h.celdaEnPunto = (hoja, x, y) => ({ r: Math.floor(y / 15), c: Math.floor(x / 48) });
}
function celda(host, ref, hoja) { const m = /^([A-Z]+)(\d+)$/.exec(ref); let c = 0; for (const ch of m[1]) c = c * 26 + ch.charCodeAt(0) - 64; return host.leerCrudo(hoja || host.hojaActiva(), +m[2] - 1, c - 1); }

(async function () {
  // ── Lenguaje ──
  await caso('aritmética y concatenación', `
Sub Prueba()
  Debug.Print 1 + 2 * 3; 2 ^ 3 ^ 2; -2 ^ 2; 7 \\ 2; 7 Mod 3; 10 / 4
  Debug.Print "a" & 1 & True
  Debug.Print "1" + 2, "a" + "b"
End Sub`, ' 7  64 -4  3  1  2,5|a1Verdadero| 3 \tab');
  await caso('variables tipadas y redondeo', `
Sub Prueba()
  Dim i As Integer, l As Long, s As String, d As Double, b As Boolean
  i = 2.5: l = 3.5: s = 12: d = "1,25": b = 5
  Debug.Print i; l; s; d; b
  Debug.Print CInt(2.5), CInt(3.5), Round(2.345, 2), Int(-2.5), Fix(-2.5)
End Sub`, ' 2  4 12 1,25 Verdadero| 2 \t 4 \t 2,34 \t-3 \t-2');
  await caso('If / ElseIf / Select Case', `
Function Clasificar(n)
  Select Case n
    Case Is < 0: Clasificar = "negativo"
    Case 0: Clasificar = "cero"
    Case 1 To 9, 11: Clasificar = "chico"
    Case Else: Clasificar = "grande"
  End Select
End Function
Sub Prueba()
  Dim x
  For Each x In Array(-5, 0, 3, 11, 50)
    Debug.Print Clasificar(x);
  Next
  If 1 > 2 Then Debug.Print "no" Else Debug.Print "si"
  Dim t: t = 15
  If t < 10 Then
    Debug.Print "a"
  ElseIf t < 20 Then
    Debug.Print "b"
  Else
    Debug.Print "c"
  End If
End Sub`, 'negativocerochicochicograndesi|b');
  await caso('bucles For/Do/While con Exit', `
Sub Prueba()
  Dim i, s, j
  For i = 10 To 1 Step -3: s = s & i & ",": Next i
  Debug.Print s
  i = 0
  Do While i < 100
    i = i + 7
    If i > 30 Then Exit Do
  Loop
  Debug.Print i
  Do
    j = j + 1
  Loop Until j >= 5
  While j < 8: j = j + 1: Wend
  Debug.Print j
  For i = 1 To 10
    If i = 4 Then Exit For
  Next
  Debug.Print i
End Sub`, '10,7,4,1,| 35 | 8 | 4'.replace(/ \|/g, '|').replace(/ $/, ''));
  await caso('ByRef / ByVal / Optional / ParamArray', `
Sub Doble(ByRef x, ByVal y)
  x = x * 2: y = y * 2
End Sub
Function Suma(ParamArray v())
  Dim k, t
  For Each k In v: t = t + k: Next
  Suma = t
End Function
Function Saludo(nombre As String, Optional tratamiento As String = "Sr.") As String
  Saludo = tratamiento & " " & nombre
End Function
Sub Prueba()
  Dim a, b
  a = 5: b = 5
  Doble a, b
  Debug.Print a; b
  Debug.Print Suma(1, 2, 3, 4)
  Debug.Print Saludo("Pérez"); "/"; Saludo("Ana", "Sra.")
  Call Doble(a, b)
  Debug.Print a
End Sub`, ' 10  5| 10|Sr. Pérez/Sra. Ana| 20');
  await caso('arreglos, ReDim Preserve, UBound, Split/Join', `
Sub Prueba()
  Dim a(1 To 3) As Long, b() As String, m(2, 1)
  a(1) = 10: a(2) = 20: a(3) = 30
  ReDim b(0)
  b(0) = "x"
  ReDim Preserve b(2)
  b(2) = "z"
  m(2, 1) = "ok"
  Debug.Print LBound(a); UBound(a); a(2); UBound(b); b(0) & b(1) & b(2); m(2, 1); UBound(m, 2)
  Dim p: p = Split("uno,dos,tres", ",")
  Debug.Print UBound(p); Join(p, "-")
  Dim c: c = a
  c(1) = 99
  Debug.Print a(1); c(1)
End Sub`, ' 1  3  20  2 xzok 1| 2 uno-dos-tres| 10  99');
  await caso('funciones de texto', `
Sub Prueba()
  Debug.Print Len("Hola"); Left("Contabilidad", 5); Right("Hola", 2); Mid("Matriz", 2, 3); UCase("cr"); InStr("abcabc", "c"); InStr(4, "abcabc", "c"); InStrRev("abcabc", "b")
  Debug.Print Replace("1.000.000", ".", ""); Trim("  x  "); StrReverse("abc"); LCase("ÁRBOL"); Asc("A"); Chr(66)
  Debug.Print Format(1234.5, "#,##0.00"); "|"; Format(0.256, "0.0%"); "|"; Format(5, "000"); "|"; Format(DateSerial(2024, 3, 15), "dd/mm/yyyy"); "|"; Format(DateSerial(2024, 3, 15), "d mmmm yyyy")
  Debug.Print "abc" Like "a*"; "a1" Like "a#"; "b" Like "[!a]"
End Sub`, ' 4 ContalaatrCR 3  6  5|1000000xcbaárbol 65 B|1.234,50|25,6%|005|15/03/2024|15 Marzo 2024|VerdaderoVerdaderoVerdadero');
  await caso('fechas', `
Sub Prueba()
  Dim f As Date
  f = DateSerial(2024, 1, 31)
  Debug.Print Day(f); Month(f); Year(f); Format(DateAdd("m", 1, f), "dd/mm/yyyy"); DateDiff("d", f, DateSerial(2024, 3, 1)); Weekday(f)
  Debug.Print Format(#3/15/2024#, "yyyy-mm-dd"); CDate("15/03/2024") = #3/15/2024#; f + 1 > f
End Sub`, ' 31  1  2024 29/02/2024 30  4|2024-03-15VerdaderoVerdadero');
  await caso('On Error Resume Next y Err', `
Sub Prueba()
  On Error Resume Next
  Dim x
  x = 1 / 0
  Debug.Print Err.Number; Err.Description
  Err.Clear
  Debug.Print Err.Number
  On Error GoTo 0
End Sub`, ' 11 División por cero| 0');
  await caso('On Error GoTo y Resume Next', `
Sub Prueba()
  On Error GoTo Manejo
  Debug.Print "a"
  Err.Raise 1001, , "propio"
  Debug.Print "c"
  Exit Sub
Manejo:
  Debug.Print "error " & Err.Number & " " & Err.Description
  Resume Next
End Sub`, 'a|error 1001 propio|c');
  await caso('GoTo como Continue dentro de un For', `
Sub Prueba()
  Dim i, s
  For i = 1 To 6
    If i Mod 2 = 0 Then GoTo Siguiente
    s = s & i
Siguiente:
  Next i
  Debug.Print s
End Sub`, '135');
  await caso('error sin manejar sale con número', `
Sub Prueba()
  Dim a(2)
  a(5) = 1
End Sub`, 'ERROR 9', { error: true });
  await caso('Collection y Dictionary', `
Sub Prueba()
  Dim c As New Collection, d As Object, k
  c.Add "uno": c.Add "dos", "k2"
  Debug.Print c.Count; c(1); c("k2")
  Set d = CreateObject("Scripting.Dictionary")
  d("a") = 1: d.Add "b", 2
  d("a") = d("a") + 10
  For Each k In d.Keys: Debug.Print k & "=" & d(k);: Next
  Debug.Print d.Exists("b"); d.Exists("z"); d.Count
End Sub`, ' 2 unodos|a=11b=2VerdaderoFalso 2');
  await caso('Type, Enum, Const y With', `
Type Cliente
  Nombre As String
  Saldo As Double
End Type
Enum Estado
  Pendiente = 1
  Pagado
End Enum
Const IVA As Double = 0.13
Sub Prueba()
  Dim c As Cliente
  With c
    .Nombre = "Soda La Esquina"
    .Saldo = 1000 * (1 + IVA)
  End With
  Debug.Print c.Nombre; c.Saldo; Pagado
End Sub`, 'Soda La Esquina 1130  2');
  await caso('módulo de clase', `
Sub Prueba()
  Dim cta As Cuenta
  Set cta = New Cuenta
  cta.Nombre = "Caja"
  cta.Depositar 500
  cta.Depositar 250
  Debug.Print cta.Nombre; cta.Saldo
End Sub`, 'Caja 750', { otros: [{ nombre: 'Cuenta', tipo: 'clase', codigo: `
Private mSaldo As Double
Public Nombre As String
Public Sub Depositar(monto As Double)
  mSaldo = mSaldo + monto
End Sub
Public Property Get Saldo() As Double
  Saldo = mSaldo
End Property
` }] });
  await caso('recursión', `
Function Fact(n)
  If n <= 1 Then Fact = 1 Else Fact = n * Fact(n - 1)
End Function
Sub Prueba()
  Debug.Print Fact(10)
End Sub`, ' 3628800');
  await caso('MsgBox e InputBox', `
Sub Prueba()
  Dim r, n
  r = MsgBox("¿Seguir?", vbYesNo + vbQuestion, "Pregunta")
  n = InputBox("Monto")
  Debug.Print r = vbYes; n
End Sub`, 'Verdadero500', { preparar: h => h.respuestasInput.push('500') });
  await caso('bucle infinito se detiene', `
Sub Prueba()
  Do
  Loop
End Sub`, 'ERROR 28', { error: true, preparar: () => { M.CONFIG.limitePasos = 200000; } });
  M.CONFIG.limitePasos = 50000000;
  // ── Excel ──
  await caso('Range/Cells/Value/Formula', `
Sub Prueba()
  Range("A1").Value = "Producto"
  Range("B1") = "Monto"
  Cells(2, 1) = "Café": Cells(2, 2) = 1500
  Cells(3, "A").Value = "Pan": Cells(3, 2).Value = 800
  Range("B4").Formula = "=SUM(B2:B3)"
  Debug.Print Range("B4").Value; Range("B4").Formula; Cells(2, 1).Address; Range("A1:B3").Count; Range("A2").Row; Range("B1").Column
End Sub`, ' 2300 =SUM(B2:B3)$A$2 6  2  2');
  await caso('End(xlUp) y última fila', `
Sub Prueba()
  Dim i, ultima
  For i = 1 To 7: Cells(i, 1) = i * 10: Next
  ultima = Cells(Rows.Count, 1).End(xlUp).Row
  Debug.Print ultima; Range("A1").End(xlDown).Row; Cells(1, 1).End(xlToRight).Column; Range("A3").CurrentRegion.Address
End Sub`, ' 7  7  16384 $A$1:$A$7');
  await caso('Offset, Resize, Value 2D', `
Sub Prueba()
  Range("B2").Value = 5
  Range("B2").Offset(1, 1).Value = 6
  Dim v
  v = Range("B2:C3").Value
  Debug.Print v(1, 1); v(2, 2); UBound(v, 1); UBound(v, 2)
  Range("E1").Resize(2, 2).Value = v
  Debug.Print Range("E1").Value; Range("F2").Value; Range("B2").Resize(3, 1).Address(False, False)
End Sub`, ' 5  6  2  2| 5  6 B2:B4');
  await caso('FormulaR1C1 de la grabadora', `
Sub Prueba()
  Range("A1") = 1: Range("A2") = 2: Range("A3") = 3
  Range("A4").Select
  ActiveCell.FormulaR1C1 = "=SUM(R[-3]C:R[-1]C)"
  Range("B1").FormulaR1C1 = "=R1C1*2"
  Debug.Print Range("A4").Formula; Range("A4").Value; Range("B1").Formula; Range("A4").FormulaR1C1
End Sub`, '=SUM(A1:A3) 6 =$A$1*2=SUM(R[-3]C:R[-1]C)');
  await caso('Worksheets, Add, Name, For Each', `
Sub Prueba()
  Dim ws As Worksheet, s
  Set ws = Worksheets.Add(After:=Worksheets(Worksheets.Count))
  ws.Name = "Resumen"
  ws.Range("A1") = "ok"
  For Each ws In ThisWorkbook.Worksheets
    s = s & ws.Name & ";"
  Next
  Debug.Print s; Sheets("Resumen").Range("A1").Value; Worksheets.Count; ActiveSheet.Name
End Sub`, 'Hoja1;Hoja2;Resumen;ok 3 Resumen');
  await caso('With + Font + Interior + NumberFormat', `
Sub Prueba()
  With Range("A1:B1")
    .Value = "Título"
    .Font.Bold = True
    .Font.Color = RGB(255, 0, 0)
    .Interior.Color = vbYellow
    .HorizontalAlignment = xlCenter
  End With
  Range("C1").NumberFormat = "#,##0.00"
  Debug.Print Range("B1").Font.Bold; Range("A1").Font.Color = vbRed; Range("A1").Interior.Color = vbYellow; Range("C1").NumberFormat
End Sub`, 'VerdaderoVerdaderoVerdadero#,##0.00', {});
  await caso('WorksheetFunction', `
Sub Prueba()
  Range("A1") = 4: Range("A2") = 9: Range("A3") = 2
  Range("C1") = "x": Range("D1") = 100
  Debug.Print WorksheetFunction.Sum(Range("A1:A3")); Application.WorksheetFunction.Max(Range("A1:A3")); WorksheetFunction.VLookup("x", Range("C1:D1"), 2, False)
  On Error Resume Next
  Dim r: r = WorksheetFunction.VLookup("no", Range("C1:D1"), 2, False)
  Debug.Print Err.Number
  Debug.Print IsError(Application.VLookup("no", Range("C1:D1"), 2, False))
End Sub`, ' 15  9  100| 1004|Verdadero');
  await caso('Find, Copy y PasteSpecial', `
Sub Prueba()
  Range("A1") = "Caja": Range("A2") = "Bancos": Range("B2") = 300
  Dim c As Range
  Set c = Columns("A").Find("Bancos", LookAt:=xlWhole)
  If Not c Is Nothing Then Debug.Print c.Address; c.Offset(0, 1).Value
  Range("A1:B2").Copy Destination:=Range("D1")
  Range("B2").Copy
  Range("F1").PasteSpecial xlPasteValues
  Application.CutCopyMode = False
  Debug.Print Range("D2").Value; Range("E2").Value; Range("F1").Value
  Set c = Range("A1:A2").Find("Inventario")
  Debug.Print c Is Nothing
End Sub`, '$A$2 300|Bancos 300  300|Verdadero');
  await caso('borrar filas en reversa (patrón típico)', `
Sub Prueba()
  Dim i
  Cells(1, 1) = "a": Cells(2, 1) = "": Cells(3, 1) = "b": Cells(4, 1) = "": Cells(5, 1) = "c"
  Cells(2, 2) = "x": Cells(4, 2) = "y"
  For i = 5 To 1 Step -1
    If Cells(i, 1) = "" Then Rows(i).Delete
  Next
  Debug.Print Cells(1, 1); Cells(2, 1); Cells(3, 1); Cells(Rows.Count, 1).End(xlUp).Row
End Sub`, 'abc 3');
  await caso('Sort', `
Sub Prueba()
  Range("A1") = "Nombre": Range("B1") = "Monto"
  Range("A2") = "c": Range("B2") = 3
  Range("A3") = "a": Range("B3") = 1
  Range("A4") = "b": Range("B4") = 2
  Range("A1:B4").Sort Key1:=Range("B1"), Order1:=xlDescending, Header:=xlYes
  Debug.Print Range("A2"); Range("A3"); Range("A4")
  With ActiveSheet.Sort
    .SortFields.Clear
    .SortFields.Add Key:=Range("A2:A4"), Order:=xlAscending
    .SetRange Range("A1:B4")
    .Header = xlYes
    .Apply
  End With
  Debug.Print Range("A2"); Range("A3"); Range("A4")
End Sub`, 'cba|abc');
  await caso('Function usada desde una celda (UDF)', `
Public Function IVA_CR(monto As Double, Optional tasa As Double = 0.13) As Double
  IVA_CR = Round(monto * tasa, 2)
End Function`, '130', { funcion: 'IVA_CR', args: [1000] });
  await caso('UDF recibe un Range', `
Public Function SumaPares(r As Range) As Double
  Dim c As Range
  For Each c In r.Cells
    If c.Value Mod 2 = 0 Then SumaPares = SumaPares + c.Value
  Next
End Function`, '6', { funcion: 'SumaPares', preparar: h => { h.escribir('Hoja1', 0, 0, 1); h.escribir('Hoja1', 1, 0, 2); h.escribir('Hoja1', 2, 0, 4); }, args: [] , verificar: (host) => {
    const p = M.crearProyecto({ host, modulos: [{ nombre: 'Module1', tipo: 'modulo', codigo: `Public Function SumaPares(r As Range) As Double
  Dim c As Range
  For Each c In r.Cells
    If c.Value Mod 2 = 0 Then SumaPares = SumaPares + c.Value
  Next
End Function` }] });
    return String(p.llamarFuncion('SumaPares', [p.rangoDe('Hoja1', 0, 0, 2, 0)]));
  } });
  await caso('módulo de hoja con nombre de código', `
Sub Prueba()
  Hoja2.Range("A1") = "desde código"
  Hoja2.Saludar
End Sub`, 'hola desde Hoja2', { otros: [{ nombre: 'Hoja2', tipo: 'documento', codigo: 'Public Sub Saludar()\n  Debug.Print "hola desde " & Me.Name\nEnd Sub' }], codigos: { Hoja2: 'Hoja2' } });
  {
    const host = crearHost();
    const p = M.crearProyecto({ host, modulos: [{ nombre: 'Hoja1', tipo: 'documento', codigo: 'Private Sub Worksheet_Change(ByVal Target As Range)\n  Debug.Print "cambió " & Target.Address\n  Application.EnableEvents = False\n  Target.Offset(0, 1).Value = "revisado"\n  Application.EnableEvents = True\nEnd Sub' }], codigosHoja: { Hoja1: 'Hoja1' } });
    await p.disparar('Worksheet_Change', 'Hoja1', [{ rango: { hoja: 'Hoja1', r1: 2, c1: 1, r2: 2, c2: 1 } }]);
    const res = host.salida.join('|') + '/' + host.leerCrudo('Hoja1', 2, 2);
    if (res === 'cambió $B$3/revisado') ok++; else { mal++; console.log('✗ evento Worksheet_Change: ' + res); }
  }
  await caso('Application.Run y Evaluate', `
Sub Otra(x)
  Debug.Print "otra " & x
End Sub
Sub Prueba()
  Application.Run "Otra", 5
  Range("A1") = 2: Range("A2") = 3
  Debug.Print Evaluate("SUM(A1:A2)"); [A2].Value
End Sub`, 'otra 5| 5  3');
  await caso('Union, Intersect, SpecialCells', `
Sub Prueba()
  Range("A1") = 1: Range("A3") = 3
  Debug.Print Union(Range("A1"), Range("C3")).Address; Intersect(Range("A1:B5"), Range("B2:D3")).Address
  Debug.Print Range("A1:A3").SpecialCells(xlCellTypeBlanks).Address
  Debug.Print Intersect(Range("A1"), Range("C3")) Is Nothing
End Sub`, '$A$1,$C$3$B$2:$B$3|$A$2|Verdadero');
  await caso('Insert/Delete de columnas y EntireRow', `
Sub Prueba()
  Range("A1") = "a": Range("B1") = "b": Range("C1") = "c"
  Columns("B").Insert
  Debug.Print Range("C1"); Range("D1")
  Columns(2).Delete
  Range("A2") = "fila2"
  Range("A2").EntireRow.Insert
  Debug.Print Range("B1"); Range("A3")
End Sub`, 'bc|bfila2');

  await caso('consolidar hojas (macro realista)', `
Option Explicit
Sub Prueba()
    Dim ws As Worksheet, wsRes As Worksheet
    Dim ultima As Long, destino As Long, i As Long
    Application.ScreenUpdating = False
    Worksheets("Hoja1").Range("A1:B1").Value = Array("Cuenta", "Monto")
    Worksheets("Hoja1").Range("A2") = "Caja": Worksheets("Hoja1").Range("B2") = 100
    Worksheets("Hoja2").Range("A1:B1").Value = Array("Cuenta", "Monto")
    Worksheets("Hoja2").Range("A2") = "Bancos": Worksheets("Hoja2").Range("B2") = 250
    Worksheets("Hoja2").Range("A3") = "Caja": Worksheets("Hoja2").Range("B3") = 50
    Set wsRes = Worksheets.Add(After:=Worksheets(Worksheets.Count))
    wsRes.Name = "Consolidado"
    wsRes.Range("A1:C1").Value = Array("Hoja", "Cuenta", "Monto")
    destino = 2
    For Each ws In ThisWorkbook.Worksheets
        If ws.Name <> wsRes.Name Then
            ultima = ws.Cells(ws.Rows.Count, "A").End(xlUp).Row
            For i = 2 To ultima
                wsRes.Cells(destino, 1).Value = ws.Name
                wsRes.Cells(destino, 2).Resize(1, 2).Value = ws.Range("A" & i & ":B" & i).Value
                destino = destino + 1
            Next i
        End If
    Next ws
    With wsRes
        .Cells(destino, 2) = "TOTAL"
        .Cells(destino, 3).Formula = "=SUM(C2:C" & destino - 1 & ")"
        .Range("A1:C1").Font.Bold = True
    End With
    Application.ScreenUpdating = True
    Debug.Print destino; wsRes.Cells(destino, 3).Value; wsRes.Range("B3").Value
End Sub`, ' 5  400 Bancos');
  await caso('continuación de línea, comentarios y Rem', `
Sub Prueba() ' comentario al final
    Rem esto es un comentario
    Dim total As Double
    total = 10 + _
            20 + _
            30
    Debug.Print "Total: " & _
        Format(total, "0.00")
End Sub`, 'Total: 60,00');
  await caso('Static, IIf, TypeName, Exit Function', `
Function Contador() As Long
    Static n As Long
    n = n + 1
    Contador = n
End Function
Function PrimerNegativo(ParamArray v()) As Variant
    Dim x
    For Each x In v
        If x < 0 Then PrimerNegativo = x: Exit Function
    Next
    PrimerNegativo = Null
End Function
Sub Prueba()
    Call Contador: Call Contador
    Debug.Print Contador(); IIf(Contador() > 3, "muchos", "pocos"); TypeName(Range("A1")); TypeName(1.5); TypeName("x"); PrimerNegativo(3, -2, -5); IsNull(PrimerNegativo(1))
End Sub`, ' 3 muchosRangeDoubleString-2 Verdadero');
  await caso('Option Explicit detecta variable sin declarar', `
Option Explicit
Sub Prueba()
    Dim a
    a = 1
    b = 2
End Sub`, 'ERROR -1', { error: true });
  await caso('Set Nothing, Is Nothing, Not ... Is Nothing', `
Sub Prueba()
    Dim r As Range
    Debug.Print r Is Nothing
    Set r = Range("C5")
    Debug.Print Not r Is Nothing; r.Address(0, 0)
    Set r = Nothing
    Debug.Print r Is Nothing
End Sub`, 'Verdadero|VerdaderoC5|Verdadero');
  await caso('reporte con formato condicional manual', `
Sub Prueba()
    Dim i As Integer, c As Range
    For i = 1 To 5
        Cells(i, 1).Value = i * 100 - 250
    Next
    For Each c In Range("A1:A5")
        If c.Value < 0 Then
            c.Font.Color = vbRed
        Else
            c.Font.Color = vbBlack
        End If
    Next c
    Debug.Print Range("A1").Font.Color = vbRed; Range("A5").Font.Color = vbBlack; Application.WorksheetFunction.CountA(Range("A1:A10"))
End Sub`, 'VerdaderoVerdadero 5');
  await caso('Do Until celda vacía (patrón clásico)', `
Sub Prueba()
    Range("A1") = "x": Range("A2") = "y": Range("A3") = "z"
    Dim fila As Long, txt As String
    fila = 1
    Do Until IsEmpty(Cells(fila, 1))
        txt = txt & Cells(fila, 1).Value
        fila = fila + 1
    Loop
    Debug.Print txt; fila
    Do While Cells(fila, 1).Value <> ""
        fila = fila + 1
    Loop
End Sub`, 'xyz 4');
  await caso('InputBox con Application.InputBox Type 8', `
Sub Prueba()
    Dim r As Range
    Set r = Application.InputBox("Elegí un rango", Type:=8)
    Debug.Print r.Address
End Sub`, '$B$2:$C$4', { preparar: h => h.respuestasInput.push('B2:C4') });

  await caso('StrConv, InStr con compare, arreglo vacío', `
Sub Prueba()
    Dim a() As String
    Debug.Print StrConv("hola mundo", vbProperCase); InStr(1, "ABC", "b", vbTextCompare); InStr("ABC", "b")
    On Error Resume Next
    Debug.Print UBound(a)
    Debug.Print Err.Number; UBound(Split("", ","))
End Sub`, 'Hola Mundo 2  0| 9 -1');
  await caso('el error indica módulo, procedimiento y línea', `
Sub Prueba()
    Dim x As Long
    x = 1
    Interna
End Sub
Sub Interna()
    Dim a(3) As Long
    a(7) = 1
End Sub`, '9 Module1.Interna línea 9', { verificar: (h, e) => e.numero + ' ' + e.modulo + '.' + e.proc + ' línea ' + e.linea });
  await caso('Shapes: recorrer, leer y cambiar formas', `
Sub Prueba()
    Dim s As Shape
    For Each s In ActiveSheet.Shapes
        Debug.Print s.Name & ":" & s.Type
    Next
    Set s = ActiveSheet.Shapes("rectangle 1")
    s.Fill.ForeColor.RGB = RGB(255, 0, 0)
    s.TextFrame.Characters.Text = "Nuevo"
    s.Left = Range("C3").Left
    Debug.Print ActiveSheet.Shapes.Count; Hex(s.Fill.ForeColor.RGB); s.TextFrame2.TextRange.Text; s.Left; s.TopLeftCell.Address; s.OnAction
End Sub`, 'Rectangle 1:1|Chart 2:3|Check Box 3:8| 3 FFNuevo 96 $C$2Prueba', { preparar: conFormas });
  await caso('controles de formulario, gráficos y Application.Caller', `
Sub Prueba()
    Debug.Print Application.Caller; ActiveSheet.CheckBoxes.Count; ActiveSheet.CheckBoxes(1).Value = xlOn; ActiveSheet.CheckBoxes("Check Box 3").LinkedCell
    ActiveSheet.CheckBoxes(1).Value = xlOff
    Debug.Print ActiveSheet.Shapes("Check Box 3").ControlFormat.Value; ActiveSheet.Shapes(3).FormControlType = xlCheckBox
    With ActiveSheet.ChartObjects(1).Chart
        .ChartTitle.Text = "Gastos"
        .ChartType = xlPie
        Debug.Print .ChartTitle.Text; .ChartType; .HasTitle
    End With
    ActiveSheet.Shapes.AddShape(msoShapeOval, 1, 2, 30, 30).Name = "Bola"
    ActiveSheet.Shapes("Rectangle 1").Delete
    Debug.Print ActiveSheet.Shapes.Count; ActiveSheet.Shapes(3).Name
    On Error Resume Next
    Debug.Print ActiveSheet.Shapes("No existe").Name
    Debug.Print Err.Number
End Sub`, 'Rectangle 1 1 Verdadero$B$2|-4146 Verdadero|Gastos 5 Verdadero| 3 Bola| 1004', { preparar: conFormas, llamador: 'Rectangle 1' });
  // ── Formularios (UserForm) ──
  const conVentana = (guion) => (h) => {
    h.pasos = []; let veces = 0;
    h.formularioMostrar = (f) => { h.pasos.push('mostrar ' + f.caption + (f.modal ? '' : ' (no modal)')); if (f.modal) setTimeout(() => guion(f, h.pasos, ++veces), 0); };
    h.formularioOcultar = () => h.pasos.push('ocultar');
    h.formularioDescargar = () => h.pasos.push('descargar');
  };
  await caso('UserForm: Show modal, eventos, Unload e instancia por defecto', `Public resultado As String
Sub Prueba()
  UserForm1.Show
  Debug.Print "despues: "; resultado
  Debug.Print "reinicia: "; UserForm1.TextBox1.Text; "|"; UserForm1.Caption
  Dim f As UserForm1
  Set f = New UserForm1
  f.TextBox1 = "otro"
  Debug.Print TypeName(f); TypeName(f.TextBox1); TypeOf f.TextBox1 Is MSForms.TextBox; f.Controls("TextBox1").Text; f.ListBox1.ListCount; f.ListBox1.List(2)
  Unload f
End Sub`,
    'init 9  2|activate|op1 cambia a Falso|qc 1|term|despues: hola/Dos/2/Verdadero/Verdadero|init 9  2|reinicia: |Alta|init 9  2|UserForm1TextBoxVerdaderootro 3 Tres|qc 1|term',
    { otros: [{ nombre: 'UserForm1', tipo: 'formulario', codigo: `Private Sub UserForm_Initialize()
  Me.Caption = "Alta"
  ListBox1.AddItem "Uno": ListBox1.AddItem "Dos": ListBox1.AddItem "Tres"
  ComboBox1.List = Array("A", "B", "C")
  Debug.Print "init"; Controls.Count; Frame1.Controls.Count
End Sub
Private Sub UserForm_Activate()
  Debug.Print "activate"
End Sub
Private Sub TextBox1_Change()
  Label1.Caption = "Hay " & Len(TextBox1.Text)
End Sub
Private Sub OptionButton1_Change()
  Debug.Print "op1 cambia a "; OptionButton1.Value
End Sub
Private Sub CommandButton1_Click()
  resultado = TextBox1.Value & "/" & ListBox1.Value & "/" & ComboBox1.ListIndex & "/" & CheckBox1.Value & "/" & OptionButton2
  Unload Me
End Sub
Private Sub UserForm_QueryClose(Cancel As Integer, CloseMode As Integer)
  Debug.Print "qc"; CloseMode
End Sub
Private Sub UserForm_Terminate()
  Debug.Print "term"
End Sub`, formulario: { caption: 'Form', ancho: 240, alto: 180, controles: [
  { tipo: 'TextBox', nombre: 'TextBox1', x: 10, y: 10, w: 100, h: 18 },
  { tipo: 'Label', nombre: 'Label1', caption: 'x', x: 10, y: 30, w: 100, h: 18 },
  { tipo: 'ListBox', nombre: 'ListBox1', x: 10, y: 50, w: 100, h: 50 },
  { tipo: 'ComboBox', nombre: 'ComboBox1', x: 120, y: 10, w: 100, h: 18 },
  { tipo: 'CheckBox', nombre: 'CheckBox1', caption: 'Activo', x: 120, y: 30, w: 100, h: 18 },
  { tipo: 'Frame', nombre: 'Frame1', caption: 'Pago', x: 120, y: 50, w: 100, h: 60, controles: [
    { tipo: 'OptionButton', nombre: 'OptionButton1', caption: 'Contado', x: 5, y: 5, w: 80, h: 18, valor: '1' },
    { tipo: 'OptionButton', nombre: 'OptionButton2', caption: 'Crédito', x: 5, y: 25, w: 80, h: 18 } ] },
  { tipo: 'CommandButton', nombre: 'CommandButton1', caption: 'Aceptar', x: 10, y: 120, w: 72, h: 24, esDefault: true } ] } }],
      preparar: conVentana(async (f, pasos) => {
      const c = n => f.control(n);
      await f.uiCorrer('uiValor', c('TextBox1'), 'hola');
      await f.uiCorrer('uiIndice', c('ListBox1'), 1);
      await f.uiCorrer('uiIndice', c('ComboBox1'), 2);
      await f.uiCorrer('uiClic', c('CheckBox1'));
      await f.uiCorrer('uiClic', c('OptionButton2'));
      pasos.push('label=' + c('Label1').caption + ' op1=' + c('OptionButton1').estado);
      await f.uiCorrer('uiClic', c('CommandButton1'));
      }) });
  await caso('UserForm: WithEvents, ControlSource/RowSource, BeforeUpdate, QueryClose, Hide y no modal', `Sub Prueba()
  Range("D1").Value = "Ana": Range("E1").Value = 10: Range("D2").Value = "Beto": Range("E2").Value = 20: Range("D3").Value = "Caro": Range("E3").Value = 30
  Range("B1").Value = 99
  UserForm1.Show
  Debug.Print "B1 ahora "; Range("B1").Value; " visible "; UserForm1.Visible
  UserForm1.Show
  Debug.Print "fin"
  UserForm1.Show vbModeless
  Debug.Print "sigue sin esperar"
End Sub`,
    'lista: 3 Caro monto:99 paginas: 2 Detalle|clic dinámico en btnDin1 Dinámico|no es número|after 150|cliente  20  Beto|pagina  1 Detalle|no se cierra|B1 ahora 150 visible Falso|fin|lista: 3 Caro monto:150 paginas: 2 Detalle|sigue sin esperar',
    { otros: [{ nombre: 'cManejador', tipo: 'clase', codigo: `Public WithEvents Boton As MSForms.CommandButton
Private Sub Boton_Click()
  Debug.Print "clic dinámico en "; Boton.Name; " "; Boton.Caption
End Sub` }, { nombre: 'UserForm1', tipo: 'formulario', codigo: `Private col As New Collection
Private veces As Integer
Private Sub UserForm_Initialize()
  Dim b As MSForms.CommandButton, m As cManejador
  Set b = Me.Controls.Add("Forms.CommandButton.1", "btnDin1", True)
  b.Caption = "Dinámico": b.Left = 200: b.Top = 150
  Set m = New cManejador: Set m.Boton = b: col.Add m
  Debug.Print "lista:"; lstCliente.ListCount; lstCliente.Column(0, 2); " monto:"; txtMonto.Text; " paginas:"; MultiPage1.Pages.Count; MultiPage1.Pages(1).Caption
End Sub
Private Sub txtMonto_BeforeUpdate(ByVal Cancel As MSForms.ReturnBoolean)
  If Not IsNumeric(txtMonto.Text) Then Debug.Print "no es número": Cancel = True
End Sub
Private Sub txtMonto_AfterUpdate()
  Debug.Print "after "; txtMonto.Value
End Sub
Private Sub lstCliente_Click()
  Debug.Print "cliente "; lstCliente.Value; " "; lstCliente.Text
End Sub
Private Sub MultiPage1_Change()
  Debug.Print "pagina "; MultiPage1.Value; MultiPage1.SelectedItem.Caption
End Sub
Private Sub UserForm_QueryClose(Cancel As Integer, CloseMode As Integer)
  veces = veces + 1
  If CloseMode = vbFormControlMenu And veces = 1 Then Debug.Print "no se cierra": Cancel = True
End Sub
Private Sub btnOcultar_Click()
  Me.Hide
End Sub`, formulario: { caption: 'Datos', ancho: 300, alto: 200, controles: [
  { tipo: 'TextBox', nombre: 'txtMonto', x: 10, y: 10, w: 100, h: 18, controlSource: 'Hoja1!B1' },
  { tipo: 'ListBox', nombre: 'lstCliente', x: 10, y: 30, w: 100, h: 50, rowSource: 'Hoja1!D1:E3', columnCount: 2, boundColumn: 2 },
  { tipo: 'MultiPage', nombre: 'MultiPage1', x: 120, y: 10, w: 150, h: 100, valor: 0, paginas: [
     { nombre: 'Page1', caption: 'General', controles: [{ tipo: 'Label', nombre: 'lblA', caption: 'A', x: 4, y: 4, w: 40, h: 12 }] },
     { nombre: 'Page2', caption: 'Detalle', controles: [] } ] },
  { tipo: 'CommandButton', nombre: 'btnOcultar', caption: 'Ocultar', x: 10, y: 150, w: 72, h: 24 } ] } }],
      preparar: conVentana(async (f, pasos, veces) => {
      const c = n => f.control(n);
      if (veces === 1) {
        await f.uiCorrer('uiClic', c('btnDin1'));
        await f.uiCorrer('uiEntrar', c('txtMonto'));
        await f.uiCorrer('uiValor', c('txtMonto'), 'abc');
        const cancel = await f.uiCorrer('uiSalir', c('txtMonto'));
        pasos.push('salir cancelado=' + cancel);
        await f.uiCorrer('uiValor', c('txtMonto'), '150');
        pasos.push('salir cancelado=' + await f.uiCorrer('uiSalir', c('txtMonto')));
        await f.uiCorrer('uiIndice', c('lstCliente'), 1);
        await f.uiCorrer('uiValor', c('MultiPage1'), 1);
        let r = await f.uiCorrer('uiCerrar'); pasos.push('cerrar1=' + r);   // QueryClose cancela la primera vez
        await f.uiCorrer('uiClic', c('btnOcultar'));
      } else {
        pasos.push('otra vez monto=' + c('txtMonto').texto);
        await f.uiCorrer('uiCerrar');
      }
      }) });
  // Diseño de formulario: escribir los flujos de MS-OFORMS y volver a leerlos
  (function () {
    const dis = { caption: 'Cliente "nuevo" ñ', ancho: 300, alto: 210, inicio: 2, fondo: '#ffffcc', controles: [
      { tipo: 'Label', nombre: 'lbl', x: 6, y: 6, w: 60, h: 12, caption: 'Nombre:', alinear: 3, fuente: { nombre: 'Arial', tam: 10, negrita: true } },
      { tipo: 'TextBox', nombre: 'txt', x: 70, y: 6, w: 120, h: 18, multiLinea: true, maxLength: 40, controlSource: 'Hoja1!B2', tabIndex: 0 },
      { tipo: 'ComboBox', nombre: 'cbo', x: 70, y: 30, w: 120, h: 18, estilo: 2, rowSource: 'Hoja1!D1:E9', columnCount: 2, boundColumn: 2, tabIndex: 1 },
      { tipo: 'CommandButton', nombre: 'ok', x: 200, y: 170, w: 72, h: 24, caption: 'Aceptar', esDefault: true, tabIndex: 3 },
      { tipo: 'Frame', nombre: 'fra', x: 6, y: 60, w: 140, h: 70, caption: 'Pago', tabIndex: 2, controles: [
        { tipo: 'OptionButton', nombre: 'op1', x: 6, y: 12, w: 80, h: 16, caption: 'Efectivo', valor: '1', groupName: 'g' },
        { tipo: 'CheckBox', nombre: 'chk', x: 6, y: 32, w: 80, h: 16, caption: 'IVA', valor: '0', enabled: false } ] },
      { tipo: 'MultiPage', nombre: 'mp', x: 150, y: 60, w: 140, h: 100, valor: 1, paginas: [
        { nombre: 'Page1', caption: 'Uno', controles: [{ tipo: 'SpinButton', nombre: 'spn', x: 4, y: 4, w: 13, h: 26, min: 1, max: 9, valor: 3 }] },
        { nombre: 'Page2', caption: 'Dos', controles: [{ tipo: 'ScrollBar', nombre: 'sb', x: 4, y: 4, w: 100, h: 13, max: 50, grande: 5 }] } ] } ] };
    const arch = M.escribirFormulario('frmX', { diseno: dis, editado: true }, []);
    const vb = Buffer.from(arch['\u0003VBFrame']).toString('latin1');
    const d = M.leerDisenoFormulario(r => arch[r] || null, vb);
    const busca = (l, n) => { for (const c of l) { if (c.nombre === n) return c; const h = busca(c.controles || [], n) || (c.paginas || []).reduce((a, p) => a || busca(p.controles, n), null); if (h) return h; } return null; };
    const r = (x) => Math.round(x * 10) / 10;
    const obtenido = [d.caption, r(d.ancho), r(d.alto), d.inicio, d.fondo, busca(d.controles, 'lbl').caption, busca(d.controles, 'lbl').fuente.nombre, busca(d.controles, 'lbl').fuente.negrita, busca(d.controles, 'lbl').alinear,
      busca(d.controles, 'txt').multiLinea, busca(d.controles, 'txt').maxLength, busca(d.controles, 'txt').controlSource, busca(d.controles, 'cbo').estilo, busca(d.controles, 'cbo').boundColumn,
      busca(d.controles, 'ok').esDefault, r(busca(d.controles, 'ok').x), busca(d.controles, 'op1').groupName, busca(d.controles, 'op1').valor, busca(d.controles, 'chk').enabled,
      busca(d.controles, 'mp').paginas.map(p => p.caption).join('/'), busca(d.controles, 'mp').valor, busca(d.controles, 'spn').max, busca(d.controles, 'spn').valor, busca(d.controles, 'sb').grande].join('|');
    const esperado = 'Cliente "nuevo" ñ|300|210|2|#ffffcc|Nombre:|Arial|true|3|true|40|Hoja1!B2|2|2|true|200|g|1|false|Uno/Dos|1|9|3|5';
    if (obtenido === esperado) { ok++; console.log('✔ UserForm: escribir el diseño y volver a leerlo'); }
    else { mal++; console.log('✘ UserForm: escribir el diseño y volver a leerlo\n   esperado: ' + esperado + '\n   obtenido: ' + obtenido); }
  })();
  console.log(`\n${ok} correctas, ${mal} con fallas`);
  process.exit(mal ? 1 : 0);
})();
