# Propuesta de interfaz de GLM · 0.21

Borrador de diseño para validar antes de implementar. Referencias [#43](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/43), [#44](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/44), [#45](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/45), [#46](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/46) y [#47](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/47).

## Navegación propuesta

| Sección | Contenido |
|---|---|
| Inicio | Estado general, escena vigente, próximo cambio, luces y avisos |
| Iluminación | Luces, zonas y grupos |
| Programación | Escenas, perfiles, horarios y calendarios |
| Control | Acciones, pulsadores, interruptores e intervenciones |
| Estadísticas | Energía, horas y evolución |
| Diagnóstico | Salud de GLM, autoridad, incidencias e historial |

Configuración mediante un engranaje superior para permisos, copias, ajustes generales y opciones avanzadas. Mantener acceso a las funciones actuales y revisar enlaces directos existentes.

## Inicio

Responder a qué está iluminado, qué escena funciona, qué sucederá después y si hay problemas. Mostrar tarjetas de escena, próximo cambio, luces encendidas y totales, control, energía de hoy e incidencias. Debajo, tarjetas de luces con objetivo y origen de la decisión. Desplegar los detalles técnicos bajo demanda. Mostrar por separado varias escenas vigentes y datos ausentes.

## Niveles de configuración

- Básico con asistentes, lenguaje comprensible y valores recomendados.
- Intermedio con edición directa de escenas, horarios, grupos y acciones.
- Avanzado con prioridades, autoridad, condiciones combinadas, permisos y diagnóstico.

El nivel se guarda como preferencia de presentación. Cambiarlo conserva todos los valores y permite acceder a opciones avanzadas desde cualquier nivel. Validar si la preferencia debe ser por usuario o por instalación.

## Asistentes

| Asistente | Pasos |
|---|---|
| Añadir luz | Entidad, zona, perfil, asociación opcional de pulsador o interruptor, revisión |
| Crear escena | Nombre, luces, brillo, horario, revisión |
| Crear programación | Días, orden de escenas, revisión |
| Asociar pulsador | Detectar gesto, elegir acción, destinos, revisión |
| Crear acción | Tipo, destinos, duración, condiciones |
| Configurar respaldo | Autoridad, estado permitido, verificación |

Ofrecer Anterior, Siguiente, Cancelar y Guardar. Las luces nuevas quedan en observación. Autorizar el control real exige una decisión explícita y revisión. La detección de gestos depende de lo que comunique Home Assistant.

## Editor gráfico de escenas

Mostrar una línea temporal editable del brillo y una tabla alternativa por hora, escena y luz. Ejemplo ilustrativo para tres faroles

| Hora | Escena | O01 | O02 | O03 |
|---|---|---|---|---|
| 18:00 | Atardecer | 50 % | 25 % | 50 % |
| 22:00 | Noche | 25 % | 5 % | 35 % |
| 00:15 | Madrugada | 15 % | 0 % | 20 % |
| 08:00 | Día | 0 % | 0 % | 0 % |

Al seleccionar una escena editar icono, color, hora o condición solar, luces, deslizadores y transición. Vista previa informativa sin órdenes físicas. Mostrar herencia, excepciones y día siguiente de forma explícita. Conservar alternativas por teclado y formulario.

## Gestión de luces

Tarjetas desplegables con nombre, icono, objetivo, perfil, zona, grupos, permiso y autoridad efectiva. Acceso a Editar y detalles. Selección múltiple para asignar perfiles u otros valores compatibles, con revisión de los destinos afectados antes de guardar. Respetar capacidades de cada luz y permisos individuales.

## Control

Mostrar cada asociación con entrada, gesto, resultado y destino. Por ejemplo, pulsador A01 con gesto simple para conmutar, largo para encendido forzado y triple para Última revisión. Ofrecer Detectar pulsación cuando la entidad permita identificarla. Presentar prioridades y condiciones complejas bajo demanda. Explicar duración y vuelta a Auto.

## Diagnóstico

Mostrar estado general y avisos con texto e iconos. Distinguir correcto, atención, incidencia y observación. Al abrir un aviso explicar la causa y enlazar con el ajuste correspondiente. En «¿Por qué está así?» mostrar la secuencia de decisiones, autoridad, permiso y entrega. Desplegar datos técnicos e historial.

## Estadísticas

Mostrar potencia contabilizada, consumo por día, semana, mes y año, horas encendidas y distribución por luz, zona y grupo. Comparar periodos e indicar cobertura, estimaciones y contadores compartidos. Exponer cálculos propios de GLM. Temperatura, Wi-Fi, tensión y corriente permanecen en sus entidades originales del dispositivo.

## Diseño común

- Usar colores y tipografía del tema activo de Home Assistant, iconos MDI y componentes coherentes.
- Adaptar navegación, tarjetas y formularios a móvil y escritorio. Verificar contraste, teclado, pantalla táctil y temas claro y oscuro.
- Añadir ayuda contextual y desplegables legibles.
- Mantener Guardar y Descartar accesibles cuando haya cambios. Revisar y confirmar cambios que afecten al control real.

## Paneles y tarjetas

Añadir una sección para descubrir tarjetas Lovelace, previsualizarlas y obtener su configuración. La vía básica es el selector visual de Home Assistant. Conservar YAML opcional, filtros y personalización avanzada.

| Tarjeta | Uso |
|---|---|
| Resumen | Estado general |
| Escena vigente | Escena y perfil |
| Luces | Estado y control autorizado |
| Zonas y grupos | Resumen por conjunto |
| Cronología | Programación |
| Próximo cambio | Siguiente transición |
| Acciones rápidas | Activación y cancelación |
| Energía | Estadísticas |
| Diagnóstico | Incidencias y autoridad |

Reutilizar tarjetas existentes, mantener compatibilidad y contemplar datos ausentes y varias instalaciones. Véase #46.

## Orden propuesto

1. Navegación, diseño visual y componentes comunes.
2. Inicio y gestión de luces.
3. Editor gráfico de escenas y programación.
4. Asistentes de configuración.
5. Control de acciones y pulsadores.
6. Diagnóstico y estadísticas.
7. Catálogo Lovelace y documentación.

Cada entrega debe incluir pruebas de regresión, permisos, temas y tamaños de pantalla. Validar los recorridos básicos y avanzados y la conservación de configuraciones existentes. La RC1 permanece independiente de este borrador.

## Fase 1 · Base de navegación implementada

En `feature/0.21.0`, la navegación agrupa las páginas existentes en Inicio, Iluminación, Programación, Control, Estadísticas y Diagnóstico. Configuración da acceso a copias y ajustes. Las asociaciones de entradas siguen editándose en Luces y se abren también desde Control. Las asignaciones se muestran en Más opciones en la vista básica.

El nivel básico, intermedio o avanzado se guarda en el navegador cuando el almacenamiento está disponible. Ajusta la ayuda contextual y la presentación de las asignaciones. Los asistentes y el editor gráfico de escenas se abordarán en sus fases correspondientes. Cambiar de nivel conserva la configuración y los permisos.

### Validación

- Comprobar navegación y foco con teclado, móvil y escritorio, y temas claro y oscuro.
- Verificar que se puede abrir cada página existente, incluidas las entradas físicas y las asignaciones desde la vista básica.
- Cambiar el nivel, recargar y comprobar la preferencia. Con almacenamiento bloqueado se utiliza la vista básica.
- Editar un borrador, navegar y comprobar Guardar y Descartar. Revisar la confirmación de permisos antes de cualquier control real.
- Las pruebas DOM de `tests/panel.cjs` cubren navegación, nivel, persistencia y acceso a entradas y asignaciones. La validación visual en Home Assistant queda pendiente.

### Asociación durante el alta de una luz

El asistente de nueva luz ofrecerá un paso opcional para elegir una entrada existente o crear una asociación. Permitirá detectar el gesto con el detector actual, mostrar la entidad y el gesto y elegir la acción y duración. Se podrán añadir gestos independientes o saltar el paso. La detección no enviará órdenes. Se revisarán duplicados y permisos antes de guardar. La luz comenzará en observación.

### Eliminar luces, entradas y gestos

Ofrecer acciones visibles de eliminación en cada tarjeta de luz y de pulsador o interruptor, y en cada gesto. Permitir retirar un gesto sin afectar a los demás o una entrada completa con sus asociaciones. Mostrar las dependencias y facilitar su resolución antes de guardar. Mantener el borrador y la posibilidad de descartar. La eliminación afecta exclusivamente a la configuración de GLM, conserva las entidades de Home Assistant y respeta las protecciones de control real.

## Mejoras complementarias aprobadas

- **Gestión de luces y Control** ([#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48)). Sustituir entidades conservando configuraciones compatibles; habilitar y deshabilitar luces, entradas y gestos; duplicar configuraciones. Mostrar una vista de dependencias con navegación directa y revisión de cambios.
- **Configuración** ([#49](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/49)). Historial acotado de revisiones guardadas con diferencias, recuperación como borrador y confirmación de permisos.
- **Navegación, Inicio y Control** ([#50](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/50)). Buscador global de elementos, asistente inicial hasta la primera luz y horario con pulsador opcional, y prueba de detección de entradas sin emisión de órdenes por sí misma.

La simulación avanzada queda prevista para después de 1.0. Las mejoras indicadas están pendientes de implementar.
