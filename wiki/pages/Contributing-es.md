# Contribuir a GLM

> Documentación de GLM estable [v0.19.0](https://github.com/DiegoFerG/ha-garden-lighting-manager/releases/tag/v0.19.0). Para otras versiones, consulta las notas de versión.

[English](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Contributing) · **Español** · [Código de conducta](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Code-of-conduct) · [Política de seguridad](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Security-policy)

## Comunidad y feedback

Utiliza [Discussions](https://github.com/DiegoFerG/ha-garden-lighting-manager/discussions) para consultas, ideas y pruebas beta. Utiliza los [formularios de incidencias](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/new/choose) para errores reproducibles y propuestas concretas. Se admite tanto inglés como español.

Al informar de un error, indica las versiones de HA y GLM, pasos de reproducción, resultado esperado y observado. Elimina identificadores personales, exportaciones y credenciales. Comunica las vulnerabilidades potenciales de forma privada, según la política de seguridad.

Los responsables identifican la versión afectada, clasifican y priorizan las aportaciones, verifican la reproducción y convierten las propuestas listas en incidencias con seguimiento. Vinculan las correcciones a la incidencia y a la versión que las incorpora.

## Principios de diseño

Envía los cambios mediante una pull request desde tu fork. Toda luminaria nueva debe empezar en observación. Conserva los bloqueos de autoridad y prueba la cancelación y la restauración. Mantén independientes la autoridad, las entradas y la duración de las intervenciones. Las funciones avanzadas deben ser opcionales. Consulta los [principios de GLM](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Design-principles-es).

## Documentación

El inglés es el idioma principal y se mantiene la traducción completa al español. Actualiza ambos idiomas en la misma PR cuando cambie el comportamiento. Conserva identificadores técnicos y ejemplos. Mantén la documentación vinculada a la versión adecuada y distingue las versiones preliminares de las estables. Consulta el [índice de documentación](https://github.com/DiegoFerG/ha-garden-lighting-manager/wiki/Home-es).

## Comprobaciones

Desde un entorno limpio con Python 3.12+ y Node 24, ejecuta:

```sh
python -m pip install astral==2.2 tzdata ruff
ruff check --isolated --select F,I .
python -m unittest discover -s tests -v
npm install --ignore-scripts --no-save jsdom@27
node tests/panel.cjs
node tests/shelly.cjs
```

La batería de Python incluye 24 puntos de programación, 40 pasos de prioridad y 30 casos de recuperación, además de pruebas con varias luces y un entorno simulado de ejecución. Las pruebas JS utilizan un DOM simulado y una ejecución Shelly simulada. No acreditan la compatibilidad con los dispositivos instalados. El workflow también realiza una prueba breve de HA con el contenedor oficial. No ejecutes pruebas automatizadas contra dispositivos de producción.
