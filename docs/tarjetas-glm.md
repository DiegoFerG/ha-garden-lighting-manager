# Tarjetas de Jardín y otras instalaciones GLM

Las cuatro tarjetas usan el mismo módulo JavaScript que `custom:glm-actions`. Al instalar una versión que incluya la #8, reinicia Home Assistant, actualiza el parámetro `?v=` del recurso existente `/garden_lighting_manager/glm-actions.js` y recarga el navegador una vez. Evita registrar el módulo dos veces.

En el panel, elige **Editar → Añadir tarjeta**, busca GLM y selecciona la instalación. Si se repite el nombre, usa el identificador de la entrada para distinguirla.

| Tarjeta | Contenido |
| --- | --- |
| `custom:glm-summary` | Modo, encendidas sobre el total, perfil, escena, próxima transición y acciones activas, incluidas las ocultas en accesos rápidos |
| `custom:glm-next-change` | Primer cambio programado de la selección en hora local de Home Assistant, agrupando las luces que coinciden |
| `custom:glm-lights` | Estado, objetivo, origen, fase, potencia disponible y controles individuales |
| `custom:glm-diagnostics` | Incidencias de las luces seleccionadas y avisos generales del motor y los calendarios |

La previsión representa la programación base. Una acción, una orden manual o un bloqueo pueden alterar el brillo efectivo. Mientras una transición sigue en curso, la diferencia de brillo por sí sola no genera una alarma.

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
- En luces, **Mostrar controles** requiere un administrador para enviar órdenes. En modo Control, Encender solicita el brillo manual de la luz, Apagar solicita 0 y Auto retira la orden manual. GLM procesa las tres mediante `garden_lighting_manager.set_light`. Pueden actuar físicamente sobre las luces. Para una primera comprobación usa `controls: false`.

## Validación

Comprueba en móvil y escritorio que la vista previa coincide con el panel guardado después de navegar a otra vista y volver. Compara los horarios con el panel GLM. Prueba los filtros con dos tarjetas independientes y confirma que la tarjeta de acciones conserva su diseño. Con una luz simulada, comprueba los avisos al perder y recuperar la disponibilidad.

## Presentación de las luces desde la beta 8

En el editor de Luces, elige Lista, Cuadrícula o Compacto. Las tarjetas anteriores conservan la lista. En Compacto, despliega Control para acceder a las órdenes. En Cuadrícula, el anillo representa el brillo real y el objetivo se muestra aparte. El número de columnas es un máximo que se adapta al espacio disponible.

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

## Actualizar a la RC.1

Esta candidata conserva el funcionamiento de la beta 8. No requiere recrear tarjetas, cambiar los identificadores de instalación ni modificar las automatizaciones.

1. Guarda una copia de seguridad de Home Assistant y la configuración del panel.
2. En HACS o Marketplace, habilita las versiones preliminares del repositorio e instala `v0.18.0-rc.1`. Reinicia Home Assistant.
3. En **Ajustes → Paneles → Recursos**, edita el módulo JavaScript existente. Las cinco tarjetas comparten una única URL.

   ```text
   /garden_lighting_manager/glm-actions.js?v=0.18.0-rc.1
   ```

4. Recarga el navegador y vuelve a abrir la aplicación móvil. Comprueba en el editor de Luces que aparecen Lista, Cuadrícula y Compacto. El parámetro de la URL renueva la caché. Comprueba la versión instalada en el gestor de actualizaciones.
5. Contrasta los datos del resumen con el panel de GLM. El modo de la instalación y la autoridad efectiva sobre cada luz pueden diferir durante un bloqueo externo. Comprueba que se recupera el control previsto tras el reinicio.

### Validación de la incidencia #8

- En una instalación de Home Assistant con tres luces, el usuario confirmó el funcionamiento de la beta 8 tras configurar la cuadrícula en Android. Se observó la recuperación del control tras el reinicio.
- En Chromium con estados simulados se probaron anchos de 320, 390 y 1280 píxeles, temas claro y oscuro, dos instalaciones con el mismo nombre, filtros de zona y grupo, incorporación de una luz, pérdida y recuperación de disponibilidad y reconexión de las tarjetas. El diagnóstico permaneció oculto durante la transición normal y reapareció al perder la luz.
- Las pruebas del panel comprueban las órdenes simuladas, los bloqueos por permisos y modo, los temporizadores y las lecturas parciales o compartidas de potencia.

### Comprobación tras instalar la candidata

Verifica en móvil y escritorio que se conservan la selección, los alias y las columnas después de cambiar de vista. Revisa la hora local del próximo cambio y el objetivo por luz. Comprueba el diagnóstico primero con la ocultación desactivada. Para probar pérdidas de disponibilidad o enviar órdenes utiliza una instalación de prueba. En modo Control las órdenes pueden actuar sobre dispositivos reales.

Para volver a la beta 8, restaura la copia anterior o selecciona esa versión en el gestor, reinicia y devuelve el recurso a `?v=0.18.0-beta.8`. Recarga los clientes.
