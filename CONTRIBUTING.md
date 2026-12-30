# Contributing to GLM

**English** · [Español](CONTRIBUTING.es.md) · [Code of conduct](CODE_OF_CONDUCT.md) · [Security policy](SECURITY.md)

## Community and feedback

Use [Discussions](https://github.com/DiegoFerG/ha-garden-lighting-manager/discussions) for questions, ideas and beta feedback. Use the [issue forms](https://github.com/DiegoFerG/ha-garden-lighting-manager/issues/new/choose) for actionable bugs and feature requests. English and Spanish are both welcome.

For bug reports, include the HA and GLM versions, reproduction steps and expected versus actual results. Remove personal identifiers, exports and credentials. Report potential security vulnerabilities privately, as described in the security policy.

Maintainers identify the affected version, classify and prioritize feedback, verify reproducibility and convert ready proposals into tracked issues. Link fixes to the issue and the release in which they are delivered.

## Design principles

Submit changes through a pull request from your fork. New lights must start in observation mode. Test authority guards, cancellation and recovery. Keep authority, inputs and override duration independent. Advanced features must remain optional. See the [design principles (Spanish)](docs/principios-glm.md).

## Documentation

English is the primary language and Spanish is maintained as a complete translation. Update both language versions in the same PR when behavior changes. Preserve technical identifiers and examples. Keep documentation tied to the correct release and distinguish pre-releases from stable releases. See the [documentation index](docs/en/index.md).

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
