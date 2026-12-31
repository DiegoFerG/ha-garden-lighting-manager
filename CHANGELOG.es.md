# Historial de cambios

[English](CHANGELOG.md) · **Español**

## 0.21.0-beta.12

Los asistentes de gestos permiten conmutar encendido/Auto y condiciones de día/noche, con elevación solar opcional. Sustitución y duplicación incluyen revisión de dependencias, permisos y capacidad binaria. La recuperación de configuración muestra revisiones únicas, explica la sustitución del borrador y evita aplicar diálogos obsoletos. Ayuda enlaza la versión instalada y permite al administrador revisar y descargar un diagnóstico anonimizado de esquema cerrado (#43, #48, #49, #50, #52).

## 0.21.0-beta.11

Filtro común de candidatos en alta directa/guiada, descubrimiento y mantenimiento (#103). Iluminación sugerida oculta por defecto dispositivos no pertinentes o ambiguos; permite mostrar explícitamente todas las luces, interruptores/relés o entidades compatibles. Ignorar/recuperar, adopción y autorización permanecen independientes. Se excluyen los interruptores internos de GLM para evitar autorreferencias.

## 0.21.0-beta.10

Detección de gestos físicos, relés binarios de alta explícita, conmutación encendido/Auto y condiciones solares para gestos (#99, #100, #101).

## 0.21.0-beta.9

Árbol de zonas desplegable y alfabético, alta contextual de subzonas, cambio de zona superior y conservación del despliegue durante la sesión del panel. Los grupos admiten zonas completas (y descendientes) además de luces individuales; los destinos se resuelven dinámicamente sin duplicados. No se pueden eliminar zonas vinculadas a grupos. Pertenencias anteriores y permisos intactos. Exporta antes de actualizar y restaura una copia anterior compatible al retroceder. (#96)

## 0.21.0-beta.8

Zonas superiores opcionales y pertenencia heredada (#96). Destinos, entradas, filtros, energía y resúmenes públicos incluyen descendientes sin duplicados; las zonas planas existentes se mantienen. Selector de zona superior y rutas en Zonas y grupos; árbol y grupos transversales completos en beta 9. Exporta la configuración antes de actualizar y restaura una copia anterior a beta 8 si retrocedes.

## 0.21.0-beta.7

Diagnóstico guiado por luz desde la vista Básica (#52): real/objetivo, origen, bloqueos simultáneos, condiciones nocturnas pendientes, confirmación de entrega y enlaces de revisión sin órdenes físicas. Sigue pendiente la prueba real de anochecer de beta 6.

## 0.21.0-beta.6

Condiciones continuas solo de noche en destinos de acciones activas (#92), umbral solar configurable, selección global/individual/zona/grupo e indicador de espera en panel y tarjetas. Descubrir, ignorar, recuperar y adoptar luces HA como borrador sin permisos (#50); conservar referencias al sustituir/eliminar y recuperar revisiones (#48, #49).

## 0.21.0-beta.5

La preparación de Control explica los bloqueos y las luces afectadas, incluido el estado actual y el requerido de la autoridad externa, con ayuda contextual accesible y enlaces a Diagnóstico y Luces. No se transfiere automáticamente la autoridad. Checklist de migración y validación bilingüe actualizado.

## 0.21.0-beta.4 (beta publicada)

Cambio a Global Lighting Manager: nuevo dominio, panel y recursos HA. Formato JSON v1 de Garden compatible, importación como borrador sin permisos de control, selección de archivo y bloqueo de coexistencia. Consulta la [guía de migración](docs/migracion-global.md).

## 0.21.0-beta.3

Reconciliar la rama estable y la CI de desarrollo, conservar el comportamiento de la beta 2 y ampliar la documentación bilingüe de entradas físicas, energía y datos públicos. La aceptación en una instalación real y las validaciones del Marketplace siguen siendo obligatorias antes de la estable 0.21.0.

## 0.21.0-beta.2

Asistentes contextuales para luces, zonas, grupos, asignaciones, horarios, escenas, acciones, eventos, entradas, medidores y copias. Las vistas Básica, Intermedia y Avanzada muestran controles progresivamente sin perder borradores. [Validación](docs/validation-021.md).

## 0.21.0-beta.1

Puesta en marcha guiada, búsqueda, mantenimiento de entradas, historial de revisiones, sensores opcionales por periodo y tarjetas de intervenciones y decisiones recientes. [Validación](docs/validation-021.md).

## 0.20.0

Gestos de entradas físicas y condiciones de luminosidad, permisos por luz, revisión y recuperación de configuración, historial de decisiones, sensores públicos y monitorización energética opcional. Activa Energía en GLM para usar `custom:glm-energy`.

## 0.19.0

Versión estable con previsión de escenas, cronología y tarjetas ultracompactas, programación y diagnóstico más claros, sincronización de recursos y control efectivo de instalaciones mixtas. Mejoras incluidas en esta versión:

- #14. Mostrar los recuentos de control efectivo en el panel y el resumen filtrado de las tarjetas. Verificar la cesión y recuperación del control real en los cuatro diseños.
- #15. Enumerar las luces vinculadas a cada controlador y estado requerido. Tratar de forma coherente la ausencia de autoridad en la preparación, el bloqueo de órdenes y la disponibilidad, incluidos los estados localizados de indisponibilidad.
- #25, #28, #30. Mantener visibles la fecha, los filtros y los controles de cierre del calendario de escenas. Añadir navegación semanal, nombres de programaciones en las cabeceras diarias y desplegables adaptados al tema. Mostrar avisos del calendario solo cuando las consultas no estén disponibles, incluyendo el calendario y la fecha.
- #27. Agrupar las programaciones coincidentes en la cronología y la previsión semanal, conservando los niveles individuales de las luces, incluido el cero.
- #29. Plegar las condiciones combinadas por defecto, resumirlas en lenguaje claro y conservar el estado de la sección durante la edición. Aclarar las decisiones de programación en diagnóstico.
- #9, #19, #25. Añadir una tarjeta cronológica de 12/24/48 horas, explicaciones de los horarios, una previsión de siete días y un calendario opcional de solo lectura.
- #12, #22. Añadir modos de coincidencia del título de calendario y simplificar la edición de condiciones anidadas.
- #23, #24. Mejorar los mensajes de validación y normalizar las horas de un solo dígito.
- #20. Exportar diagnósticos filtrados por fecha, con alias e información de cobertura de Recorder, para administradores.
- #26. Añadir Ultracompacto como cuarto diseño de luces, con columnas adaptables.
- #21. Sincronizar los módulos Lovelace existentes gestionados desde la interfaz al iniciar, utilizando la versión instalada del manifiesto. Los usuarios de YAML deben actualizar el recurso manualmente.
- #13. Editar colores en HEX por defecto, con opciones RGB, HSL y paleta nativa.
- #17. Simplificar el editor de luces, agrupando los ajustes avanzados y respetando las capacidades admitidas. Las nuevas luces permanecen sin autorización de control.
- #18. Permitir vincular los iconos y colores de las escenas predeterminadas en cada programación alternativa. Las excepciones locales y la programación permanecen independientes.
- #14: distinguir el modo GLM del control efectivo, simplificar los indicadores de lista, cuadrícula y compacto y contar solo las luces seleccionadas en cada grupo de autoridad.
- #15: nombrar los estados externos conocidos por condición de autoridad y valor requerido en Luces. Las discrepancias sin alias indican ahora control bloqueado. Los alias nunca autorizan órdenes. Consulta la [guía de configuración](docs/disponibilidad.md).
- #10: tolerancia de aviso de indisponibilidad configurable, plazos independientes y duración de recuperación en el registro reciente. El valor predeterminado es cero segundos.
- #11: agrupar los requisitos de autoridad incumplidos por entidad y estado requerido en diagnósticos, sensores y tarjetas. Conservar los contadores existentes y el bloqueo inmediato del control.

## 0.18.0

- Versión estable de RC.1 con la misma lógica de iluminación. Incluye acciones personalizables, iconos y colores de escenas, editores visuales de tarjetas y tarjetas de resumen, luces, diagnóstico y próximo cambio.
- La validación de campo cubrió la cesión de control, la recuperación tras reinicio y una noche prolongada que cruzaba medianoche. Las pérdidas breves de conectividad pueden afectar temporalmente al diagnóstico de todas las luces que comparten un sensor de autoridad (#10, #11).
- Reinicia Home Assistant y actualiza el módulo JavaScript existente a `/global_lighting_manager/glm-actions.js?v=0.18.0`. Recarga cada cliente. Consulta la [guía de tarjetas](docs/tarjetas-glm.md).

## 0.18.0-rc.1

- Primera candidata a versión estable de 0.18. Sin cambios funcionales respecto a la beta 8. Actualizadas las versiones, las instrucciones de instalación y las notas de validación de #8.
- Incluye las tarjetas de resumen, próximo cambio, luces y diagnóstico junto con las acciones rápidas. Se conservan los paneles y las reglas de iluminación existentes.
- Reinicia Home Assistant, actualiza el módulo existente a `/global_lighting_manager/glm-actions.js?v=0.18.0-rc.1` y recarga cada cliente. Consulta la [guía de tarjetas](docs/tarjetas-glm.md).

## 0.18.0-beta.8

- #8: añadir las vistas de luces en cuadrícula y compacto, nombres e iconos por luz, indicadores de brillo, cobertura de potencia en el resumen, iconos de escenas y acciones y cuentas atrás. Las tarjetas existentes conservan la vista de lista. Renueva el recurso existente con `?v=0.18.0-beta.8`.

## 0.18.0-beta.7

- #8: añadir tarjetas de resumen, próximo cambio, luces y diagnóstico, editores visuales y filtros de área. Reinicia HA y renueva el recurso existente glm-actions.js con `?v=0.18.0-beta.7-1`.

## 0.18.0-beta.6

- #7: mantener los ajustes de la tarjeta de acciones separados de la propiedad de diseño asignada por Home Assistant. Conservar tamaños de iconos y columnas en la vista previa, tras cambios de estado y al reconectar. Actualiza la consulta del recurso existente a `?v=0.18.0-beta.6` y recarga una vez.

## 0.18.0-beta.5

- #7: limitar las dimensiones de los iconos y conservar las columnas del panel cuando el navegador pierde temporalmente los estilos de la tarjeta. Volver a aplicar el diseño al reconectar. Actualiza la consulta del recurso existente a `?v=0.18.0-beta.5` y recarga una vez. Sin cambios en el control de iluminación.

## 0.18.0-beta.4

- #6: acceder temporalmente a las acciones ocultas, cancelar sesiones ocultas desde Estado y ejecutar acciones guardadas directamente desde el editor.
- #7: editor visual Lovelace, selector de instalación, tamaños por tarjeta y tinte activo opcional. Actualiza la consulta del recurso existente a `?v=0.18.0-beta.4` y recarga. El YAML de las tarjetas existentes sigue siendo válido.

## 0.18.0-beta.3

- Mostrar los iconos y colores configurados en las cabeceras plegadas de acciones y escenas. Previsualizar inmediatamente los cambios, incluida la eliminación del icono y la restauración de los colores del tema. Sin cambios en el control de iluminación.

## 0.18.0-beta.2

- #1: iconos de acciones, colores opcionales, visibilidad y orden visual. Identificadores de interruptores estables y tarjeta Lovelace dinámica opcional limitada a una entrada.
- #2: iconos y colores de la escena actual y siguiente por luz. La configuración existente utiliza los valores predeterminados del tema. Sin cambios en la programación ni en la prioridad.

## 0.18.0-beta.1

- Mostrar las horas únicamente en las cuentas atrás de una hora o más en el panel GLM y en el ejemplo Lovelace opcional de `extras/lovelace/acciones.yaml`. Sin cambios en la duración de las sesiones ni en el control de luces.

## 0.17.0

Esta versión preliminar acumulativa incluye los siguientes hitos:

- 0.13 · Confirmar el brillo de HA, limitar los reintentos con espera exponencial e informar de los resultados por luz.
- 0.14 · Añadir acciones de administrador para luces individuales, zonas, grupos y reintentos explícitos. Exponer los identificadores en el sensor de resumen.
- 0.15 · Permitir a los administradores ocultar la entrada de la barra lateral, manteniendo los enlaces directos.
- 0.16 · Consolidar las notificaciones persistentes por instalación y retirar las incidencias resueltas.
- 0.17 · Probar mediante simulación los reinicios, la autoridad, la conectividad, los fallos de salida y la recuperación. Documentar la prueba de campo de una luz. La validación física sigue pendiente.

## 0.12.4

Mostrar el aviso de cambios sin guardar junto a los controles inferiores, por encima de los botones en móvil.

## 0.12.3

Centrar los accesos directos a las secciones con iconos únicamente en Estado. Mostrar Guardar y Descartar en una barra inferior persistente solo mientras haya cambios pendientes.

## 0.12.2

Eliminar Estado de las pestañas y del menú desplegable. Mantenerlo como vista inicial y destino al volver mediante la flecha.

## 0.12.1

Utilizar la barra superior de Home Assistant a ancho completo y el componente de menú lateral. Conservar la navegación por secciones y la restauración del desplazamiento. Recurrir a un diseño compacto si HA aún no ha cargado su barra de herramientas.

## 0.12.0

Añadir modos persistentes por instalación, comprobaciones de preparación por luz, supervisión del motor y entidades de Home Assistant para paneles externos. Conservar las instalaciones que ya operan en control real. Inhibir detiene las nuevas órdenes mientras continúan los cálculos.

## 0.11.6

Utilizar una barra de herramientas fija al estilo de Home Assistant con título de sección, conmutador de barra lateral en Estado, flecha de retorno en las subpáginas y menú de navegación de tres puntos. Conservar la barra de pestañas en pantallas anchas.

## 0.11.5

Abrir la barra lateral de Home Assistant desde la cabecera fija de GLM en móvil y cuando la barra lateral está oculta.

## 0.11.4

Utilizar los colores del tema de Home Assistant en navegación, acciones, barras de brillo, campos, interruptores, avisos y copias. Respetar los modos claro y oscuro en los controles nativos.

## 0.11.3

Mantener el título y las pestañas fuera del área de contenido desplazable cuando Home Assistant incrusta el panel en un contenedor de altura automática. Conservar la misma área de desplazamiento durante las actualizaciones en directo.

## 0.11.2

Mantener visibles el título y la navegación del panel durante el desplazamiento. Sustituir el contenido en una sola operación para conservar la posición de desplazamiento y las secciones abiertas de diagnóstico al actualizar Estado y Diagnóstico.

## 0.11.1

Actualizar el diagnóstico cada cinco segundos, conservando las secciones abiertas y la posición de desplazamiento. Pausar la consulta cuando haya cambios sin guardar.

## 0.11.0

Diseño adaptable del panel, controles compactos de acciones y detalles plegables de luces y diagnóstico. Buscar nombres e identificadores de entidades de luz junto a los filtros de zona y grupo. Los campos de brillo y transición de escenas distinguen los valores heredados de los ceros explícitos. Las cabeceras de asignación permanecen visibles al desplazar. Sin migración de configuración ni cambios en el motor de iluminación.

## 0.10.0

Combinar condiciones de días de la semana, fechas y calendarios en grupos anidados. Añadidas exclusiones de trabajo del día siguiente, comprobaciones de calendario con tres valores y plantilla de noche prolongada. Los perfiles existentes conservan sus programaciones originales hasta que se editen. Probado localmente con servicios simulados.

## 0.9.0

Versión preliminar conjunta de los hitos 8 y 9. Añadidos intervalos de fechas, repetición anual, eventos de calendario y vísperas con prioridades de excepción, transiciones por escena y por luz, avisos de errores de calendario y diagnóstico de las transiciones solicitadas. Las programaciones semanales y los valores predeterminados de las luces siguen siendo válidos. Probado localmente con servicios simulados.

## 0.7.0

Buscar entidades por nombre e ID, previsualizar las condiciones de borrador con el evaluador de ejecución, leer resúmenes de disparadores e inspeccionar la última decisión automática de cada acción. Sin migración de almacenamiento.

## 0.6.0

Zonas y grupos independientes, filtros de Estado, destinos dinámicos de acciones y asignación masiva puntual de perfiles. Las configuraciones anteriores funcionan sin modificar sus pertenencias.

## 0.5.0

Programaciones semanales por perfil con escenas independientes y niveles por luz, comprobaciones de conflictos de días y horas explícitas del día siguiente. Las reglas existentes permanecen como predeterminadas. El panel muestra la programación activa y el brillo de la próxima escena.

## 0.4.0

Acciones Ambiente, Temporal y Evento, condiciones anidadas de activación automática, retardos de sensores y reinicio opcional de temporizadores. Las claves de Llegada y Especial existentes se mantienen estables.

## 0.3.3

Gestionar solo los bloqueos de efectos configurados. Añadir reglas globales o por luz bajo demanda, conservando los ajustes existentes.

## 0.3.2

Resúmenes de efectos plegados. Los efectos nuevos y copiados se abren al principio con su nombre seleccionado hasta editarlo. El orden guardado no cambia.

## 0.3.1

Filas de programación desplegables, opciones explícitas de participación, diagnóstico compacto y configuración de respaldo agrupada.

## 0.3.0

Estado adaptable con indicadores de observación y control real, brillo real y objetivo, motivos de inhibición activa, temporizadores acotados HH:MM:SS, sugerencias de entidades y disparadores opcionales. Se conservan la configuración existente y los vencimientos.

## 0.2.2 · Preview

- Añadido recurso gráfico de marca local, requisitos de autoridad de salida más estrictos y comprobaciones de decisiones obsoletas.
- Conservar el nivel base al suspender los horarios. Rechazar órdenes remotas al regulador hasta que pueda leerse la secuencia local.

## 0.2.1 · Preview

- Matriz de asignaciones, inhibición de efectos por luz, disparadores por estado, diagnóstico y descarga de configuración.
- Puente opcional para regulador independiente con reconciliación de secuencia local y vencimiento de respaldo de Llegada. Experimental; requiere prueba física de banco.
- Pruebas de regresión de restauración, autoridad duplicada, puente y disparadores de sesiones. Guías en inglés y español.

## 0.2.0 · Preview

- Perfiles dinámicos, horarios solares, sesiones, condiciones de autoridad y panel administrativo. Las órdenes reales requieren autorización individual por luz.
- Añadidas pruebas del motor, adaptador y DOM y definiciones de workflows.

## 0.1.0

- Contador de luces de solo lectura y flujo de configuración iniciales.
