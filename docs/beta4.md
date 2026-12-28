# GLM 0.19.0-beta.4

Tras actualizar, reinicia Home Assistant y recarga el navegador. Si gestionas los recursos mediante YAML, actualiza el módulo existente a `/garden_lighting_manager/glm-actions.js?v=0.19.0-beta.4`. Evita registrarlo dos veces.

## Ver varios faroles por fila (#26)

En la tarjeta **GLM · Luces**, selecciona **Presentación → Ultracompacto**. Lista, Cuadrícula y Compacto siguen disponibles. Ajusta **Columnas máximas** entre 1 y 6. La tarjeta reduce las columnas si falta espacio. Conserva los datos de Compacto, incluidos el brillo real y el objetivo, el consumo y el modo. Para ganar espacio puedes ocultar los controles.

En YAML conserva la instalación y los filtros de tu tarjeta y añade estas claves.

```yaml
view: ultra
columns: 4
```

## Anticipar los cambios (#9, #19, #25)

- En **Perfiles → Calendario de escenas**, elige una fecha para consultar siete días con la configuración guardada. Comprueba especialmente los cambios tras medianoche. Una escena del viernes a la 01:00 con Día siguiente debe aparecer el sábado.
- Para verlo en **Calendario** de Home Assistant, habilita la entidad de calendario GLM de la instalación en Ajustes → Dispositivos y servicios → Entidades. Es opcional y de solo lectura.
- Añade la tarjeta **GLM · Cronología** (`custom:glm-timeline`) para consultar las próximas 12, 24 o 48 horas. Filtra por zona, grupo o luces.
- En **Diagnóstico → Por qué se eligió esta programación** revisa las condiciones y prioridades de las alternativas.

La previsión describe el horario. Una acción manual, un sensor o un controlador externo pueden modificar el resultado real. Si un calendario aparece inaccesible, revisa su disponibilidad antes de dar por válida una excepción.

## Editar perfiles (#12, #22, #23, #24)

Añade condiciones desde el menú del grupo correspondiente. Usa **Alguna** para viernes, sábado o víspera de festivo. Para exigir requisitos adicionales, incluye ese grupo dentro de **Todas**. Revisa el resumen antes de guardar.

Los títulos de calendario admiten coincidencia exacta, parcial, por comienzo o por final, sin distinguir mayúsculas. Deja el filtro vacío para aceptar cualquier título. El editor convierte `1:00` en `01:00`. Si la hora es inválida, corrige el campo indicado y vuelve a guardar.

## Compartir un diagnóstico (#20)

Como administrador abre **Diagnóstico → Descargar diagnóstico anonimizado**. Elige hasta 31 días, ambos extremos incluidos, y descarga el JSON. Revisa el contenido antes de compartirlo. GLM sustituye identificadores por alias y conserva fechas y patrones de uso.

La configuración refleja el momento de la exportación. El registro reciente depende de la memoria disponible y el historial de Recorder y su retención. Comprueba `recorder`, `missing`, `gaps` y `truncated`. Los límites son 5.000 muestras por luz y 2.000 del sensor GLM. Un intervalo sin muestras no demuestra que las luces estuvieran apagadas.
