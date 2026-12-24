// ─── Copia en la nube de WC Legal ──────────────────────────────
// WC Legal usa esta misma cuenta y guarda su copia, ya cifrada, en
// nubeLegal/{uid} con dos subcolecciones. Al eliminar la cuenta se borra
// también: así lo promete la política de privacidad de WC Legal.
import { collection, doc, deleteDoc, getDocs, limit, query, writeBatch } from 'firebase/firestore'

export async function borrarCopiaLegal(db, uid) {
  // Los trozos pesan hasta 700 KB: de pocos en pocos, para no llenar la memoria del teléfono
  for (const [sub, cuantos] of [['trozos', 5], ['cosas', 200]]) {
    for (;;) {
      const snap = await getDocs(query(collection(db, 'nubeLegal', uid, sub), limit(cuantos)))
      if (snap.empty) break
      const lote = writeBatch(db)
      snap.docs.forEach((d) => lote.delete(d.ref))
      await lote.commit()
    }
  }
  await deleteDoc(doc(db, 'nubeLegal', uid))
}
