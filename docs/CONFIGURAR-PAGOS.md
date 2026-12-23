# Configurar los pagos de Matriz Contable

Lo que ya está listo: PayPal en vivo con el plan **Pro mensual ($21)**.
Esta guía explica cómo activar lo demás. Nada de esto toca código: se hace en PayPal y en Vercel.

## 1. Planes Pro anual y Contador

La app y la página de pago ya los manejan. Cada plan **aparece solo cuando su ID está puesto en Vercel**; mientras no esté, no se ofrece.

| Plan | Precio | Frecuencia | Variable en Vercel |
|---|---|---|---|
| Pro anual | $210 | Cada 12 meses (1 año) | `PAYPAL_PLAN_ID_ANUAL` |
| Contador mensual | $49 | Cada mes | `PAYPAL_PLAN_ID_CONTADOR` |
| Contador anual | $490 | Cada 12 meses (1 año) | `PAYPAL_PLAN_ID_CONTADOR_ANUAL` |
| WC Legal mensual | $21 | Cada mes | `PAYPAL_PLAN_ID_LEGAL` |
| WC Legal anual | $210 | Cada 12 meses (1 año) | `PAYPAL_PLAN_ID_LEGAL_ANUAL` |
| Matriz + WC Legal mensual | $35 | Cada mes | `PAYPAL_PLAN_ID_AMBAS` |
| Matriz + WC Legal anual | $350 | Cada 12 meses (1 año) | `PAYPAL_PLAN_ID_AMBAS_ANUAL` |

Los de WC Legal **no salen en Matriz**: los ofrece WC Legal. Se revisan en `https://matriz-contable-app.vercel.app/api/paypal-config?app=legal`.

- Comprar WC Legal nunca cancela lo que la persona paga en Matriz.
- El plan de las dos reemplaza solo a Matriz Pro y a WC Legal sueltos. No reemplaza al Contador.
- En `planes/{uid}`, Matriz usa `pagadoHasta` y WC Legal usa `legalHasta`.

### En PayPal (igual que hiciste con el mensual)

1. Entrá a paypal.com con la cuenta de negocio, en **modo en vivo** (no Sandbox).
2. Andá a **Suscripciones → Planes de suscripción → Crear plan**.
3. Elegí **el mismo producto** que usaste para el Pro mensual.
4. Tipo de plan: **precio fijo**.
5. Nombre: por ejemplo *Matriz Contable Pro anual*.
6. Precio y frecuencia: los de la tabla, en **USD**.
7. Dejá apagado el período de prueba. La app ya da el mes gratis.
8. Guardá y activá el plan.
9. Copiá el **ID del plan**. Empieza con `P-`.

Repetí los pasos para cada plan que quieras vender.

### En Vercel

1. Abrí el proyecto **matriz-contable-app** → **Settings → Environment Variables**.
2. Agregá la variable de la tabla con el ID del plan como valor. Entorno: **Production**.
3. Andá a **Deployments**, tocá ⋯ en el último y elegí **Redeploy**.

Para revisar, abrí `https://matriz-contable-app.vercel.app/api/paypal-config`. En `planes` tienen que salir los que agregaste.

## 2. Avisos por correo de pagos y SINPE

| Variable | Qué poner |
|---|---|
| `AVISO_PAGOS_CORREO` | El correo donde querés recibir los avisos de clientes nuevos, renovaciones, cancelaciones, cobros fallidos y comprobantes de SINPE. Para varios correos, separalos con coma. |

Usa `RESEND_API_KEY` y `RESEND_FROM`, que ya están configuradas.

**Importante:** Resend solo manda correos a cualquier persona cuando el remitente es de un **dominio propio verificado**. Mientras no tengas dominio, solo llegan al correo con que abriste la cuenta de Resend. Esto afecta los avisos al cliente (fin de prueba y SINPE aprobado o rechazado).

## 3. Aviso de fin de prueba

Lo manda solo, todos los días a las 9:40 a. m., la tarea de GitHub **Avisos de fin de prueba** (`.github/workflows/avisos-prueba.yml`).

Usa el mismo secreto `CRON_SECRET` que ya usan los avisos de vencimientos. No hay que agregar nada.

Para probar sin mandar correos: en GitHub → **Actions → Avisos de fin de prueba → Run workflow**.

## 4. Invitá a un colega

No hay que configurar nada. Cuando el invitado paga por primera vez:

- Si la cuenta paga con PayPal, su **próximo cobro mensual se devuelve solo**. PayPal no devuelve su comisión del cobro original.
- Si no tiene suscripción, recibe **30 días más de Pro**.

## 5. SINPE Móvil

No hay que configurar nada.

1. La persona sube el comprobante desde ⭐ Planes → 📱 SINPE.
2. Vos lo revisás en **👑 Clientes → 📱 SINPE por revisar**.
3. Ahí lo aprobás o lo rechazás.

El número que se muestra es el 8735-9034.
