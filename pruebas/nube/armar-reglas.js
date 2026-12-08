// Reglas para la prueba de punta a punta: las de firestore.rules (sin tocar) más un permiso
// para las otras colecciones de la app (contactos, plantillas…), que no están en ese archivo.
const fs = require('fs');
const s = fs.readFileSync(__dirname + '/../../firestore.rules', 'utf8').trimEnd();
const fin = s.lastIndexOf('}'), antes = s.lastIndexOf('}', fin - 1);
fs.writeFileSync(__dirname + '/reglas-prueba.rules', s.slice(0, antes).trimEnd() + `

    // SOLO PARA LA PRUEBA: el resto de colecciones, abiertas a quien inició sesión
    match /{col}/{doc=**} {
      allow read, write: if request.auth != null && col != 'matrices';
    }
  }
}
`);
