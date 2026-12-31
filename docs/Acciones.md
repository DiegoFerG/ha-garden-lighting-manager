# Acciones de GLM

[English](en/actions.md) · **Español** · [Índice de documentación](es/index.md)

En **Acciones → + Nueva acción**, selecciona el comportamiento. Configura la participación de las luces antes de guardar. La prioridad solo resuelve conflictos entre acciones que compiten por una misma luz, después de aplicar los bloqueos.

| Tipo | Inicio automático | Final | Prioridad inicial |
|---|---|---|---|
| Ambiente | Al entrar en el estado configurado | Cancelación, duración opcional o salida del estado si se marca | 40 |
| Temporal | Al entrar en el estado configurado | Al cancelar o vencer el tiempo obligatorio | 60 |
| Evento | Mientras se cumplan el estado y las condiciones | Al dejar de cumplirse, con retardo opcional | 70 |

Los valores iniciales se aplican al crear una acción. Cambiar de tipo conserva la prioridad. Detén la acción antes de cambiar su tipo. Activar una acción desde el panel o su interruptor omite los filtros automáticos. Un Evento requiere entidad y su activación manual es una **prueba de 30 segundos** que puede enviar órdenes si está habilitado el control real. Al cancelar un Evento activo, no se reanuda hasta que se desactive y vuelva a cumplirse su condición. Si el sensor deja de estar disponible, la condición deja de cumplirse.

Un Ambiente respeta el control manual. Una Temporal puede suspender una orden manual previa y al finalizar recupera la base vigente. Una intervención posterior retira esa luz durante la sesión. Si habilitas el reinicio, otra entrada en el estado o una nueva orden de encendido renueva el plazo sin reincorporar luces retiradas. Pulsar Cancelar en el panel siempre detiene la sesión. En Evento se puede elegir si prevalece sobre el modo manual y, en tal caso, si admite interrupción manual.

## Ejemplo de desplazamiento

Crea una Temporal de 3 minutos con reinicio. Elige el detector de la puerta como entidad y `on` como estado. En el grupo Y añade dos condiciones.

- Detector del camino igual a `off`, estado estable durante 30 segundos.
- Entidad `sun.sun`, atributo `elevation`, menor que −3 (escribe `-3`).

El movimiento en la puerta inicia el plazo solo si se cumplen ambos filtros en ese momento. El cese del movimiento no acorta la sesión. Es una estimación del sentido de paso. El tiempo estable se refiere al estado de HA, incluso cuando la comparación usa un atributo. Última activación mide desde el último `on` registrado por GLM y necesita una observación previa. No reconstruye detecciones ocurridas con HA apagado.

Y requiere todas las condiciones, O al menos una y NO ninguna. Un dato desconocido no se convierte en verdadero por negación. Horario usa la hora de HA, incluye el inicio, excluye el final y admite intervalos que cruzan medianoche. Para un Evento, los filtros se evalúan también durante la sesión.

## Condiciones continuas de aplicación (0.21 beta 6)

Abre **Acciones → [acción] → Condiciones de aplicación → Solo de noche**. Elige todos los destinatarios o luces, zonas y grupos concretos (unión); se mantienen la participación y exclusiones originales. La elevación solar límite predeterminada es −6°, correspondiente al crepúsculo civil. Ajústala al horario pertinente. Al cruzar en descenso se aplica la acción y al cruzar en ascenso se retiran únicamente sus objetivos. Se utiliza el mismo cálculo astronómico que los perfiles. Si el cálculo solar es desconocido, el objetivo condicionado queda pendiente.

La acción sigue activa, con duración y prioridad intactas durante la espera. Los demás destinatarios actúan normalmente. Si se cancela o caduca antes del anochecer, no se aplica después. Otras acciones y consignas manuales o programadas siguen resolviéndose con las reglas existentes. Las condiciones de activación automática del editor son independientes. Los destinos pendientes aparecen en Estado, Diagnóstico y tarjetas de acciones. La activación manual omite los filtros automáticos, pero no estas condiciones continuas. Las acciones existentes no cambian hasta configurarlas. Esta beta solo implementa la condición solar; se ampliará a otras fuentes en el futuro.

## Compatibilidad

Los antiguos tipos Llegada y Especial se interpretan como Temporal y Ambiente respectivamente, sin cambiar las claves de acciones ni las entidades. Una antigua Llegada con cancelación al abandonar el estado conserva esa excepción hasta desmarcarla. Exporta una copia desde Copias antes de actualizar si necesitas regresar a una versión anterior.

## Entradas físicas y manuales

En **Luces → Pulsadores e interruptores**, pulsa **＋ Asociación** y elige una fuente.

- Para un pulsador, consulta en Herramientas de desarrollador → Estados el atributo `event_type` de la entidad `event.*` o el estado exacto de `sensor.*`. Crea una asociación por gesto. GLM necesita que la fuente distinga los gestos. Un sensor que repite el mismo valor sin cambiar de estado requiere una automatización.
- Para un interruptor o detector, elige un flanco, cualquier cambio o una posición mantenida. Si el dispositivo ya conmuta localmente y la entidad refleja su salida, usa **Seguir estado**. Para una entrada desacoplada puedes usar **Conmutar luz**.
- Para eventos del bus de HA, elige **Automatización HA**. Guarda y usa los dos identificadores del editor en la acción de la automatización. Evita asociar dos veces el mismo evento. No uses como disparador una salida controlada por la propia regla.

```yaml
action: global_lighting_manager.run_input
data:
  entry_id: "sustituir_por_la_instalacion"
  input_id: "sustituir_por_la_asociacion"
```

Elige luz, zona o grupo. Aplicar escena usa la intensidad de una escena predeterminada común, incluidas las excepciones por luz. Las acciones usan sus propios destinos y prioridades. Una acción de tipo evento utiliza la activación de prueba de 30 segundos. Guarda y comprueba **Diagnóstico → Últimas órdenes de entrada**. Una orden aceptada puede quedar subordinada a otra acción. Comprueba también el estado real.

## Duración y recuperación

| Opción | Comportamiento |
|---|---|
| Inmediato | Pulso de un segundo. Una transición larga puede impedir que se alcance la intensidad antes de volver. |
| Siguiente escena | Termina en el próximo cambio calculado. Si falta, permanece hasta una orden manual o Auto. |
| Tras un plazo | De 1 a 604800 segundos. El reinicio conserva la hora de fin. |
| Hasta cancelar | Persiste hasta otra orden manual o Auto. |
| Forzado | Ignora lux, escenas y acciones mientras está activo. Se conserva al reiniciar. Repite el gesto para apagar o usa Apagar o Auto en GLM. |
| Mientras esté en ON u OFF | Se recalcula desde la posición actual. Una orden manual prevalece. Si coinciden varias posiciones se usa la primera por luz. |

Las intervenciones manuales se guardan con su vencimiento absoluto. El último resultado de entrada es temporal y se limpia al recargar o guardar la configuración. Los flancos desde estados desconocidos, restaurados o no disponibles se ignoran, incluido el primer gesto si la fuente aún no tenía estado válido. Una posición mantenida vuelve a evaluarse al recuperar la señal.

Para detectar gestos desde el panel, consulta **Luces → Pulsadores e interruptores → Detectar entrada**. El detector necesita estados o eventos de entidad distinguibles. Para señales del bus usa `run_input` desde una automatización de HA. Los filtros de luminosidad pueden usar umbral único o histéresis y tiempo de permanencia. Las órdenes respetan los permisos y la autoridad externa.
