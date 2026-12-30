# Acciones de GLM 0.4

> Documentación de GLM estable [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). Para otras versiones, consulta las notas de versión.

[English](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Actions) · **Español** · [Índice de documentación](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home-es)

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

## Compatibilidad

Los antiguos tipos Llegada y Especial se interpretan como Temporal y Ambiente respectivamente, sin cambiar las claves de acciones ni las entidades. Una antigua Llegada con cancelación al abandonar el estado conserva esa excepción hasta desmarcarla. Exporta una copia desde Copias antes de actualizar si necesitas regresar a una versión anterior.
