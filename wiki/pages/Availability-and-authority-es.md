# Disponibilidad y autoridad

> Documentación de GLM estable [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). Para otras versiones, consulta las notas de versión.

[English](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Availability-and-authority) · **Español** · [Índice de documentación](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home-es)

## Instalación y recursos

Tras instalar GLM desde Marketplace, reinicia Home Assistant y recarga cada navegador o aplicación. GLM actualiza el parámetro `v` de los módulos existentes en Recursos gestionados desde la interfaz. Conserva los demás parámetros y avisa si encuentra duplicados. Revisa las entradas duplicadas antes de eliminar ninguna.

En una primera instalación añade el módulo JavaScript solo si vas a utilizar las tarjetas. Para recursos YAML usa `/garden_lighting_manager/glm-actions.js?v=0.19.0` y recarga los recursos. Si falla la sincronización, revisa el registro y edita el recurso existente sin duplicarlo.

## Luces y estilos

En Luces selecciona la entidad, pulsa +, elige el perfil y guarda. La nueva luz queda sin autorización para control real. Las opciones de regulación y transición dependen de las capacidades comunicadas por Home Assistant. Los apartados plegables conservan sus valores.

En Perfiles activa **Heredar iconos y colores de Predeterminada** en cada programación alternativa que quieras vincular. Las escenas con el mismo identificador se enlazan automáticamente. En **Icono y color** puedes seleccionar otra escena o elegir **Personalizado** para recuperar el estilo local. Si se elimina el origen se muestra un aviso y se mantiene el estilo local hasta restaurar el mismo identificador o elegir otro. El horario, la intensidad y la transición se configuran por separado.

El editor muestra HEX inicialmente. Para RGB o HSL introduce tres valores separados por comas. También puedes pulsar la muestra para abrir la paleta del dispositivo, cuyo formato depende del navegador.

## Avisos

En **Luces → Confirmación y avisos → Tolerancia de avisos (s)** elige entre 0 y 300 segundos enteros y guarda. El valor inicial de 0 conserva el aviso inmediato. Con 3 s, un corte de medio segundo queda en el registro reciente del panel sin generar un aviso persistente ni aparecer en el resumen de avisos. El diagnóstico detallado y los permisos cambian desde la primera detección. El registro es temporal y conserva los últimos 150 eventos por instalación.

Cada luz y cada combinación de entidad de autoridad y estado requerido tienen su propio plazo. El motor programa una revisión al vencerlo aunque no cambie ninguna entidad. Si la indisponibilidad persiste, se actualiza la notificación de la instalación cuando los avisos persistentes están activos y la luz está en control real. Al recuperarse se retira la causa. Un nuevo corte inicia otro plazo. El apagado normal es un estado disponible.

## Interpretar los datos

El contador de incidencias sigue contando luces con motivos de revisión, además de problemas de calendario y salud del motor. Puede indicar tres aunque solo falle la comunicación con una luz. El atributo `availability` del sensor principal y los atributos del sensor de errores desglosan el estado.

- `authorities` agrupa los requisitos incumplidos por entidad y valor requerido. Incluye valor observado, luces, tipo y espera de aviso.
- `blocked` enumera las luces con bloqueo de autoridad. `unavailable` enumera las luces sin lectura válida. Ambas listas pueden solaparse.
- `pending` enumera luces en espera de aviso. En las autoridades se indica con el campo del mismo nombre en el grupo.
- `delivery_failures` identifica errores de envío o falta de confirmación. Se muestran sin tolerancia.

Una autoridad ausente, desconocida o no disponible bloquea el control de inmediato. Se reconocen también los estados derivados «No disponible» y «Desconocido». Cuando un valor distinto del requerido carece de alias, la tarjeta muestra «Control bloqueado». Solo un estado externo identificado explícitamente se presenta como cesión conocida. El contador de incidencias sigue siendo el indicador técnico anterior.

## Identificar un controlador externo

1. En **Luces**, despliega una luz y abre **Control externo y respaldo**. Comprueba la entidad de autoridad y el estado permitido. Si la instalación ya los tiene configurados, consérvalos. Si la luz funciona sin controlador externo, deja la entidad vacía.
2. En **Luces → Controladores externos**, localiza la entidad y el estado permitido. Las luces con el mismo par comparten el editor. Pulsa **＋ Estado externo**.
3. Introduce el valor exacto que comunica Home Assistant durante la cesión, respetando mayúsculas y espacios. Escribe el nombre visible y guarda. Por ejemplo, con permiso `on`, una entrada binaria puede identificar `off` como «Respaldo». Solo asigna nombres a valores cuyo significado conozcas.
4. Si hay varios controladores, añade un estado diferente por controlador. Un alias sin luces asociadas se marca como «Sin uso» y puede eliminarse. Quitar el alias conserva la condición y el bloqueo.

Los alias son opcionales. Se rechazan valores duplicados para la misma condición, estados desconocidos y el estado permitido. La actualización conserva los permisos existentes sin crear alias automáticamente.

En el sensor principal, cada grupo de `availability.authorities` incluye `kind` y `alias`. Los tipos son `external` para cesiones identificadas, `blocked` para valores inesperados y `unknown` para señales no disponibles. Las tarjetas cuentan únicamente los miembros seleccionados. El modo global de GLM se muestra separado de la autoridad efectiva. Durante una cesión válida, una luz sin lectura o un fallo de entrega sigue apareciendo como incidencia.

## Elegir una condición

Usa una autoridad común cuando quieras suspender todas las órdenes ante la pérdida de confirmación global. Si tres luces exigen el mismo estado de un sensor y ese sensor deja de estar disponible, verás una autoridad desconocida y tres luces bloqueadas. Si también falta la lectura de una luz, aparecerá por separado.

Usa autoridad individual solo si la instalación admite el control independiente. Por ejemplo, si S2 en cada regulador identifica de forma fiable quién controla esa luz y S2 desactivada significa control local de Home Assistant, configura la entidad individual de S2 con el estado requerido `off`. Mantén el sensor global en el panel para supervisar discrepancias. Prueba primero en observación. GLM conserva las condiciones existentes al actualizar y nunca sustituye una señal por otra.
