# Hoja de ruta propuesta · GLM 0.21
     
**Estado** 0.20.0 estable publicada; 0.21.0-beta.3 en consolidación sin publicar. La 0.21.0 estable será la primera candidata al catálogo por defecto del Marketplace.

[Propuesta detallada de interfaz y recorridos](interfaz-021-propuesta.md). Pendiente de validar.

## Extensión aprobada: zonas jerárquicas (#96)

- Beta 8: modelo, zona superior opcional, resolución de descendientes, validación y compatibilidad de datos.
- Beta 9: árbol desplegable y grupos transversales basados en zonas, asistentes, documentación y pruebas.
- RC: regresión y migración antes de la estable 0.21.0. La parte de presencia/contexto de #76 permanece en 0.31.

## Objetivo

Facilitar la configuración cotidiana desde Home Assistant, conservar el acceso a todas las opciones avanzadas y reducir la distancia entre la documentación y la versión instalada.

## Propuesta de alcance

| Orden | Trabajo | Referencia | Prioridad |
|---|---|---|---|
| 1 | Corregir la documentación de la RC y establecer comprobaciones de enlaces y versiones | Auditoría documental | Alta |
| 2 | Revisar navegación, formularios, estados y accesibilidad de todo el panel | [#43](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/43) | Alta |
| 3 | Añadir asistentes de alta de luz y creación de escena, con resumen y validación | #43 | Alta |
| 4 | Documentar configuración básica, media y avanzada y datos públicos | [#44](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/44) | Alta |
| 5 | Ampliar el catálogo de tarjetas Lovelace predefinidas | [#46](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/46) | Alta |
| 6 | Exponer datos propios y estadísticas energéticas | [#45](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/45) y [#47](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/47) | Alta |
| 7 | Asistentes para entradas físicas y acciones, ayuda contextual y puesta en marcha | #43 y [#50](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/50) | Alta |
| 8 | Sustitución de dispositivos, habilitación y dependencias | [#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48) | Alta |
| 9 | Duplicación, búsqueda global y prueba de entradas | [#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48) y [#50](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/50) | Media |
| 10 | Historial de revisiones recuperables | [#49](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/49) | Media |

## 1. Documentación

- La documentación de develop se ha consolidado para la RC1. Revisar la paridad de las guías al incorporar funciones de 0.21. Distinguir la versión estable publicada en main de la candidata en develop y usar instrucciones acordes con cada una.
- Revisar el catálogo y su documentación al ampliar las tarjetas de 0.21. Revisar la lista completa, incluida Energía, y comprobar los ejemplos contra el módulo JavaScript.
- [#56](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/56): adoptar inglés como idioma principal de la documentación pública antes del Marketplace. `README.md` en inglés y `README.es.md` con traducción española completa, con navegación entre idiomas; organizar guías equivalentes en `docs/en/` y `docs/es/` (estructura orientativa), conservar enlaces históricos y actualizar ambos idiomas en cada PR. Revisar paridad de instalación, permisos, entradas, energía y recuperación. Coordinar con #44 y #53. Las traducciones y la interfaz española deben conservarse íntegramente.
- La planificación histórica de #17 se ha retirado de docs/principios-glm.md. Conservar su contexto histórico y actualizar la planificación.
- Mantener actualizadas las referencias de versión en docs/disponibilidad.md y distinguir instrucciones históricas de las vigentes. Mantener intactas las guías de pruebas históricas salvo errores.
- Documentar el contrato público de Overview y Scene catalog, las unidades, los valores nulos y la diferencia entre objetivo, lectura y autoridad. Incluir ejemplos copiables de tarjetas y automatizaciones que usen campos públicos reales, con identificadores de ejemplo.
- Verificar enlaces relativos, versiones del manifiesto y ejemplos de configuración mediante pruebas automáticas donde sea viable.

- [#57](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/57): implementar GitHub Wiki bilingüe, con Home inglesa y equivalente español, navegación compartida, guías para usuarios de todos los niveles y enlaces de soporte. La fuente de documentación versionada permanece en el repositorio principal (#56); publicar la wiki a partir de la documentación estable con un proceso reproducible, sin mantener dos copias editoriales independientes ni mezclar betas. Hito previo al Marketplace.

## 2. Interfaz

- Inventariar todas las pantallas, diálogos y editores. Unificar navegación, terminología, indicadores y presentación de errores.
- Respetar temas de Home Assistant, contraste, teclado, pantalla táctil y tamaños móviles. Revisar selectores nativos y estados deshabilitados.
- Ofrecer una ruta guiada para una luz y una escena, con valores recomendados, revisión antes de guardar y alta inicial en observación.
- Mostrar opciones avanzadas bajo demanda. Mantener edición directa de perfiles, permisos, prioridades y eventos sin pérdida de datos al cambiar de vista.
- Evaluar después asistentes para asociar pulsaciones y acciones, aprovechando el detector existente. Confirmar los destinos y los permisos antes de guardar.

## 3. Datos propios y tarjetas Lovelace

### Límite de los datos

GLM expone los datos que calcula, almacena o gestiona directamente. La temperatura del dispositivo, cobertura Wi-Fi, tensión, corriente y otras lecturas suministradas por el dispositivo se consultan en sus entidades originales de Home Assistant. No crear sensores ni asociadores de telemetría para duplicarlas. Conservar los contratos públicos existentes por compatibilidad y distinguir las lecturas externas de los objetivos y decisiones propios de GLM.

### Datos candidatos

- Escena y perfil vigentes, próximas transiciones, objetivo de brillo, intervención y origen de la decisión, permisos, autoridad efectiva y estado de entrega conocido por GLM.
- Acciones activas, destinos y vencimientos, decisiones e incidencias registradas por GLM.
- Energía contabilizada por GLM, periodos y horas encendidas cuando exista cobertura válida. Diferenciar medición de estimación y evitar duplicar contadores compartidos. Evaluar sensores dedicados por instalación, zona y luz con exposición opcional para evitar exceso de entidades.
- Documentar unidades, valores ausentes, marcas de tiempo y límites del contrato público.

### Catálogo de tarjetas listas para usar

- Revisar y completar las tarjetas existentes de acciones rápidas, resumen, próximo cambio, luces, diagnóstico, cronología y energía según el catálogo real del módulo.
- Proponer tarjetas predefinidas de escena y perfil vigentes, programación y próximos cambios, luces y zonas, acciones e intervenciones, permisos y autoridad, historial de decisiones y energía por periodo.
- Ofrecer selección por instalación, zona, grupo o luz cuando proceda, editor visual con opciones sencillas y valores predeterminados útiles. Permitir ajustes avanzados de aspecto y filtros.
- Registrar las tarjetas en el selector de Home Assistant con nombres y descripciones comprensibles. Mostrar estados vacíos y datos ausentes. Mantener compatibilidad con las tarjetas y recursos ya instalados.
- Incluir ejemplos YAML opcionales y una guía para añadir cada tarjeta desde el editor visual. Verificar los recorridos en móvil y escritorio con ambos temas.

## 4. Ideas para validar

- Ayuda contextual que explique el efecto de una opción y enlace a su sección de la guía.
- Pruebas visuales de los recorridos básicos y avanzados en temas claro y oscuro, en móvil y escritorio.
- Mejoras de diagnóstico basadas en incidencias reales de la RC1. Registrar reproducción y gravedad antes de ampliar el alcance.

## 5. Mantenimiento y puesta en marcha

- Sustituir dispositivos y conservar sus asociaciones compatibles; validar capacidades y autorización de control. Activar/desactivar luces, pulsadores y gestos de forma individual o agrupada y duplicar sus configuraciones con revisión de conflictos ([#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48)).
- Vista navegable de dependencias con accesos directos a los editores, también durante sustitución y eliminación ([#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48)).
- Historial acotado y recuperable de revisiones de configuración, con diferencias y recuperación como borrador ([#49](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/49)).
- Buscador global, asistente de configuración inicial desde una instalación vacía y modo de prueba de detección de entradas que no emita órdenes por sí mismo ([#50](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/50)).
- La simulación avanzada se reserva para después de 1.0.

## 6. Hito previo a 1.0: inclusión en el Marketplace de Home Assistant

**Prioridad alta.** Publicar GLM en el catálogo predeterminado con una versión 0.x estable, antes de 1.0, para obtener feedback de más usuarios y usarlo al consolidar la primera versión mayor. Primera versión objetivo para el catálogo por defecto: 0.21.0 estable, con interfaz y documentación completas en inglés y español, y todos los criterios de estabilidad y validación cumplidos. No es un requisito esperar hasta 1.0.

- [#51](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/51): auditar y preparar el repositorio para superar todas las comprobaciones oficiales, sin exclusiones, además de la regresión propia.
- Validar `hacs/action` como integración (eliminar los ignores de topics y description una vez resueltos), añadir hassfest y verificar estructura, metadatos, licencia, icono, documentación y compatibilidad.
- Publicar una release 0.x estable después de superar las pruebas y reunir las evidencias exigidas por el catálogo.
- Solicitar la inclusión mediante PR en [hacs/default](https://github.com/hacs/default), atender la revisión y comprobar la instalación directa desde el catálogo tras su aprobación.
- Abrir un periodo de feedback, registrar incidencias y priorizar correcciones de estabilidad y usabilidad para 1.0. La fecha de inclusión depende de la revisión externa.


### Feedback y comunidad antes de la publicación

- [#53 — Canales de feedback en GitHub](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/53): habilitar Discussions, formularios de issues, etiquetas, flujo de triaje, enlaces de soporte y preparar un hilo en la comunidad de Home Assistant. Puede empezar inmediatamente, independiente de la versión de GLM.
- [#52 — Ayuda y soporte en GLM](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/52): sección integrada en el panel para documentación, incidencias, propuestas, comunidad, novedades y exportación local de diagnóstico anonimizado, con revisión voluntaria y permisos adecuados.
- Tener estos mecanismos operativos antes de la solicitud al Marketplace. Priorizar estabilidad y usabilidad a partir de feedback real durante las versiones 0.x. Sin telemetría ni envío automático de datos.

La simulación avanzada permanece fuera del alcance hasta después de 1.0. La preparación del repositorio puede avanzar en paralelo al desarrollo de 0.21, sin alterar los criterios de entrega de esa versión. [Requisitos oficiales](https://contributors.home-assistant.io/marketplace/guides/catalog/).

## Criterios de aceptación

1. Una persona nueva puede dar de alta una luz y crear una escena sin editar YAML ni conceder control real automáticamente.
2. Una configuración avanzada existente conserva sus valores y puede editarse desde el panel.
3. Las tarjetas predefinidas se añaden desde el selector y funcionan con valores predeterminados. Los ejemplos de sensores y automatizaciones funcionan con datos ausentes y con varias escenas simultáneas. Leer sensores no actúa sobre luces.
4. Los cambios se revisan antes de guardar y se mantienen las protecciones de permisos y autoridad.
5. Se comprueban navegación, contraste y accesibilidad en escritorio y móvil.

## Secuencia de validación

1. Mantener la RC1 funcionando durante unos días con la configuración de control ya validada y registrar fallos de campo. Usar el modo Observación para ensayos que no deban enviar órdenes.
2. Revisar alcance y prioridades de esta propuesta. Llevar a 0.20 cualquier defecto que comprometa el control o la recuperación.
3. Tras aprobar el alcance, separar cambios en entregas pequeñas con pruebas de regresión. La 0.21 no tiene fecha ni número de betas fijados.
