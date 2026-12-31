# Roadmap de GLM hacia 1.0.0

[English](ROADMAP.md) · **Español** · [Issues abiertas](https://github.com/DiegoFerG/ha-global-lighting-manager/issues?q=is%3Aissue+is%3Aopen)

**Plan aprobado: 30 de diciembre de 2026.** Punto de partida: 0.20.0 estable; rama develop en 0.21.0-beta.8 (beta candidata). Este documento describe objetivos de futuro, no funcionalidades ya implementadas ni fechas de publicación. La 1.0.0 será la primera versión completa y madura: ninguna de las capacidades de este roadmap se aplaza por defecto a post-1.0.

**Condición de salida de 0.21:** identidad Global Lighting Manager, cambio de dominio y prueba de exportación/importación JSON v1 de Garden antes de la estable 0.21.0 ([#89](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/89)).

- Condición: explicar Control deshabilitado y devolución de autoridad externa ([#91](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/91)).

- Condiciones continuas de aplicación solo de noche ([#92](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/92)): implementación beta 6, pendiente de validación de campo.

- Zonas jerárquicas y grupos transversales ([#96](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/96)): beta 8 modelo, destinos heredados y migración; beta 9 árbol y grupos completos; requisito de la estable 0.21.0.

## Política de versionado

Usar `MAYOR.MENOR.PARCHE`:
- `0.21.0`, `0.22.0`, etc.: nueva etapa funcional importante, con su propia rama y validación.
- `0.21.1`, `0.21.2`, etc.: correcciones compatibles y refinamientos menores sin inaugurar una nueva etapa. El último número ya no permanece siempre a cero.
- `0.22.0-beta.1`, `0.22.0-beta.2`, `0.22.0-rc.1`: prepublicaciones de la próxima versión, no releases estables. Una nueva funcionalidad importante o un cambio de arquitectura exige la siguiente etapa, no un parche.
- `1.0.0`: versión completa validada, sin funcionalidades nuevas respecto a la última RC aprobada.

## Roadmap funcional aprobado

| Versión | Etapa | Alcance | Issues |
|---|---|---|---|
| 0.21.0 | Experiencia de usuario y Marketplace | Experiencia básica/intermedia/avanzada, asistentes contextuales, buscador, alta y mantenimiento de luces/entradas, detección de gestos, revisiones de configuración, bandeja de descubrimiento, ayuda, documentación EN/ES, Wiki y canales de feedback; primera solicitud al catálogo tras validación. | [#43](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/43) · [#44](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/44) · [#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48) · [#49](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/49) · [#50](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/50) · [#51](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/51) · [#52](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/52) · [#53](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/53) · [#56](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/56) · [#57](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/57) · [#96](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/96) |
| 0.22.0 | Presentación y tarjetas | GLM Visual, Minimal y Personalizado, selección individual por usuario y tarjeta, catálogo Lovelace y composición automática, temporizadores rápidos, ampliación base de API pública; conservar gráficos existentes. | [#83](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/83) · [#45](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/45) · [#46](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/46) |
| 0.23.0 | Estadísticas y energía | Consumo por instalación/luz/zona/grupo, periodos, horas, cobertura, anomalías, tarjetas visuales/minimalistas y sensores opcionales; sin duplicar mediciones. | [#47](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/47) |
| 0.24.0 | Confirmación y entrega fiable | Tolerancias por dispositivo, confirmación real, reintentos, fallos silenciosos, órdenes redundantes y alertas individuales. | [#70](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/70) |
| 0.25.0 | Transiciones y recuperación | Protección de apagados, recuperación selectiva tras reconexión, cancelación de objetivos caducados, reinicio/recarga y recuperación de autoridad LOGO!. | [#71](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/71) |
| 0.26.0 | Intervenciones externas | Detección opcional de órdenes externas, políticas de retorno, diagnóstico de origen/conflictos y convivencia con HA y otros gestores. | [#72](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/72) · [#48](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/48) |
| 0.27.0 | Compatibilidad de dispositivos | Luces binarias, capacidades detectadas, transiciones diferenciadas, parámetros de respuesta y entrega por dispositivo. | [#55](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/55) · [#73](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/73) |
| 0.28.0 | Sensores y motor solar | Histéresis y protección contra oscilación/bucles/ráfagas, datos obsoletos e inválidos, fuentes alternativas, eventos solares ausentes, DST y calendarios. | [#77](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/77) |
| 0.29.0 | Plantillas y captura de escenas | Capturar estados, importar escenas compatibles de HA, compartir plantillas parciales de perfil/escena/acción, biblioteca reutilizable y mapeo seguro. | [#78](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/78) |
| 0.30.0 | Gestor avanzado de pulsadores | Biblioteca de mandos multibotón y definiciones, gestos nativos/virtuales, rebotes, mantener/soltar, regulación y límites de seguridad, importación/exportación. | [#74](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/74) |
| 0.31.0 | Zonas inteligentes | Presencia y ocupación, contextos personalizados, reutilización de la jerarquía 0.21, sugerencias de áreas nativas de HA, clasificación funcional y sensores agregados. | [#76](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/76) |
| 0.32.0 | Programaciones avanzadas | Saltar próximo cambio, suspender hasta una fecha, ejecución única, excepciones, edición rápida, etiquetas y filtros; recuperar escena vigente. | [#75](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/75) |
| 0.33.0 | Regulación global de intensidad | Escalar niveles conservando proporciones originales, control por ámbito, excepciones, acciones temporales, tarjetas y servicios validados. | [#79](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/79) |
| 0.34.0 | Iluminación en color | RGB y temperatura de color, escenas mixtas, transiciones, detección de capacidades, intervención manual por atributo y compatibilidad. | [#80](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/80) |
| 0.35.0 | Iluminación adaptativa | Curvas de intensidad por tiempo, sol y lux; transiciones suaves, intervalos, límites y suspensión contextual en el mismo motor. | [#81](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/81) |
| 0.36.0 | Simulador integrado | Reloj virtual, jornadas aceleradas, dispositivos y escenarios virtuales, fallos/autoridad, visualización de decisiones y aislamiento total del control real. | [#84](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/84) |
| 0.37.0 | GLM Script (GLMS) | Lenguaje declarativo nativo, gramática/AST, intérprete aislado, validador, parámetros, bucles, condiciones, paralelismo, límites, editor de código y biblioteca. | [#85](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/85) |
| 0.38.0 | GLM Animated Actions | Animaciones de inicio/finalización y repetición acotada, rutas reversibles, secuencias de brillo/color y transiciones, integración con prioridades, cancelación y simulador. | [#86](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/86) |
| 0.39.0 | Editor visual GLMS | Editor de bloques con diseño propio, generación de GLMS, importación representable sin pérdida, validación, depuración y previsualización simulada. | [#87](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/87) |
| 0.40.0 | Estabilización final | Auditoría, rendimiento, seguridad y aislamiento de scripts/simulador, regresiones, migración/rollback, compatibilidad HA, accesibilidad, traducciones, diagnóstico y soporte. | [#82](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/82) · [#52](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/52) |
| 1.0.0 | Primera versión completa | Todas las capacidades anteriores implementadas y validadas; candidata estable aprobada, documentación y Marketplace, publicación sin nuevas funcionalidades respecto a la última RC. | [#88](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/88) |

### Secuencia y dependencias

1. **0.21–0.23: experiencia, presentación y energía.** Conservar en 0.21 las funciones ya entregadas en las betas y no degradar la compatibilidad; completar las funciones redistribuidas en sus versiones asignadas. Primera propuesta de catálogo: estable 0.21.0 completamente bilingüe, validada, con pruebas de instalación real. La aprobación depende de mantenedores externos.
2. **0.24–0.28: robustez del núcleo.** Los riesgos críticos que afecten a una versión anterior se corrigen antes de publicarla (en su parche si procede); no esperar a la etapa de mejora para un fallo bloqueante.
3. **0.29–0.33: automatización avanzada.** Mantener un único resolver, permisos y autoridad. Las nuevas entidades o plantillas no conceden permiso de control real.
4. **0.34–0.35: iluminación avanzada.** Color antes de adaptación continua; no enviar atributos incompatibles y conservar iluminación de base suficiente.
5. **0.36–0.39: creación avanzada.** El simulador precede a GLMS; el lenguaje propio precede a las animaciones y al editor de bloques. Editor textual y visual comparten AST, validador e intérprete; las secuencias entregan objetivos al motor de GLM, nunca órdenes directas que lo eludan. El simulador es aislado y no invoca servicios físicos. El editor visual permite generar el mismo GLMS que se escribe manualmente y conserva código no representable.
6. **0.40 y 1.0: estabilización y salida.** Auditoría final y matriz de regresión; todas las capacidades aprobadas son requisito de 1.0. Verificar evidencia, no solo el número de versión.

## Requisitos transversales de cada versión

- [ ] Rama funcional independiente; preservar main como línea estable, desarrollar en develop/ramas funcionales e integrar mediante cambios revisables. Mantener el roadmap común en main y develop.
- [ ] Criterios de aceptación por issue, pruebas unitarias/integración/frontend/compatibilidad, regresión y casos de autoridad, permisos y recuperación (#82). Probar instalaciones representativas; las pruebas virtuales no emiten órdenes físicas y toda prueba real requiere autorización.
- [ ] Migraciones/rollback y preservación de permisos, datos, configuraciones y tarjetas existentes. No eliminar funcionalidades para simplificar la interfaz.
- [ ] EN/ES completos (inglés principal), temas HA, móvil y escritorio, teclado/accesibilidad; mantener documentación, Wiki, changelog, API pública y ejemplos al día. Exponer datos cuando su funcionalidad exista (#44, #45, #46, #52, #56, #57).
- [ ] Prerelease beta, corregir incidencias en revisión, RC cuando corresponda; comprobar CI, hassfest, Marketplace y versiones HA soportadas, publicar estable solo con evidencia. El catálogo depende de revisión externa.
- [ ] Mantener issues abiertas mientras no esté acreditada su aceptación, etiquetar con los formularios existentes (enhancement + feedback para mejoras, documentation/beta-testing cuando proceda) y prioridad. Revisar cambios de alcance en roadmap antes de reasignar.

## Criterios de salida de 1.0

[#88](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/88) y [#82](https://github.com/DiegoFerG/ha-global-lighting-manager/issues/82) recogen la validación final. Toda capacidad aprobada debe estar disponible y probada; no confundir un roadmap con una release. No hay fechas comprometidas. La planificación se actualiza de forma explícita en ambos idiomas y ramas.
