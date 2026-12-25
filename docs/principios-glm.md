# Diseño de GLM y hoja de ruta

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

## Hoja de ruta propuesta

Las versiones indican prioridades de planificación. Cada incidencia recoge los criterios de aceptación.

### 0.19 · Diagnóstico, calendarios y presentación

- [#10 · Configurar la tolerancia a indisponibilidades breves en los avisos de diagnóstico](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/10)
- [#11 · Distinguir las incidencias individuales de los bloqueos por autoridad compartida](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/11)
- [#14 · Simplificar las tarjetas y distinguir el modo de GLM del control efectivo](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/14)
- [#15 · Configurar condiciones de autoridad opcionales y nombres de controladores por luz](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/15)
- [#12 · Añadir un selector de coincidencia para el título de los eventos de calendario](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/12)
- [#9 · Mostrar la programación de GLM en una tarjeta cronológica de Lovelace](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/9)
- [#13 · Mostrar HEX por defecto al abrir el selector de color de GLM](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/13)
- [#18 · Heredar iconos y colores de la programación predeterminada](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/18)
- [#19 · Explicar la selección de programación para la jornada actual y la siguiente](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/19)
- [#20 · Descargar un diagnóstico anonimizado de GLM desde el panel](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/20)

### 0.20 · Entradas y control manual

- [#4 · Asociar ejecuciones a pulsaciones simples, dobles, triples y largas y a cambios o estados fijos de interruptores](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/4)
- [#16 · Definir cómo interactúan las órdenes manuales con escenas, acciones y perfiles](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/16)

### 0.21 · Configuración progresiva

- [#17 · Simplificar el alta de luces y desplegar las opciones avanzadas bajo demanda](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/17)

### 1.0 · Validación para terceros

Verificar los escenarios anteriores en móvil y escritorio, incluida una instalación sin respaldo externo. Comprobar la actualización desde versiones anteriores y la documentación de instalación, recuperación y diagnóstico.
