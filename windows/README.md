# Matriz Contable CR para Windows (.exe)

Esta carpeta convierte la app web (`assets/hoja-matriz-contable.html`) en un programa de Windows con [Electron](https://www.electronjs.org/).

## Bajar el .exe ya compilado

GitHub lo compila solo en una máquina Windows (flujo **App de Windows (.exe)** en la pestaña *Actions*):

- se corre cada vez que cambia esta carpeta o la app web, y también se puede correr a mano con **Run workflow**;
- al terminar, en la ejecución aparece el artefacto **MatrizContableCR-Windows** (un .zip) con dos archivos:
  - `MatrizContableCR-Instalador-x.y.z.exe`: instala el programa con acceso directo en el escritorio y en el menú Inicio;
  - `MatrizContableCR-Portable-x.y.z.exe`: se abre sin instalar.

El .exe no está firmado digitalmente, así que la primera vez Windows SmartScreen puede avisar: **Más información → Ejecutar de todas formas**.

## Compilarlo en tu PC con Windows

Necesitás [Node.js 22](https://nodejs.org/).

```
cd windows
npm install
npm start      # abre la app para probarla
npm run dist   # deja los .exe en windows/dist
```

Para sacar una versión nueva, subí `version` en `package.json`.

## Cómo funciona

- `preparar.js` copia `assets/` a `windows/app/`.
- `main.js` sirve esos archivos en `http://localhost:47321` (así funcionan el inicio de sesión de Firebase y los datos guardados) y los abre en una ventana.
- Los enlaces externos se abren en el navegador.
- Al exportar a Excel o PDF, Windows pregunta dónde guardar.
