# Datos públicos de GLM · versión 1

[English](en/public-data.md) · **Español** · [Índice](es/index.md)

Usa los identificadores reales de las entidades de tu instalación. Ambos sensores exponen `schema_version: 1` y `entry_id`. Los cambios compatibles pueden añadir campos. Cambiar el significado o eliminar campos requiere otra versión. Los tiempos absolutos son segundos Unix UTC, las transiciones se miden en segundos y los brillos en porcentaje. Un valor nulo indica que falta el dato o no se aplica. Cero de brillo significa apagado. Los datos se calculan localmente y leerlos no ejecuta órdenes.

## Overview

- Estado con el ID de la única escena base, `multiple` para varias o desconocido sin escena. `current` contiene la escena única o null. `scenes` enumera las bases activas con `profile_id, profile, program, id, name, icon, color, start, next, count`. El ID de regla es estable en su programación. `program` es el nombre de la excepción o null para la predeterminada. `next` de la escena indica la próxima transición programada. En el resumen es la primera transición o caducidad conocida.
- `lights[entity_id]` incluye `profile_id, program, scene_id, scene, scheduled, actual, target, source, name, effective, gate, authority, allowed, forced, policy, delivery, end, next, actions, incident`. `source` es profile, hold, manual o el ID de acción. `effective` distingue profile, hold, manual, forced, action, external y blocked. El permiso configurado es `allowed`. Consulta `gate` y `delivery` para conocer si se pudo actuar. Una lectura coincidente puede estar confirmada aunque no haya hecho falta enviar ninguna orden.
- En 0.21 se añaden `profile, scheduled_enabled, next_scene_at, next_target, reasons` por luz. `next_scene_at` solo incluye cambios programados; `next` también puede incluir vencimientos.
- `zones[id]` y `groups[id]` contienen `name, total, known, on, actual, target, target_known, actions, next, incidents`. Las zonas exponen además `parent` (vacío en raíz); los grupos, `zone_ids` con las zonas vinculadas explícitamente. Los miembros efectivos incluyen descendientes y luces individuales. El sensor resumen clásico expone `zone_parents`, `group_zones` y los miembros efectivos en `collections`. Cada miembro cuenta una vez por colección. No sumes colecciones solapadas. Las medias excluyen valores ausentes, cuentan los ceros y devuelven null sin muestras. `known` y `target_known` indican la cobertura. `actions` enumera los ID de las acciones candidatas sin inhibición explícita.

## Scene catalog

El estado cuenta las escenas configuradas. `scenes` lista `profile_id, profile, program, id, name, enabled, icon, color, level, overrides, transition, transitions`. Los mapas de excepciones usan el ID de entidad. Sin transición propia se hereda la de la luz. El catálogo se actualiza al cambiar de revisión y se mantiene separado de las lecturas dinámicas. Los atributos extensos de los dos sensores se excluyen del historial de Recorder.

## Ejemplos

En una tarjeta Markdown de Home Assistant, sustituye el ID del sensor.

```jinja
{% set s = 'sensor.glm_jardin_overview' %}
{% set c = state_attr(s, 'current') %}
{% set l = (state_attr(s, 'lights') or {}).get('light.jardin_o01') %}
{% if c %}<ha-icon icon="{{ c.icon or 'mdi:lightbulb' }}"></ha-icon> {{ c.name }}
{% elif state_attr(s, 'multiple') %}Varias escenas{% else %}Sin escena{% endif %}
{% if l %}
Base {{ l.scheduled }} % · {{ l.effective }} · Objetivo {{ l.target }} % · Real {{ l.actual if l.actual is not none else '—' }} %
{% if l.next %}Próximo cambio {{ l.next | timestamp_custom('%H:%M') }}{% endif %}
{% endif %}
```

En una tarjeta externa usa el objeto de estados entregado por Home Assistant.

```js
const info = hass.states["sensor.glm_jardin_overview"]?.attributes;
if (info?.schema_version === 1) {
  const zone = info.zones?.piscina;
  this.textContent = zone ? zone.on + " encendidas de " + zone.known + " con lectura" : "Sin datos";
}
```
