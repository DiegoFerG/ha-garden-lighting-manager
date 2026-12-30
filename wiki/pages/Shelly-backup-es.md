# Respaldo local opcional · experimental

> Documentación de GLM estable [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). Para otras versiones, consulta las notas de versión.

[English](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Shelly-backup) · **Español** · [Índice de documentación](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home-es)

Ejemplo para un Shelly Dimmer Gen4 independiente con `light:0` y entrada `input:0` tipo switch. No se distribuye con la descarga de la integración desde HACS. **No sustituye un script de arbitraje de un autómata.** No está probado en hardware. No lo habilites a distancia sobre una luz en servicio.

## Contrato

- El script conmuta al detectar un cambio físico de S1, guarda la última orden en KVS y ofrece un endpoint local gestionado por el dispositivo. S2 queda libre. La posición inicial no genera una pulsación.
- El GET devuelve `record` en formato `secuencia:segundos_unix:porcentaje`. HA interpreta esa acción sin conmutar de nuevo. Si el contador retrocede o falta el reloj, se bloquea el envío y hay que comprobar los datos locales antes de reanudarlo.
- El POST exige la secuencia vista por HA, hora de emisión reciente, nivel, transición, brillo manual y vencimiento de Llegada. El script rechaza una orden calculada antes de un cambio físico. Las peticiones se realizan desde el servicio REST de HA. No incluyas contraseñas en el panel o en el código.
- Con Llegada activa el vencimiento local apaga con 3 s de margen si no llega la orden de recuperación de HA. Una nueva orden válida con vencimiento 0 o un cambio físico cancela el plazo. No se ejecutan escenas solares dentro del regulador. El vencimiento local reside en memoria. Tras reinicio completo del dispositivo se requiere arranque OFF. Tras reiniciar solo el script, verificar el estado y la sincronización antes de confiar en el respaldo.
- Si el script se detiene, S1 desacoplada deja de controlar la salida. El interruptor debe comprobarse presencialmente. Sin hora sincronizada no se aceptan órdenes remotas. El brillo manual arranca al 100 % y se actualiza al recibir comandos.

## Prueba de banco

1. Confirmar modelo, firmware, calibración, brillo estable, reloj y configuración existente. Guardar una copia. Mantener el equipo en red local con autenticación activada y sin exponer el endpoint a Internet.
2. En un equipo dedicado, crear por primera vez la clave KVS `glm_action` de tipo cadena con valor `0:0:0` si no existe. No reiniciar un contador existente. Preparar [glm-local.js](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/v0.19.0/extras/shelly/glm-local.js) y comprobar el ID del script. Usar S1 desacoplada solo cuando se pueda validar su funcionamiento local. Configurar arranque automático y salida inicial apagada.
3. Probar localmente ambos flancos, los estados de salida y la actualización de la secuencia. Comprobar de nuevo tras un reinicio. Si falla, desactivar el script y recuperar la configuración de entrada anterior.
4. Adaptar [example.yaml](https://github.com/DiegoFerG/ha-garden-lighting-manager/blob/v0.19.0/extras/shelly/example.yaml) a la configuración local de HA. Configurar las dos referencias en secrets.yaml. Para varios equipos usar nombres, URL, credenciales, ID y órdenes distintos. No duplicar secciones YAML de primer nivel. Validar la configuración antes de reiniciar.
5. En GLM asignar el ID real del sensor REST a Sensor de orden local y `glm_local` a Orden REST. Este segundo campo corresponde a la acción `rest_command.glm_local`. Mantener la luz nativa para leer el estado. Comprobar en observación.
6. Con la luz de banco autorizada, probar Llegada y verificar que el GET indica un vencimiento. Probar cancelación antes del fin, cambio físico durante Llegada, caída de red hasta vencer y retorno. No realizar la migración si falla alguna comprobación.

[API HTTP del fabricante](https://shelly-api-docs.shelly.cloud/gen2/Scripts/APIs/HTTPServer/) · [REST command de HA](https://www.home-assistant.io/integrations/rest_command/)
