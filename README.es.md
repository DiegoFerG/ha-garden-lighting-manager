# Global Lighting Manager · GLM

Gestos de entradas físicas y condiciones de luminosidad, permisos por luz, revisión y recuperación de configuración, historial de decisiones, sensores públicos y monitorización energética opcional. Activa Energía en GLM para usar `custom:glm-energy`.

[English](README.md) · **Español** · [Índice de documentación](docs/es/index.md) · [Roadmap hacia 1.0](ROADMAP.es.md) · [Contribuciones](CONTRIBUTING.es.md) · [MIT](LICENSE)

[Wiki](https://github.com/DiegoFerG/ha-global-lighting-manager/wiki/Home-es) · [Comunidad](https://github.com/DiegoFerG/ha-global-lighting-manager/discussions) · [Incidencias y propuestas](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/new/choose) · [Historial de cambios](CHANGELOG.es.md) · [Versiones](https://github.com/DiegoFerG/ha-global-lighting-manager/releases) · [Seguridad](SECURITY.md) · [Código de conducta](CODE_OF_CONDUCT.md)

[Acciones y condiciones de activación](docs/Acciones.md)

Integración personalizada para Home Assistant con perfiles solares y horarios, ambientes y acciones temporales. Las luces se gestionan individualmente mediante entidades `light` o relés `switch` elegidos expresamente. No exige una marca concreta ni un servidor adicional.

**Rama de desarrollo: 0.21.0-beta.12 (beta candidata).** Última estable pública: 0.20.0. En esta rama consulta la [guía bilingüe de validación 0.21](docs/validation-021.md). El inglés es el idioma predeterminado; el español se selecciona según el idioma del frontend de Home Assistant. La primera incorporación propuesta al catálogo por defecto del Marketplace será la 0.21.0 estable, bilingüe y validada.

**0.20.0 · Versión estable de Garden (histórica).** Empieza en observación. En ese modo el panel muestra objetivos y permite simular sesiones sin enviar órdenes. Las pruebas locales usan dispositivos simulados. Las pruebas de campo cubren el control de tres luces, el reinicio de HA, la recuperación de autoridad y una jornada prolongada por calendario.
En **Luces → Confirmación y avisos** configura la espera, los reintentos y las notificaciones. Consulta la [guía de paneles externos y pruebas](docs/Guia.md#control-desde-otro-panel) antes de activar Control.

En **Estado** y **Diagnóstico** elige Observación, Control o Inhibido. Control requiere permisos individuales y puede actuar de inmediato. Al actualizar, las instalaciones con luces ya autorizadas conservan el control. El respaldo es opcional. Para integrar otro panel, consulta el selector de modo y los sensores en la [guía](docs/Guia.md).


En **Luces**, busca por nombre o entidad y combina zonas y grupos. Pulsa **Ver todas** para limpiar los filtros. Despliega cada luz para editarla. En **Perfiles**, los valores heredados muestran su origen. Un cero explícito apaga la luz o hace inmediato el cambio de brillo. En **Asignaciones**, desplaza la tabla manteniendo visibles los nombres. **Diagnóstico** permite desplegar cada luz y el registro reciente.

En **Acciones**, pulsa **Buscar** para elegir una entidad por nombre o ID. La acción abierta muestra el estado actual y evalúa las condiciones del borrador cada segundo sin ejecutar la acción. En una acción temporal, el disparador debe cambiar al estado indicado cuando se cumplan las condiciones. **Diagnóstico** se actualiza cada cinco segundos salvo si hay cambios sin guardar. Muestra el último resultado automático registrado por acción desde la carga de la integración. Los resultados se mantienen en memoria y se descartan al editar la acción. Una sesión activa puede quedar inhibida en una luz concreta.

## Condiciones combinadas

En **Perfiles → Aplicar según → Condiciones combinadas** puedes mezclar días de la semana, fechas, periodos y calendarios en grupos anidados. **Y** exige todas las reglas, **O** acepta cualquiera y **NO** exige que ninguna se cumpla. Cada condición de calendario permite filtrar el título, consultar el día siguiente y exigir que no haya evento coincidente. Un calendario inaccesible da un resultado desconocido, incluso al negar la condición. La programación solo se aplica si el conjunto da verdadero.

### Noche prolongada

1. Edita la programación existente de viernes y sábado. Cambia a Condiciones combinadas y pulsa **Plantilla · Noche prolongada**. Conserva sus escenas, incluida la de madrugada con **Día siguiente**.
2. En la primera fila de calendario selecciona los festivos. En las otras dos selecciona los calendarios de trabajo de cada persona. Si compartís calendario, usa filtros de título distintos. Cada turno debe figurar como evento en la fecha de trabajo. Se cuentan todos los días ocupados por el evento.
3. Deshabilita cualquier programación independiente de víspera que prolongue la noche por sí sola. Comprueba que la predeterminada contiene el apagado habitual y guarda.

Ejemplo con apagado habitual a las 00:15 y prolongado a las 02:00. El viernes, el sábado o la víspera de un festivo se prolonga la iluminación solo si ambos calendarios laborales están libres al día siguiente. Si trabaja alguien, se sigue la programación que corresponda entre las demás habilitadas. Las excepciones de mayor prioridad pueden prevalecer. El día de referencia sigue siendo el de inicio de la jornada tras pasar medianoche.

## Festivos, vísperas y vacaciones

En **Perfiles**, duplica una programación para conservar sus escenas. En **Aplicar según** elige una opción.

- **Días de la semana** conserva el reparto semanal habitual.
- **Fecha o periodo** admite un día, un intervalo con ambos extremos incluidos y repetición anual por mes y día. Deja el final vacío para un solo día. Con repetición anual puedes cruzar de diciembre a enero.
- **Calendario de Home Assistant** usa cada día local ocupado por un evento. Puedes filtrar por parte del título sin distinguir mayúsculas. **Aplicar la víspera** adelanta un día cada fecha del evento. Usa un calendario de festivos o un filtro específico para evitar que una cita cualquiera cambie la iluminación.

Por ejemplo, duplica Fin de semana, elige el calendario de festivos y activa la víspera. Si el miércoles es festivo, la jornada del martes puede terminar el miércoles a las 02:00 con **Día siguiente**. Las excepciones sustituyen la programación completa de la jornada. Gana la excepción con mayor prioridad (1–100) y, en empate, la primera de la lista. Esta prioridad es independiente de las acciones.

GLM consulta `calendar.get_events` cada 15 minutos y al cambiar la entidad. Las fechas y títulos solo se conservan en memoria. Si falla la consulta, el panel avisa, se omite ese calendario y se reintenta al cabo de un minuto. Siguen disponibles las demás excepciones y la semana habitual.

## Transiciones por escena

Cada escena permite definir de 0 a 300 segundos. **Transición por luz** tiene preferencia, seguida de la transición de la escena y del valor de **Luces**. Deja el campo vacío para heredar. Cero solicita un cambio inmediato. Las acciones conservan su propia transición. En **Diagnóstico** se muestra el tiempo solicitado. La ejecución depende del dispositivo.

Antes de actualizar, exporta la configuración desde **Copias**. Para volver a una versión anterior, restaura la copia correspondiente. Las versiones antiguas desconocen los criterios de excepción.

## Instalación

> **¿Vienes de Garden?** Global utiliza un nuevo dominio de Home Assistant. No actualices directamente. Sigue la [guía de migración Garden → Global](docs/migracion-global.md) antes de desinstalar Garden o instalar la versión de pruebas.

1. En Home Assistant 2026.11 o posterior, abre **Ajustes → Marketplace → Repositorios personalizados** y añade `https://github.com/DiegoFerG/ha-global-lighting-manager` como **Integración**. Descarga Global Lighting Manager. GLM aún no figura en el catálogo predeterminado. En versiones anteriores que utilizan HACS, sigue el mismo procedimiento desde HACS. [Abrir en Marketplace o HACS](https://my.home-assistant.io/redirect/hacs_repository/?owner=DiegoFerG&repository=ha-global-lighting-manager&category=integration).
2. Alternativa manual, sin Marketplace ni HACS. Copia únicamente la carpeta [custom_components/global_lighting_manager](custom_components/global_lighting_manager) dentro de `/config/custom_components/` y comprueba que existe `/config/custom_components/global_lighting_manager/manifest.json`.
3. Reinicia Home Assistant. En **Ajustes → Dispositivos y servicios → Añadir integración**, busca Global Lighting Manager. Elige un nombre y una selección de luces.
4. Abre **GLM** en la barra lateral desde una cuenta administradora. Recarga el navegador si tenías la sesión abierta. Comprueba los estados en observación.
5. Antes de activar el control, revisa individualmente los permisos de escritura, los límites del regulador y las automatizaciones que ya controlan cada luz. [Procedimiento de prueba y reversión](docs/Guia.md).

Si actualizas desde 0.1.0, se conserva la entrada y se inicializan las luces originales en observación. No hay migración automática de programas externos.

## Ejemplo rápido

1. En **Perfiles**, revisa el ejemplo Access. Cambia las horas y los brillos a tu gusto.
2. En **Acciones**, crea «Peli en la piscina» con prioridad 60, duración 180 minutos y todas las luces al 5 %.
3. En **Asignaciones**, fija una luz al 0 % para apagarla y otra al 10 %. En Arrival asigna un 75 % a la segunda y excluye la primera con −1.
4. Guarda y abre **Estado**. Inicia la película y después Arrival. El segundo objetivo pasa del 10 al 75 %. Cancela Arrival y comprueba que recupera el 10 %. Al acabar la película se recalcula el perfil vigente.
5. Para Android Auto, elige el interruptor de Arrival en los favoritos de la aplicación Companion. Su nombre depende de la entrada de GLM.

## Zonas y grupos

En **Zonas y grupos** crea zonas por ubicación y grupos por función. Marca los miembros de cada conjunto y guarda. Una luz admite varias zonas y grupos. Estas etiquetas solo organizan las luces en GLM. No cambian el cableado, el controlador ni los permisos de envío de órdenes.

- Despliega las zonas físicas en el árbol alfabético. Usa **Nueva subzona** o selecciona una zona superior en su editor. Una zona superior incluye automáticamente sus descendientes; las luces compartidas cuentan una vez.
- En un grupo funcional, marca **Zonas completas** y las luces individuales adicionales. La pertenencia se actualiza al cambiar las zonas vinculadas e incluye sus descendientes. No se puede borrar una zona vinculada hasta desvincularla del grupo.
- En **Estado** filtra las tarjetas sin cambiar las acciones. Desmarca los filtros para ver todas las luces.
- En **Acciones → Destinatarios → Zonas y grupos** selecciona una o varias zonas o grupos. Basta coincidir con una opción de cada categoría seleccionada. Por ejemplo, Piscina y Grupo 2 incluye solo los miembros de ese grupo dentro de la piscina. Una luz que coincide varias veces se procesa una sola vez.
- Al guardar cambios de miembros se recalculan también las acciones en curso. Los ajustes individuales se conservan y solo se aplican dentro de la selección. Al volver al modo individual o global vuelven a contar todos los ajustes guardados. Desvincula las acciones antes de eliminar una zona o grupo.
- **Aplicar perfil** copia la asignación a las luces seleccionadas en ese momento. Revisa la lista y pulsa **Guardar**. Cada luz mantiene un solo perfil aunque pertenezca a varios grupos. El horario y los permisos de control no cambian.
- Exporta una copia antes de actualizar. Las configuraciones anteriores se admiten sin crear grupos automáticamente. Para volver a una versión anterior restaura también su configuración.

## Programaciones semanales

En **Perfiles**, la programación predeterminada conserva las escenas existentes. Pulsa **Nueva programación** para partir de una copia independiente o duplica una variante. Ponle un nombre, selecciona los días y ajusta las escenas. Cada día admite una sola variante habilitada por perfil. Al deshabilitarla, los días libres vuelven a la predeterminada.

Para apagar a las 00:15 salvo las noches del viernes y el sábado, mantén el apagado predeterminado a las 00:15 y selecciona **Día siguiente**. Crea una variante para **V y S** con apagado a las **02:00 del día siguiente**. Guarda y comprueba en **Estado** el próximo cambio. La noche del sábado termina así el domingo a las 02:00.

Las horas fijas usan la zona horaria de Home Assistant. **Automático por orden** conserva la interpretación anterior de medianoche. Para evitar ambigüedades, indica el día explícitamente y ordena las escenas por hora de ejecución. Al cambiar al horario de verano, las 02:00 inexistentes en Madrid se ejecutan a las 03:00. En otoño se usa la primera aparición de las 02:00.

## Alcance

- Colecciones dinámicas de escenas y efectos, asignación individual o global, excepciones, prioridades y bloqueos selectivos.
- Hora fija, amanecer, ocaso y elevación solar en ambas direcciones. El calendario usa la ubicación y la zona horaria configuradas en HA.
- Acciones manuales, disparadores por estado y servicio para automatizaciones de HA. Persistencia de configuraciones y vencimientos.
- Panel, sensor de diagnóstico, interruptores por efecto, control condicionado por entidad de autoridad y [adaptador opcional para un regulador Shelly independiente](extras/shelly/README.md).

El panel GLM es administrativo. Se pueden usar los interruptores de efecto desde otros paneles de HA, según los permisos de cada usuario. No publiques exportaciones de tu instalación ni secretos.

## Acciones rápidas dinámicas y escenas

En **Acciones → Editar** puedes cambiar el nombre, icono MDI, color, orden visual (0–9999, menor primero) y visibilidad. A igualdad de orden se mantiene la secuencia de configuración. Ocultar conserva el interruptor, las sesiones y los disparadores. La prioridad sigue siendo independiente. En **Perfiles**, cada escena admite su propio icono y color. **Usar tema** quita el color personalizado.

Para probar la tarjeta en paralelo, conserva las tarjetas anteriores. Tras actualizar y reiniciar Home Assistant, registra una vez el recurso de tipo **Módulo JavaScript** en los recursos de los paneles.

`/global_lighting_manager/glm-actions.js?v=0.21.0-beta.12`

En Herramientas de desarrollador → Estados, copia el atributo `entry_id` de un interruptor de GLM. Añade una tarjeta manual por instalación.

```yaml
type: custom:glm-actions
entry_id: "SUSTITUIR_POR_EL_ENTRY_ID"
```

La tarjeta descubre los interruptores con `glm_action` y muestra los habilitados, disponibles y visibles de esa instalación. Usa `action_name`, `icon`, `icon_color`, `display_order`, `display_index`, `quick_visible`, `action_kind` y `end` (segundos Unix). Pulsar ejecuta o cancela la acción, incluidos los ensayos de 30 s de acciones por evento. En Control puede actuar sobre luces reales.

El atributo `decisions` del sensor incluye por luz `scene_icon`, `scene_icon_color`, `next_icon` y `next_icon_color`. Los valores vacíos o nulos indican el aspecto predeterminado. Se conserva el formato de `upcoming`.

### Acciones ocultas y editor visual

En Estado, pulsa **Todas las acciones** para acceder temporalmente a las habilitadas. **Solo rápidas** recupera la vista habitual. Una acción oculta que esté activa aparece aparte hasta que se cancele o caduque. En **Acciones**, el ojo tachado identifica las ocultas. La fila plegada permite activar, probar durante 30 segundos o cancelar. Guarda o descarta las ediciones pendientes antes de ejecutar. En modo Control estos botones pueden actuar sobre las luces.

Tras actualizar, reinicia Home Assistant. GLM actualiza el recurso existente gestionado desde la interfaz. Si usas YAML, cambia el sufijo a `?v=0.21.0-beta.12`. Recarga el navegador. Conserva el YAML de la tarjeta y abre su editor visual. Para crear una nueva, busca **GLM · Global Lighting Manager** en el selector de tarjetas. Selecciona la instalación por nombre. Si hay nombres repetidos, comprueba el identificador que aparece junto al nombre.

Cada tarjeta conserva su propio diseño. **Restablecer diseño** mantiene la instalación y las opciones de la cuadrícula. La altura es mínima para que quepan los nombres largos. Si omites los tamaños de texto, se usan los del tema. Ejemplo opcional de diseño con fondo de acción activa en el color principal del tema.

```yaml
type: custom:glm-actions
entry_id: "SUSTITUIR_POR_EL_ENTRY_ID"
columns: 2
button_height: 110
icon_size: 36
name_size: 16
status_size: 13
active_background: true
```

## Tarjetas de Lovelace

[Guía de resumen, próximo cambio, luces, diagnóstico y cronología](docs/tarjetas-glm.md). Las seis tarjetas (resumen, próximo cambio, luces, diagnóstico y cronología) comparten recurso con Acciones rápidas. Para renovar la caché, utiliza `?v=0.21.0-beta.12`.

[Actualización y validación de la versión estable](docs/tarjetas-glm.md#actualizar-a-la-versión-estable).

## Disponibilidad y autoridad

En **Luces → Confirmación y avisos**, la tolerancia de avisos controla la espera por indisponibilidad. El bloqueo sigue siendo inmediato. Consulta la [guía de disponibilidad y autoridad](docs/disponibilidad.md) para interpretar los grupos, sensores y registros.

## Notas avanzadas

- Los administradores pueden usar `global_lighting_manager.set_light`, `global_lighting_manager.retry_light` y `global_lighting_manager.set_panel_visible`. El acceso directo al panel en `/global-lighting` sigue disponible cuando se oculta la entrada lateral. Los paneles externos pueden usar el selector Mode (`observe`, `control`, `inhibited`), Healthy, Ready, Last cycle, Cycle duration y Errors.
- El perfil Access de ejemplo usa amanecer, ocaso, cruce solar descendente de −6°, 23:15 y 00:15. Las prioridades desempatan por inicio más reciente y después por ID; la autorización y los bloqueos se siguen aplicando. Un objetivo vacío hereda la selección, −1 excluye y 0 apaga expresamente. Una llegada puede suspender temporalmente un apagado manual anterior; las opciones de reinicio dependen de la acción. Al cancelar se recalcula cada luz participante de forma independiente.
- Los interruptores de efecto exponen `entry_id` y `effect` para la acción administrativa `global_lighting_manager.set_effect`, que admite el booleano `active`. Los disparadores opcionales responden a transiciones, no al estado inicial desconocido o no disponible. Usa automatizaciones de Home Assistant para condiciones avanzadas. Una condición de autoridad vacía permite el control si se han autorizado órdenes reales; una condición configurada debe coincidir exactamente. Detén las acciones activas antes de cambiar de controlador.
- Las importaciones deshabilitan inicialmente el envío de órdenes; desactiva el control antes de desinstalar. HA no proporciona por sí mismo respaldo físico. El ejemplo Shelly es opcional, experimental y para reguladores independientes. No sustituye un script de arbitraje de PLC existente. Conserva las credenciales de los dispositivos únicamente en tus secretos locales.
- Para la tarjeta de acciones rápidas, las opciones visuales incluyen `columns` (1–6), `button_height` (mínimo, 64–300 px), `icon_size` (16–96 px), `name_size` (10–36 px), `status_size` (10–32 px) y `active_background` (booleano). La tarjeta de luces ofrece lista, cuadrícula, compacta y ultracompacta. Una lectura parcial de potencia solo incluye los medidores que informan datos.
- La tolerancia de aviso admite 0–300 segundos (0 por defecto) y retrasa únicamente los avisos consolidados de indisponibilidad. No altera los contadores ni el bloqueo inmediato por pérdida de autoridad. El atributo `availability` distingue luces ausentes, grupos de autoridad, bloqueos y fallos de entrega.
