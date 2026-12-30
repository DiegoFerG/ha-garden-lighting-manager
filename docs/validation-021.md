# GLM 0.21.0-beta.1 · Development validation / Validación de desarrollo

## English

1. Export your current settings and back up Home Assistant. Use a disposable installation with a test light. Open Guided setup, select a binary light, set sunset and a fixed off time, optionally add a button and a 15-minute action. Try cancelling first. Review and save. Check the light remains in observation and excluded from global actions.
2. In Search GLM find the new profile and gesture. Test detection with a spare input. The listener issues no commands. Existing automations and bindings still run. Disable the input, then enable it again and verify disabled gestures stay disabled. Existing timed actions retain their deadlines.
3. In Lights open Dependencies and maintenance. Copy then replace a dimmer. Review groups, overrides and direct bindings. Copies do not duplicate physical gestures. Reconfigure local contact, REST and meter, then review the guard before granting control. Removal affects GLM only. Check empty groups and references before saving.
4. Save three changes, restart and inspect revisions under Backup. The date marks replacement. Compare with the draft, restore, discard, then restore and save. Live grants are cleared. Retention is 1–15 saves, default 5. Runtime overrides are not part of a revision.
5. Enable Energy. Compare day, week, month and year with the dashboard. Optional disabled sensors show installation kWh and summed light hours per period, plus current W. Shared measurements are attributed only to scopes covering all consumers. Partial periods may have gaps. Only the original lifetime counter is cumulative.
6. Add GLM cards from the dashboard picker. Compare recent decisions and interventions against the panel. Check mobile, keyboard, light/dark themes and an empty selection. Help & support previews a local count-only report with versions. Review it before sharing publicly.

## Español

1. Exporta la configuración y haz una copia de Home Assistant. En una instalación de prueba abre Alta guiada, elige una luz binaria, programa el ocaso y la hora de apagado. Añade si quieres un pulsador y una acción de 15 minutos. Prueba primero a cancelar. Revisa y guarda. La luz queda en observación y excluida de las acciones globales.
2. Busca el perfil y el gesto en Buscar en GLM. Prueba la detección con una entrada libre. El detector solo escucha. Las asociaciones y automatizaciones activas siguen funcionando. Desactiva la entrada y vuelve a activarla. Los gestos desactivados deben seguir así. Las acciones temporales existentes conservan su vencimiento.
3. En Luces abre Dependencias y mantenimiento. Duplica y después sustituye un regulador. Revisa grupos, intensidades y gestos directos. Al duplicar se conservan los gestos en el original. Configura de nuevo contacto local, REST y medidor. Revisa la autoridad antes de autorizar. Eliminar solo retira la luz de GLM. Comprueba grupos vacíos y referencias antes de guardar.
4. Guarda tres cambios, reinicia y abre las revisiones en copias de seguridad. La fecha indica cuándo se sustituyó la configuración. Compara con el borrador, recupera, descarta y vuelve a recuperar y guardar. Se retiran los permisos reales. Se conservan entre 1 y 15 revisiones, 5 por defecto. Las intervenciones activas quedan fuera de la copia.
5. Activa Energía. Compara día, semana, mes y año con el panel. Los sensores opcionales, deshabilitados inicialmente, ofrecen kWh y suma de horas por luz para cada periodo de la instalación, además de potencia actual en W. Los contadores compartidos solo se atribuyen a ámbitos que cubren todos sus consumidores. Los periodos parciales pueden tener lagunas. Solo el contador histórico original es acumulativo.
6. Añade las tarjetas desde el selector del panel. Contrasta decisiones recientes e intervenciones con GLM. Prueba móvil, teclado, ambos temas y selección vacía. Ayuda y soporte muestra un informe local de recuentos y versiones. Revísalo antes de compartirlo en público.

## Public data / Datos públicos

Overview v1 retains its fields / conserva los campos. Under / en lights[entity_id] use profile, scheduled_enabled, next_scene_at (Unix seconds / segundos Unix), next_target (0–100), reasons. Missing / desconocido = null.

```jinja
{% set lights = state_attr('sensor.glm_demo_overview', 'lights') or {} %}
{{ lights.get('light.patio', {}).get('next_target') }}
```

Replace example IDs / Sustituye los identificadores de ejemplo.

```yaml
type: custom:glm-interventions
entry_id: YOUR_ENTRY_ID
lights:
  - light.patio
```
