# Validación en campo de 0.19.0-beta.1

Del 25 de diciembre de 2026 a las 16:00 al 26 a las 15:32, hora de Madrid. Tres luces regulables con autoridad compartida, perfil Diario, programación Noche prolongada y tolerancia de avisos de 3 s. Evidencias procedentes del historial de Home Assistant, decisiones de GLM, registro filtrado y observaciones del usuario.

## Secuencia confirmada

Hora | Escena o controlador | Luz 1 | Luz 2 | Luz 3
---|---|---:|---:|---:
17:52 | Crepúsculo | 2 % | 2 % | 2 %
18:23 | Anochecer | 50 % | 50 % | 50 %
18:51 | Anochecer | 10 % | 5 % | 25 %
20:34 | LOGO! externo | 25 % | 5 % | 35 %
20:36 | Home Assistant | 10 % | 5 % | 25 %
23:15 | Noche | 5 % | 0 % | 5 %
02:00 | Madrugada | 2 % | 0 % | 2 %
08:37 | Día | 0 % | 0 % | 0 %

Sin errores de calendario ni de entrega registrados. Ninguna decisión superó un intento. La tercera luz registró entre 0 y 0,2 W al 2 %. El usuario confirmó ausencia de parpadeos. Queda como observación de medida.

## #10 · Tolerancia de avisos

Cinco indisponibilidades entre las 03:18 y las 03:20 y otra a las 09:56 duraron entre 367 y 503 ms. GLM bloqueó el control durante la pérdida de autoridad y se recuperó sin reintentos. El usuario confirmó que no recibió notificaciones. El histórico exportado no incluye todas las notificaciones persistentes. Esta prueba cubre cortes inferiores al umbral.

## #11 · Autoridad compartida

En la prueba manual, las tarjetas identificaron el controlador externo y deshabilitaron los controles de las tres luces. GLM registró el bloqueo a las 20:34:16 y recuperó las consignas a las 20:36:13 tras la devolución del control. El contador existente llegó a tres por las tres luces afectadas por una sola condición común.

## Recuperación

El día 26 hubo un corte eléctrico comunicado por el usuario. Entre las 10:38:26 y las 11:06:39 faltan cambios del heartbeat. Esto impide determinar la duración del corte. A las 11:06:47 figuraba LOGO! como controlador. A las 11:09:00 Home Assistant recuperó la autoridad con las tres luces confirmadas al 0 %.

Otros tres relevos a las 13:10, 13:20 y 13:25 coinciden con interrupciones del heartbeat y son compatibles con posibles reinicios durante el mantenimiento de DNS de Docker. La causa no está confirmada.

Resultado favorable para #10 y #11 en esta instalación. Queda pendiente probar un corte nocturno con luces encendidas. Esta validación no cubre los cambios de la beta.2.
