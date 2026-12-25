# Disponibilidad y autoridad

Para probar la v0.19.0-beta.1, habilita las versiones preliminares, instala la beta y reinicia Home Assistant. Actualiza el módulo existente a `/garden_lighting_manager/glm-actions.js?v=0.19.0-beta.1` y recarga cada cliente.

En **Luces → Confirmación y avisos → Tolerancia de avisos (s)** elige entre 0 y 300 segundos enteros y guarda. El valor inicial de 0 conserva el aviso inmediato. Con 3 s, un corte de medio segundo queda en el registro reciente del panel sin generar un aviso persistente ni aparecer en el resumen de avisos. El diagnóstico detallado y los permisos cambian desde la primera detección. El registro es temporal y conserva los últimos 150 eventos por instalación.

Cada luz y cada combinación de entidad de autoridad y estado requerido tienen su propio plazo. El motor programa una revisión al vencerlo aunque no cambie ninguna entidad. Si la indisponibilidad persiste, se actualiza la notificación de la instalación cuando los avisos persistentes están activos y la luz está en control real. Al recuperarse se retira la causa. Un nuevo corte inicia otro plazo. El apagado normal es un estado disponible.

## Interpretar los datos

El contador de incidencias sigue contando luces con motivos de revisión, además de problemas de calendario y salud del motor. Puede indicar tres aunque solo falle la comunicación con una luz. El atributo `availability` del sensor principal y los atributos del sensor de errores desglosan el estado.

- `authorities` agrupa los requisitos incumplidos por entidad y valor requerido. Incluye valor observado, luces, tipo y espera de aviso.
- `blocked` enumera las luces con bloqueo de autoridad. `unavailable` enumera las luces sin lectura válida. Ambas listas pueden solaparse.
- `pending` enumera luces en espera de aviso. En las autoridades se indica con el campo del mismo nombre en el grupo.
- `delivery_failures` identifica errores de envío o falta de confirmación. Se muestran sin tolerancia.

Una autoridad ausente, desconocida o no disponible bloquea el control de inmediato. Se reconocen también los estados derivados «No disponible» y «Desconocido». Un valor distinto del requerido como «PLC» se muestra como control externo u otro estado, sin atribuir una avería a las luces. Comprueba el valor de origen para interpretar estados personalizados. GLM no deduce qué dispositivo causó el bloqueo.

## Elegir una condición

Usa una autoridad común cuando quieras suspender todas las órdenes ante la pérdida de confirmación global. Si tres luces exigen el mismo estado de un sensor y ese sensor deja de estar disponible, verás una autoridad desconocida y tres luces bloqueadas. Si también falta la lectura de una luz, aparecerá por separado.

Usa autoridad individual solo si la instalación admite el control independiente. Por ejemplo, si S2 en cada regulador identifica de forma fiable quién controla esa luz y S2 desactivada significa control local de Home Assistant, configura la entidad individual de S2 con el estado requerido `off`. Mantén el sensor global en el panel para supervisar discrepancias. Prueba primero en observación. GLM conserva las condiciones existentes al actualizar y nunca sustituye una señal por otra.
