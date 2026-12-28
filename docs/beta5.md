# GLM 0.19.0-beta.5 · Guía de pruebas

Versión en preparación. Los cambios afectan al panel y a la tarjeta de cronología. Se mantienen los horarios, prioridades y permisos de las luces. Conserva una copia de la configuración antes de actualizar.

## Al instalar la beta

Reinicia Home Assistant y recarga el navegador. Comprueba que hay un único módulo GLM en Recursos. Si gestionas Lovelace mediante YAML, actualiza la URL existente a `/garden_lighting_manager/glm-actions.js?v=0.19.0-beta.5`.

## Calendario y cronología

1. En **Perfiles → Calendario de escenas**, elige una fecha con una excepción de fin de semana. Comprueba los botones Semana anterior, Hoy y Semana siguiente. Los saltos son de siete días desde la fecha elegida y conservan los filtros.
2. Despliega varios días y desplázate hasta el final. Comprueba que Cerrar, fecha, filtros y Recalcular siguen accesibles. Repite en móvil y escritorio. Revisa las opciones de Luz, Perfil y Grupo en ambos temas.
3. Con una noche que termine al día siguiente, comprueba los nombres de las programaciones en la cabecera del domingo. Si la jornada del sábado sigue activa a medianoche, deben aparecer ambas. Despliega el día para consultar el origen de cada tramo.
4. Selecciona varias luces del mismo perfil con idénticos horarios y niveles distintos. Comprueba que comparten una barra diaria y que se mantiene el reparto de intensidades, por ejemplo 5 %, 0 % y 5 %. Filtra una sola luz y comprueba su valor. Repite en **GLM · Cronología** a 12, 24 y 48 horas. Los perfiles distintos deben permanecer separados.
5. Comprueba que un calendario accesible sin coincidencias no genera avisos. En una instalación de pruebas con un calendario inaccesible, verifica que el aviso identifica el calendario y la fecha consultada.

## Perfiles y diagnóstico

- Abre una programación con condiciones combinadas. El bloque debe aparecer plegado y resumir la regla. Despliega, modifica los días y vuelve a plegar. Comprueba las alternativas, las negaciones y las condiciones del día siguiente.
- Modifica un campo que vuelva a dibujar el editor, por ejemplo la herencia de iconos. Comprueba que las secciones de condiciones, intensidades y transiciones conservan su estado mientras editas. Descarta los cambios de prueba.
- En **Diagnóstico → Por qué se eligió esta programación**, compara la explicación con los tramos del calendario. La previsión usa los ajustes guardados. Las acciones manuales o externas pueden cambiar los valores reales.
