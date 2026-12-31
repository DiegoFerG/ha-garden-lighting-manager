# GLM 0.21.0-beta.12 · Development validation / Validación de desarrollo

## English

**Beta 12** — Export before testing. In both gesture wizards select Toggle on/Auto, Night only, review the draft, then discard. In maintenance choose a binary relay, inspect dependencies, capability and permissions, cancel, then repeat and add to draft without authorizing. In Backup view revisions, compare, restore as draft and discard; verify saved configuration is unchanged. Review diagnostics in Help as admin (only versions and numeric counts), check the installed release link, and confirm a non-admin cannot export. Test EN/ES and mobile/desktop.

**Beta 11 (#103)** — In direct add, guided setup and discovery, confirm Suggested lighting includes ordinary lamps and named lighting relays, but hides printer lights, vehicle functions, unknown relays and diagnostic switches. Select All relays and switches or All compatible entities deliberately: those devices become selectable, but no internal GLM control switch is offered. Return to Suggested lighting and confirm a previously hidden candidate is deselected. Verify Ignore/Restore, zone/manufacturer search, existing managed lights and maintenance replacement/copy. Adding an explicitly selected switch creates an unauthorized draft only. Check both languages and mobile/desktop. Recommendations are heuristic (names, labels, integration and area); uncertain candidates remain accessible through the other scopes.

**Beta 9** — Start in Observation after exporting a backup. Check that the existing House/Garden hierarchy is retained, branches expand independently and siblings are alphabetic. Create a subzone, move it and verify the parent count. Create a functional group with two overlapping zones and an additional individual light. Confirm unique membership; adding/removing a zone light changes the group without editing it. Check deletion protection, overlap of two action scopes, profile assignment, cards and expiring actions; existing grants and LOGO authority remain unchanged. Do not downgrade without restoring a matching export.

**Beta 8** — Export before upgrading and test in Observation. In Zones and groups create Garden and Pool, choose Garden as Pool’s parent, add a light to Pool, then target Garden in an action or filter. Confirm inherited membership, no duplicated light, no cycle in parent choices, existing flat actions unchanged, and an export/import round trip. Restore a pre-beta-8 export before downgrading. Full expandable tree and zone-based groups follow in beta 9.

**Beta 7** — In Diagnostics at Basic view, select a light under Why is my light in this state? Compare actual and target (including zero and unknown), source, delivery status and next steps. In Observation, check a light without individual permission and one with an external guard blocked or unavailable. Verify simultaneous reasons are visible, selecting another light is read-only, and links open the corresponding editors. With pending night-only targets, verify the explanation without enabling control. With unsaved settings, save or discard before inspecting a consistent snapshot. Field validation of the beta 6 dusk crossing remains pending.


**Beta 6** — Create an ambient action in a test installation with mixed targets. Under Application conditions select Only at night for a group using the configured solar threshold. Start it in daylight: the session remains active; only selected targets wait. Observe dusk, dawn, cancellation, expiry, and restart without issuing commands in Observation. Verify a lower-priority action remains eligible while the condition is false. In Lights → Discover and adopt, ignore and restore a spare light, select the pending light, assign an optional zone and classification, review and add to draft. Verify no real permission is granted; discard the draft. Re-test replacement and revision recovery. If Marketplace reports a reverse domain change, use Install another version and select beta 6 explicitly; do not uninstall Global.


**Beta 5** — In Observation, authorize a test light with an external guard. Set the guard to a different state, make another authorized light unavailable, and start an observation session. Confirm Control remains disabled and the contextual help lists each blocker, affected lights and actual/required authority. Use the keyboard or touch to expand the help. Resolve each cause, stop the session and verify Control becomes available without automatic commands; switch to Control only with explicit field authorization. Repeat with unsaved edits, no authorized lights and the English and Spanish UI.

**Beta 2** — Open Lights and expand a dimmer. Switch from Basic to Intermediate (brightness limits) and Advanced (external control). Check that an unsaved edit survives switching levels, then discard it. In Zones and groups, try creating a zone. In Buttons and inputs, open the button or switch guide. Cancel before saving and verify the devices are unchanged. Use Advanced for the maintenance checks below.

1. Export your current settings and back up Home Assistant. Use a disposable installation with a test light. In Lights open Guided light setup, select a binary light, set sunset and a fixed off time, optionally add a button and a 15-minute action. Try cancelling first. Review and save. Check the light remains in observation and excluded from global actions.
2. In Search GLM find the new profile and gesture. Test detection with a spare input. The listener issues no commands. Existing automations and bindings still run. Disable the input, then enable it again and verify disabled gestures stay disabled. Existing timed actions retain their deadlines.
3. In Lights open Dependencies and maintenance. Copy then replace a dimmer. Review groups, overrides and direct bindings. Copies do not duplicate physical gestures. Reconfigure local contact, REST and meter, then review the guard before granting control. Removal affects GLM only. Check empty groups and references before saving.
4. Save three changes, restart and inspect revisions under Backup. The date marks replacement. Compare with the draft, restore, discard, then restore and save. Live grants are cleared. Retention is 1–15 saves, default 5. Runtime overrides are not part of a revision.
5. Enable Energy. Compare day, week, month and year with the dashboard. Optional disabled sensors show installation kWh and summed light hours per period, plus current W. Shared measurements are attributed only to scopes covering all consumers. Partial periods may have gaps. Only the original lifetime counter is cumulative.
6. Add GLM cards from the dashboard picker. Compare recent decisions and interventions against the panel. Check mobile, keyboard, light/dark themes and an empty selection. Help & support previews a local count-only report with versions. Review it before sharing publicly.

## Español

**Beta 12** — Exporta antes de probar. En ambos asistentes de gestos selecciona Conmutar encendido/Automático y Solo de noche, revisa el borrador y descarta. En mantenimiento elige un relé binario, revisa dependencias, capacidad y permisos, cancela y repite añadiendo al borrador sin autorizar. En Copias de seguridad consulta revisiones, compara, recupera como borrador y descarta; verifica que no cambia lo guardado. Revisa diagnóstico en Ayuda como administrador (solo versiones y recuentos), comprueba el enlace a la versión instalada y verifica que un no administrador no puede exportar. Prueba EN/ES y móvil/escritorio.

**Beta 11 (#103)** — En el alta directa, guiada y descubrimiento, comprueba que Iluminación sugerida incluye lámparas y relés de iluminación, pero oculta luces de impresora, funciones del vehículo, relés ambiguos e interruptores de diagnóstico. Selecciona voluntariamente Todos los relés e interruptores o Todas las entidades compatibles: aparecen esos dispositivos sin ofrecer interruptores de control internos de GLM. Vuelve a Iluminación sugerida y verifica que se deselecciona un candidato oculto. Prueba Ignorar/Recuperar, búsqueda por zona/fabricante, luces gestionadas y sustitución/duplicación. Añadir un switch elegido expresamente solo crea un borrador sin autorizar. Comprueba los dos idiomas y móvil/escritorio. Las sugerencias son heurísticas (nombres, etiquetas, integración y área); los casos dudosos siguen disponibles en los demás filtros.

**Beta 9** — Empieza en Observación tras exportar una copia. Comprueba que se conserva Casa/Jardín, que las ramas se despliegan independientemente y que las hermanas están ordenadas alfabéticamente. Crea y mueve una subzona. Crea un grupo funcional con dos zonas solapadas y una luz individual adicional. Comprueba miembros únicos; al añadir o quitar una luz de zona cambia el grupo sin editarlo. Comprueba protección de borrado, solapamiento de acciones, perfiles, tarjetas y expiración; permisos y autoridad LOGO no cambian. Para retroceder restaura una copia de la versión correspondiente.

**Beta 8** — Exporta antes de actualizar y prueba en Observación. En Zonas y grupos crea Jardín y Piscina, elige Jardín como zona superior de Piscina, añade una luz a Piscina y selecciona Jardín en una acción o filtro. Comprueba inclusión heredada, ausencia de duplicados, que no permite ciclos, que las acciones planas no cambian y que exportar/importar conserva la jerarquía. Restaura una exportación anterior a beta 8 si retrocedes. Árbol completo y grupos por zonas en beta 9.

**Beta 7** — En Diagnóstico, vista Básica, selecciona una luz en ¿Por qué está así mi luz? Contrasta real y objetivo (incluidos cero y desconocido), origen, entrega y próximos pasos. En Observación, comprueba una luz sin permiso individual y otra con autoridad externa bloqueada o no disponible. Verifica los bloqueos simultáneos, que seleccionar otra luz no cambia la configuración y que los enlaces abren los editores correspondientes. Con destinos nocturnos pendientes, verifica la explicación sin habilitar Control. Si hay cambios sin guardar, guarda o descarta para consultar datos coherentes. Sigue pendiente la prueba real de anochecer de beta 6.


**Beta 6** — Crea una acción ambiental de prueba con destinos mixtos. En Condiciones de aplicación selecciona Solo de noche para un grupo y el umbral solar configurado. Actívala de día: permanece activa y solo esperan los destinos seleccionados. Observa anochecer, amanecer, cancelación, caducidad y reinicio sin enviar órdenes en Observación. Comprueba que otra acción de prioridad inferior puede actuar mientras la condición sea falsa. En Luces → Descubrir y adoptar, ignora y recupera una luz de prueba, selecciona la pendiente, asigna zona y clasificación opcionales, revisa y añade al borrador. Comprueba que no se concede permiso real y descarta. Repite sustitución y recuperación de revisiones. Si Marketplace indica un cambio de dominio inverso, usa Instalar otra versión y selecciona beta 6 explícitamente; no desinstales Global.


**Beta 5** — En Observación, autoriza una luz de prueba con guardia externa. Cambia la guardia a un estado distinto, deja otra luz autorizada no disponible e inicia una sesión de observación. Comprueba que Control sigue deshabilitado y que la ayuda contextual enumera cada bloqueo, luces afectadas y autoridad actual/requerida. Despliega la ayuda con teclado o pantalla táctil. Resuelve cada causa, cancela la sesión y comprueba que Control se habilita sin órdenes automáticas; pasa a Control solo con autorización expresa para pruebas reales. Repite con cambios sin guardar, sin luces autorizadas y con la interfaz EN/ES.

**Beta 2** — En Luces, despliega un regulador. Cambia de Básico a Intermedio (límites de intensidad) y a Avanzado (control externo). Comprueba que se conserva un cambio sin guardar y descártalo. En Zonas y grupos prueba a crear una zona. En Pulsadores y entradas abre el asistente de pulsador o interruptor. Cancela antes de guardar y comprueba que los dispositivos siguen igual. Usa Avanzado para las pruebas de mantenimiento.

1. Exporta la configuración y haz una copia de Home Assistant. En una instalación de prueba abre Luces y pulsa Añadir luz guiada, elige una luz binaria, programa el ocaso y la hora de apagado. Añade si quieres un pulsador y una acción de 15 minutos. Prueba primero a cancelar. Revisa y guarda. La luz queda en observación y excluida de las acciones globales.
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

## Practical examples / Ejemplos por nivel

**Basic.** In Guided setup choose a spare light, set 100% at sunset and 23:15 off. Skip inputs. In Zones create Patio and select that light. In Profiles open the new schedule and use Guided scene to add 00:30 next day at 0%. Review the ordered list before adding. Save, then open Scene calendar to check the overnight boundary. Observe the target while live control remains off.

**Básico.** En Alta guiada elige una luz de prueba, programa el 100 % al ocaso y el apagado a las 23:15. Omite las entradas. Crea la zona Patio y selecciona esa luz. En Perfiles abre el horario nuevo y usa Crear escena guiada para añadir las 00:30 del día siguiente al 0 %. Revisa el orden antes de añadir. Guarda y comprueba el cruce de medianoche en el calendario. Observa el objetivo con el control real desactivado.

**Intermediate.** Create group Path with two test lights assigned to the same profile. In Actions create an event with an unused input boolean as trigger, match on, release on exit and select Path. Choose 100% for binary devices. Review destinations and save. Toggle the helper and check the target in Overview. Avoid assigning the same trigger to an automation and a gesture.

**Intermedio.** Crea el grupo Camino con dos luces de prueba del mismo perfil. En Acciones crea un evento con un ayudante booleano libre, coincidencia on, liberación al salir y destino Camino. Usa 100 % en luces binarias. Revisa destinos y guarda. Cambia el ayudante y comprueba el objetivo en Overview. Evita asignar el mismo disparador a una automatización y a un gesto.

**Advanced.** In a test installation use Guided action for a 15-minute override with priority 60. Compare it with an overlapping ambient action at priority 40. Check the winning source in Diagnostics, cancel the override and check the remaining action. With a spare controller configure the required state using Configure fallback. Review authorization separately. In control mode verify the gate blocks commands when the signal is missing. Return the signal to its allowed value and use Auto after a manual override to resume the current schedule.

**Avanzado.** En una instalación de prueba crea una acción temporal de 15 minutos con prioridad 60. Solápala con un ambiente de prioridad 40. Comprueba el origen ganador en Diagnóstico, cancela la temporal y revisa la acción restante. Con un controlador de prueba elige el estado permitido en Configurar respaldo. Revisa aparte la autorización. En modo Control verifica que la ausencia de señal bloquea las órdenes. Devuelve la señal al estado permitido y usa Auto después de una intervención manual para recuperar el horario vigente.

### Dashboard / Panel

Use the Overview sensor and entity IDs shown in Developer Tools, States. Find the zone key under zones. The actual and target fields are percentages. Zone averages exclude unknown values. Next includes expirations, next_scene_at only scheduled changes. Large attributes are for live use and may be absent from Recorder.

Usa el sensor Overview y las entidades de Herramientas de desarrollador, Estados. Busca la clave de zona en zones. Las lecturas y objetivos son porcentajes. Las medias excluyen valores desconocidos. Next incluye vencimientos y next_scene_at solo cambios programados. Los atributos grandes son para consulta en directo y pueden faltar en el historial.

```yaml
type: markdown
content: |
  {% set s = 'sensor.glm_demo_overview' %}
  {% set l = (state_attr(s,'lights') or {}).get('light.patio', {}) %}
  {% set z = (state_attr(s,'zones') or {}).get('patio', {}) %}
  {{ l.get('scene') or '—' }} · {{ z.get('name') or '—' }}

  {% for k in ['actual','target'] %}
  {{ k }} {{ (l[k] ~ ' %') if l.get(k) is not none else '—' }}
  {% endfor %}

  {{ l.next_scene_at | timestamp_custom('%d/%m %H:%M', true) if l.get('next_scene_at') else '—' }}
```

### Automation / Automatización

Notify on loss of authority for two minutes without sending light commands. Replace both entity IDs. Paste as a single automation.

Aviso tras dos minutos con la autoridad bloqueada, sin órdenes a las luces. Sustituye ambas entidades y pega como automatización individual.

```yaml
alias: GLM · Patio
triggers:
  - trigger: template
    value_template: >-
      {{ (state_attr('sensor.glm_demo_overview', 'lights') or {}).get('light.patio', {}).get('gate') == 'blocked' }}
    for: "00:02:00"
actions:
  - action: persistent_notification.create
    data:
      title: GLM
      message: Patio · Control bloqueado / Control blocked
```

### Card picker / Selector

Search GLM in Add card and select your installation. Choose Summary for current activity, Lights for individual controls, Next change or Timeline for schedules, Actions for quick commands, Interventions for active overrides, Energy for consumption, Diagnostics for faults and Recent decisions for recent changes. The latter filters the last 30 journal entries. Use the full GLM journal for older decisions.

Busca GLM en Añadir tarjeta y selecciona la instalación. Elige Resumen para la actividad actual, Luces para control individual, Próximo cambio o Cronología para horarios, Acciones para órdenes rápidas, Intervenciones para cambios activos, Energía para consumo, Diagnóstico para incidencias y Decisiones recientes para cambios. Esta última filtra las últimas 30 entradas del registro. Para consultar decisiones anteriores abre el historial de GLM.
