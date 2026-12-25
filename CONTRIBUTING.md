# Contribuir · Contributing

Incluye versión de HA y GLM, pasos de reproducción, resultado esperado y observado, sin datos personales ni credenciales. Envía los cambios mediante una pull request desde tu fork. Toda luminaria nueva debe empezar en observación. Conserva los bloqueos de autoridad y prueba la cancelación y la restauración.

Report HA and GLM versions, reproduction steps and expected vs actual results. Remove personal identifiers, exports and credentials. Submit a pull request from your fork. New lights must start in observation mode. Test authority guards, cancellation and recovery.

## Principios de diseño · Design principles

Consulta los [principios de GLM y escenarios de aceptación](docs/principios-glm.md). Mantén independientes la autoridad, las entradas y la duración de las intervenciones. Las funciones avanzadas deben ser opcionales.

Keep authority, input events and manual override duration independent. Advanced features must remain optional. See the [design principles and proposed roadmap](docs/principios-glm.md).

## Checks

From a clean environment with Python 3.12+ and Node 24, run:

```sh
python -m pip install astral==2.2 tzdata ruff
ruff check --isolated --select F,I .
python -m unittest discover -s tests -v
npm install --ignore-scripts --no-save jsdom@27
node tests/panel.cjs
node tests/shelly.cjs
```

The Python suite includes 24 schedule points, 40 priority steps and 30 recovery cases, plus additional multi-light and mocked runtime tests. The JS suites exercise a simulated DOM and a mocked Shelly runtime. They do not prove compatibility with installed devices. The workflow also defines a temporary HA smoke test against the official container. Never point automated tests at production hardware.
