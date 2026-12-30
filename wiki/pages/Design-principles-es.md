# Diseño de GLM y hoja de ruta

> Documentación de GLM estable [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). Para otras versiones, consulta las notas de versión.

[English](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Design-principles) · **Español** · [Índice de documentación](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home-es)

GLM debe permitir configurar una luz con un horario desde Home Assistant y ampliar la misma instalación con entradas físicas, acciones, calendarios y varios controladores. El objetivo es que tanto el alta básica como la configuración avanzada se puedan completar desde el panel, sin editar código ni YAML de GLM. Las propuestas de esta página no implican que las funciones estén publicadas.

## Tres decisiones independientes

1. **Permiso de control.** Una luz nueva empieza en observación. Tras autorizar el control real, la luz puede funcionar sin restricción externa adicional. Si se configura una condición de autoridad, solo se puede actuar cuando se cumple. Una señal desconocida bloquea inmediatamente los destinos afectados. La tolerancia solo afecta a los avisos.
2. **Origen de la orden.** Un interruptor, un pulsador, la presencia, un evento de Home Assistant o una acción pueden solicitar una operación. La entrada no concede permiso ni exige un autómata. Usar capacidades expuestas por Home Assistant y evitar dependencias de fabricantes, modelos o códigos laborales.
3. **Duración y vuelta a Auto.** La intervención puede respetar la programación, durar hasta la siguiente escena, caducar tras un plazo o mantenerse hasta cancelación. Un encendido forzado puede omitir la condición crepuscular y las escenas. Debe seguir respetando los permisos, Observación e Inhibido, y permitir el apagado manual.

## Experiencia de uso

Mostrar primero lo imprescindible y revelar opciones avanzadas según las capacidades del dispositivo. Objetivo de usabilidad para una primera luz ya disponible en HA: menos de dos minutos hasta guardar su perfil en observación. Evitar referencias a controladores externos donde no existan.

Separar el modo de GLM de quién controla cada luz. Mostrar el origen efectivo una sola vez. Agrupar las dependencias comunes y reservar los identificadores técnicos para el diagnóstico detallado. Conservar configuraciones, automatizaciones y contadores al actualizar.

## Escenarios de aceptación

| Instalación | Comprobación |
|---|---|
| Una luz con horario | Alta sencilla, sin calendarios ni autoridad externa |
| Varias luces con escenas y perfiles | Niveles y transiciones independientes |
| Interruptor convencional | Conmutación única, sin exigir controlador de respaldo |
| Pulsador multifunción | Simple, doble, triple y larga con destinos independientes cuando estén disponibles |
| Permiso individual | Una señal ausente solo bloquea la luz afectada |
| Autoridad compartida | Agrupar la causa y enumerar los destinos bloqueados |
| Instalación híbrida | Tres luces con respaldo, una luz autónoma con pulsador y un proyector sin regulación pueden coexistir |
| Instalación avanzada | Combinar calendarios, prioridades y varios controladores. Probar reinicios, reconexión y recuperación escalonada |

## Funciones de la versión estable 0.19

La versión 0.19 incluye diagnósticos de autoridad, previsiones de escenas, cronología y tarjetas adaptables. Los permisos individuales y los bloqueos se mantienen independientes de la presentación. Consulta [Uso y puesta en servicio](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Setup-and-commissioning-es) y [Tarjetas Lovelace](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Lovelace-cards-es).
