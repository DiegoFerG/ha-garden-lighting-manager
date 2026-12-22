# Uso y puesta en servicio

[Acciones y condiciones de activación](Acciones.md)

## Primer arranque

Usa una sola entrada GLM para el conjunto que deba compartir ambientes. El alta inicial exige al menos una luz existente. Se pueden añadir y retirar luces desde el panel. El sensor de resumen cuenta luces encendidas y publica las decisiones en el atributo `decisions`. Las luces desconocidas quedan fuera del recuento. Si no hay observaciones válidas el recuento es desconocido.

**Estado** muestra resultado previsto, brillo informado, origen y próxima transición del perfil. **Diagnóstico** enlaza el historial de cada luz y muestra las últimas 150 modificaciones de objetivo, autoridad u origen en memoria. Para datos de consumo, temperatura y señal utiliza las entidades nativas de cada dispositivo. El registro de HA depende de la configuración local de Recorder.

## Perfiles

Ordena las escenas como un ciclo. En Access, la secuencia es amanecer, ocaso, elevación descendente, noche y corte después de medianoche. En cada hora fija se descartan eventos solares precedentes que habrían ocurrido demasiado tarde. No dupliques horas fijas. El valor de amanecer y ocaso es un desplazamiento en minutos. Los umbrales de elevación se indican en grados. Si no existe un cruce en esa fecha se omite. La programación se calcula con Astral. Las condiciones atmosféricas reales pueden variar.

Cada regla admite excepciones de brillo por luz. El valor 0 siempre apaga. Se limitan los valores positivos al mínimo y máximo configurados. Evita objetivos intermedios en luces que solo admitan encendido y apagado. El perfil Manual o desactivar Horario mantiene el estado base y permite efectos. Desactivar «Enviar órdenes reales» deja al gestor en observación, sin cambiar la salida existente.

## Ambientes y especiales

Un ambiente se mantiene hasta cancelar o vencer. Duración cero indica sesión indefinida, salvo Llegada, que requiere duración positiva. Las duraciones se fijan al activar, cambiar la definición no alarga una sesión ya iniciada. Deshabilitar o borrar el efecto retira su sesión. Los interruptores retirados pueden quedar no disponibles en el registro de HA. Cancela efectos antes de modificar sus participantes si quieres evitar cambios en directo.

«Todas las luces» incluye futuras altas. Si se desactiva, solo participan las luces con valor explícito. En la matriz Asignaciones, vacío hereda el criterio y el brillo de la función, −1 excluye y 0 fuerza apagado. Las excepciones de bloqueo permiten, por ejemplo, inhibir Llegada junto a la piscina solo durante la película.

En **Acciones**, abre el ambiente que debe prevalecer y pulsa **Bloqueos → + Añadir bloqueo**. Elige el ambiente que quieres inhibir y selecciona todas las luces compartidas o una luz concreta. Puedes marcar otras luces en la regla. El bloqueo global conserva la selección individual por si vuelves a desactivarlo. **Quitar bloqueo** elimina ambas opciones. Guarda los cambios.

Los efectos se resuelven por prioridad de 1 a 79, instante de inicio e ID. Los bloqueos se aplican por luz entre efectos participantes. Evita bloqueos recíprocos. Una orden manual prevalece sobre ambientes normales hasta su caducidad. Llegada puede suspenderla. Apagar manualmente durante Llegada excluye esa luz del refuerzo sin interrumpir las demás. El botón Auto retira la anulación individual y deja que se resuelvan los ambientes vigentes. El apagado manual vence al amanecer. El encendido vence al siguiente corte fijo a cero o al amanecer. Para el adaptador opcional, accionar el interruptor local también produce una orden manual.

El disparador opcional compara el estado interno exacto, por ejemplo `binary_sensor.example` y `on`. Solo cuenta una transición conocida. Se puede cancelar al salir de ese estado. Para otras condiciones, utiliza los interruptores o esta acción en una automatización de HA con los identificadores de los atributos del interruptor.

```yaml
action: garden_lighting_manager.set_effect
data:
  entry_id: REEMPLAZAR
  effect: arrival
  active: true
```

Usa `active: false` para cancelar. Un ON repetido no reinicia la cuenta atrás. Los vencimientos son absolutos. Al reiniciar se descartan sesiones vencidas. Una sesión activa puede volver a aplicarse tras recuperar la autoridad.

## Copias y cambios

Descarga la configuración antes de editar. La copia contiene asignaciones e identificadores privados, sin las sesiones operativas. Pega el JSON en Copias y previsualiza para cargar un borrador con todos los controles reales desmarcados. Revisa y guarda. Para borrar un perfil en uso, reasigna primero las luces. Si otra pestaña guardó antes, descarta el borrador y vuelve a leer los datos. La configuración y el estado operativo se guardan mediante Store de HA. Eliminar la entrada elimina sus datos guardados.

## Modo general y paneles externos

Cada instalación guarda su modo al reiniciar. Las nuevas empiezan en Observación. Al actualizar desde una versión sin selector, si alguna luz ya tenía permiso real se conserva Control. El respaldo externo es opcional.

- **Observación** (`observe`) calcula objetivos y simula acciones.
- **Control** (`control`) permite enviar órdenes solo a luces autorizadas. Para añadir permisos pasa antes a Observación o Inhibido. Al activar Control se vuelven a comprobar las luces y se eliminan las anulaciones simuladas sin contacto físico.
- **Inhibido** (`inhibited`) suspende nuevas órdenes y mantiene los cálculos y temporizadores. Una orden ya enviada puede terminar. Inhibir no apaga las luces ni transfiere el control al respaldo.

En otro panel añade el selector **GLM … Mode** y los sensores de la misma instalación mediante el selector de entidades de Home Assistant. Usa los identificadores asignados en tu instalación. El selector puede activar Control sin la confirmación visual de GLM. Limita el acceso a usuarios de confianza.

**Healthy** indica que el último ciclo terminó correctamente hace menos de 90 segundos. La supervisión comprueba el motor cada 10 segundos mientras HA funciona. No sustituye a una supervisión independiente si cae HA. **Last cycle** y **Cycle duration** muestran la hora y duración en milisegundos. **Errors** suma luces con incidencias, calendarios fallidos y un punto si el motor no está sano.

**Ready** indica si se cumplen las condiciones para entrar en Control. Requiere un motor sano, al menos una luz autorizada, todas las autorizadas preparadas y ninguna sesión activa. Es normal que esté apagado durante una acción. Comprueba en Diagnóstico los motivos por luz y revisa manualmente las automatizaciones externas. GLM no puede garantizar que otro sistema no escriba sobre la misma luz.

## Control real y reversión

1. Prueba en observación y compara el programa con la instalación existente. Los botones simulan cambios de objetivo sin modificar la intensidad real. Cancela todas las sesiones antes de habilitar una luz.
2. Si el dispositivo tiene controlador externo, configura la entidad de autoridad y el estado exacto que indica permiso para HA. Sin entidad configurada no se aplica bloqueo externo. Desconocido, no disponible o discrepancia respecto al estado exigido bloquean las órdenes. No uses un sensor de autoridad que indique HA mientras falte información de respaldo.
3. Retira esa luz de las escrituras de automatizaciones anteriores antes de habilitarla en GLM. Conserva los enclavamientos físicos y la supervisión de comunicaciones independientes. Cambiar de perfil no altera el respaldo.
4. En Observación autoriza una única luz de prueba, guarda y revisa Diagnóstico. Activar Control puede enviar órdenes inmediatamente. Observa manual, Auto, cambio de escena, horario nocturno, llegada, cancelación, pérdida de autoridad y retorno. Un cambio directo desde la tarjeta nativa de la luz puede ser corregido en el siguiente recálculo. Usa los controles de GLM para anulaciones duraderas.
5. Para volver atrás, selecciona Inhibido, termina las sesiones, revisa el estado físico, desmarca el control real y guarda antes de recuperar la automatización anterior. No retires la integración con una sesión activa. Un fallo del componente por sí solo no garantiza que otro controlador detecte la caída.
