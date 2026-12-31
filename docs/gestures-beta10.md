# Physical inputs · 0.21.0-beta.10

## English

Add a switch under Lighting only if it controls a lamp. Check the entity ID, assign a profile with OFF/ON levels (0/100) and authorize it separately. For a manually operated floodlight, keep all scheduled levels at 0. Do not select unrelated outlets or configure the same relay twice via a helper.

In Control → Inputs, detect the button and select the completed gesture. Technical events remain available under details. Choose Toggle on / Auto to turn the light on manually, then press again to resume the current schedule. Choose Until cancelled if the override should survive schedule changes. Night only and Day only evaluate solar elevation at the time of the gesture (default −6°). Ignored presses are never queued. Existing lux thresholds still gate activation.

## Español

Añade un interruptor en Iluminación solo si controla una luz. Comprueba el identificador, asigna un perfil con niveles 0/100 y autoriza el control por separado. Para un proyector de uso manual, deja todas las escenas al 0 %. Evita seleccionar otras cargas o duplicar el relé mediante un ayudante.

En Control → Pulsadores y entradas, detecta el pulsador y elige el gesto completo. Los eventos técnicos quedan en detalles. Conmutar encendido / Automático enciende manualmente y la siguiente pulsación recupera la programación vigente. Elige Hasta cancelar para mantener el encendido entre escenas. Solo de noche y Solo de día evalúan la elevación solar al pulsar (−6° por defecto). Las pulsaciones ignoradas no quedan pendientes. Los límites de lux siguen condicionando la activación.
