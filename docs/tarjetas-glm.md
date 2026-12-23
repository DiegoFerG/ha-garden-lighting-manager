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
