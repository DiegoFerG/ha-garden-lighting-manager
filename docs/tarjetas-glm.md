# Tarjetas de Jardín y otras instalaciones GLM

Gestos de entradas físicas y condiciones de luminosidad, permisos por luz, revisión y recuperación de configuración, historial de decisiones, sensores públicos y monitorización energética opcional. Activa Energía en GLM para usar `custom:glm-energy`.

[English](en/lovelace-cards.md) · **Español** · [Índice de documentación](es/index.md)

Todas las tarjetas GLM usan el mismo módulo JavaScript que `custom:glm-actions`. Después de instalar GLM, reinicia Home Assistant, actualiza el parámetro `?v=` del recurso existente `/global_lighting_manager/glm-actions.js` y recarga el navegador una vez. Evita registrar el módulo dos veces.

En el panel, elige **Editar → Añadir tarjeta**, busca GLM y selecciona la instalación. Si se repite el nombre, usa el identificador de la entrada para distinguirla.

| Tarjeta | Contenido |
| --- | --- |
| `custom:glm-summary` | Modo, encendidas sobre el total, perfil, escena, próxima transición y acciones activas, incluidas las ocultas en accesos rápidos |
| `custom:glm-next-change` | Primer cambio programado de la selección en hora local de Home Assistant, agrupando las luces que coinciden |
| `custom:glm-lights` | Estado, objetivo, origen, fase, potencia disponible y controles individuales |
| `custom:glm-diagnostics` | Incidencias de las luces seleccionadas y avisos generales del motor y los calendarios |
| `custom:glm-timeline` | Previsión de solo lectura de la programación para las luces seleccionadas en 12, 24 o 48 horas |
| `custom:glm-actions` | Acciones rápidas |
| `custom:glm-energy` | Registro energético opcional y detalle por periodo |
| `custom:glm-interventions` | Intervenciones activas y vencimientos |
| `custom:glm-decisions` | Decisiones recientes del historial |

La previsión representa la programación base. Una acción, una orden manual o un bloqueo pueden alterar el brillo efectivo. Mientras una transición sigue en curso, la diferencia de brillo por sí sola no genera una alarma.

## Idioma

Las tarjetas GLM y sus editores visuales leen el idioma del frontend de Home Assistant del usuario actual (`hass.language`). Las variantes de español (como `es`) muestran etiquetas en español; los demás idiomas utilizan inglés como respaldo. No es necesario instalar otra versión, seleccionar un idioma por tarjeta ni duplicar el panel. Las fechas, horas y valores numéricos se formatean según el idioma del frontend cuando corresponde; los cambios previstos usan la zona horaria configurada en Home Assistant.

Los nombres de luces y alias, acciones, escenas y títulos personalizados se conservan tal y como están guardados. El catálogo de tarjetas muestra nombres o descripciones bilingües. Al cambiar el idioma de Home Assistant del usuario, las etiquetas se actualizan cuando se refresca el estado del frontend; si es necesario, recarga el panel. El código admite estos dos idiomas y no traduce automáticamente a otras lenguas.

## Configuración

Combina zona y grupo para ver su intersección. Deja vacía la selección individual para incluir futuras altas. Los filtros se aplican a las luces y a las acciones que tienen destinatarios en la selección. Los avisos del motor y el modo corresponden a toda la instalación.

Ejemplo para una tarjeta manual. Sustituye los identificadores por los de tu instalación o elígelos en el editor.

```yaml
type: custom:glm-lights
entry_id: "ID_DE_INSTALACION"
title: Terraza
size: 16
color: "#03a9f4"
details: true
controls: false
lights:
  - light.farol
power_entities:
  light.farol: sensor.farol_potencia
```

- El editor permite ajustar el título, el tamaño del texto, el color del título y el detalle. Restablecer el diseño conserva los filtros.
- La potencia se detecta si hay un único sensor en W del mismo dispositivo. Usa `power_entities` en YAML para indicar un sensor concreto si hay varios. También se admiten los atributos de luz `power_w` y `current_power_w`.
- En diagnóstico, activa **Ocultar sin incidencias** (`hide_ok: true`) para ocultar el contenido cuando no haya avisos. Desactiva esta opción para comprobar la tarjeta.
- En luces, **Mostrar controles** requiere un administrador para enviar órdenes. En modo Control, Encender solicita el brillo manual de la luz, Apagar solicita 0 y Auto retira la orden manual. GLM procesa las tres mediante `global_lighting_manager.set_light`. Pueden actuar físicamente sobre las luces. Para una primera comprobación usa `controls: false`.

### Cronología

Selecciona **GLM · Cronología / Timeline** en el selector de tarjetas. Elige un horizonte de 12, 24 o 48 horas y, opcionalmente, filtra por zona, grupo o luces individuales. La tarjeta anticipa la programación base, no las futuras intervenciones manuales ni las anulaciones activas. Agrupa los intervalos coincidentes conservando el nivel individual de cada luz, incluido cero. Una consulta de calendario no disponible puede dejar la previsión en estado incierto.

```yaml
type: custom:glm-timeline
entry_id: "ID_DE_INSTALACION"
hours: 24
details: true
```

## Validación

Comprueba en móvil y escritorio que la vista previa coincide con el panel guardado después de navegar a otra vista y volver. Compara los horarios con el panel GLM. Prueba los filtros con dos tarjetas independientes y confirma que la tarjeta de acciones conserva su diseño. Con una luz simulada, comprueba los avisos al perder y recuperar la disponibilidad.

## Presentación de las luces

En el editor de Luces, elige Lista, Cuadrícula, Compacto o Ultracompacto. Las tarjetas anteriores conservan la lista. En Compacto, despliega Control para acceder a las órdenes. En Cuadrícula, el anillo representa el brillo real y el objetivo se muestra aparte. En Cuadrícula y Ultracompacto, el número de columnas es un máximo que se adapta al espacio disponible. El valor YAML de Ultracompacto es `view: ultra`.

En Nombres e iconos por luz puedes escribir un alias y un icono MDI para cada entidad. Dejar un campo vacío recupera el valor de Home Assistant. Los cambios solo afectan a esa tarjeta.

```yaml
type: custom:glm-lights
entry_id: "ID_DE_INSTALACION"
view: grid
columns: 3
size: 14
on_color: "#ffb300"
controls: false
light_names:
  light.farol: "Farol 001"
light_icons:
  light.farol: mdi:outdoor-lamp
```

El resumen añade una etiqueta de modo, iconos de escenas y acciones, y la cuenta atrás de la siguiente transición. La potencia se calcula en W para la selección. Cuando faltan lecturas se indica la cobertura parcial. Un mismo sensor compartido se suma una sola vez. Si el medidor incluye otras cargas, su lectura corresponde al circuito completo. Sin mediciones se muestra un guion.

<a name="actualizar-a-la-versión-estable"></a>

## Actualizar Global

Las actualizaciones dentro de una misma instalación Global conservan la configuración de las tarjetas. Una reinstalación desde Garden genera un nuevo ID de entrada: selecciona la instalación nueva en cada tarjeta y actualiza las referencias externas. Consulta la [guía de migración](migracion-global.md).

1. Guarda una copia de seguridad de Home Assistant y la configuración del panel.
2. En HACS o Marketplace, instala `v0.21.0-beta.7`. Reinicia Home Assistant.
3. En **Ajustes → Paneles → Recursos**, edita el módulo JavaScript existente. Las seis tarjetas (incluidas las acciones rápidas) comparten una única URL.

   ```text
   /global_lighting_manager/glm-actions.js?v=0.21.0-beta.7
   ```

4. Recarga el navegador y vuelve a abrir la aplicación móvil. Comprueba en el editor de Luces que aparecen Lista, Cuadrícula, Compacto y Ultracompacto. El parámetro de la URL renueva la caché. Comprueba la versión instalada en el gestor de actualizaciones.
5. Contrasta los datos del resumen con el panel de GLM. El modo de la instalación y la autoridad efectiva sobre cada luz pueden diferir durante un bloqueo externo. Comprueba que se recupera el control previsto tras el reinicio.

### Validación de la incidencia #8

- En una instalación de Home Assistant con tres luces, el usuario confirmó el funcionamiento de la cuadrícula tras configurar la cuadrícula en Android. Se observó la recuperación del control tras el reinicio.
- En Chromium con estados simulados se probaron anchos de 320, 390 y 1280 píxeles, temas claro y oscuro, dos instalaciones con el mismo nombre, filtros de zona y grupo, incorporación de una luz, pérdida y recuperación de disponibilidad y reconexión de las tarjetas. El diagnóstico permaneció oculto durante la transición normal y reapareció al perder la luz.
- Las pruebas del panel comprueban las órdenes simuladas, los bloqueos por permisos y modo, los temporizadores y las lecturas parciales o compartidas de potencia.

### Comprobación tras instalar la versión estable

Verifica en móvil y escritorio que se conservan la selección, los alias y las columnas después de cambiar de vista. Revisa la hora local del próximo cambio y el objetivo por luz. Comprueba el diagnóstico primero con la ocultación desactivada. Para probar pérdidas de disponibilidad o enviar órdenes utiliza una instalación de prueba. En modo Control las órdenes pueden actuar sobre dispositivos reales.

Para volver a la versión anterior, restaura la copia previa y recupera la URL del recurso correspondiente. Recarga los clientes.
