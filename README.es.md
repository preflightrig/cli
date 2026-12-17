# preflightrig

**La IA ya programa sola. Solo necesita el entorno correcto.**

[![npm](https://img.shields.io/npm/v/preflightrig?color=2563EB&label=npm)](https://www.npmjs.com/package/preflightrig)
[![CI](https://github.com/preflightrig/cli/actions/workflows/ci.yml/badge.svg)](https://github.com/preflightrig/cli/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/license-MIT-111317)](https://github.com/preflightrig/cli/blob/main/LICENSE)

> **Idioma:** [English](https://github.com/preflightrig/cli/blob/main/README.md) | Español

Un agente trabaja sin adivinar cuando el repositorio le da cuatro cosas: instrucciones escritas, una spec a la que apuntar, tests que demuestran que el cambio funciona y un linter que atrapa el resto. `preflightrig check` te dice cuáles de esas cuatro tiene tu repositorio y cómo añadir las que faltan.

```bash
npx preflightrig check
```

![preflightrig check en un repositorio con instrucciones, tests y linter pero sin specs: 3/4 checks passed, con la pista de añadir specs/<change>.md](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-output.png)

La salida del comando está en inglés.

## Qué comprueba

| Comprobación | Pasa cuando |
| --- | --- |
| Instrucciones para agentes | Hay un `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules` o `.clinerules` que no está vacío, o una carpeta `.cursor/rules/` con archivos. Vale cualquier agente; ninguno tiene preferencia. |
| Specs | `specs/` o `docs/specs/` contiene al menos un archivo Markdown. Los archivos de test `*.spec.ts` no cuentan. |
| Tests | `package.json` tiene un script `test` que no es el de relleno de npm (`echo "Error: no test specified" && exit 1`). |
| Linter | Hay un archivo de configuración de ESLint, Biome u Oxlint, o `eslintConfig` en `package.json`. |

## Qué no hace

- **No escribe.** Solo lee archivos de la carpeta que le indicas. Un test comprueba que la carpeta queda idéntica, byte a byte, después de ejecutarlo.
- **No envía nada.** Sin telemetría ni llamadas a la red. El código publicado no importa ningún módulo de red, y lo garantizan un test y una regla del linter.
- **No tiene dependencias en tiempo de ejecución.** Solo módulos de Node, así que `npx` arranca en menos de un segundo y no hay nada más que auditar.

## Uso

```bash
npx preflightrig check            # carpeta actual
npx preflightrig check ../otro    # otra carpeta
npx preflightrig check --json     # resultado para máquinas
```

Necesita Node 22 o posterior. Solo usa color en una terminal, y nunca si está definida `NO_COLOR`.

### Códigos de salida e integración continua

| Código | Significado |
| --- | --- |
| `0` | Pasan las cuatro comprobaciones |
| `1` | Falta al menos una |
| `2` | Error de uso: comando u opción desconocidos, o la ruta no es una carpeta o no se puede leer |
| `3` | Error interno: ha fallado el propio preflightrig. Repórtalo, por favor |

Así que sirve tal cual como control en la integración continua:

```yaml
- run: npx preflightrig@0.1 check
```

Para informar sin romper la build: `npx preflightrig check || true`.

## Qué viene después

La v0.1 comprueba que las piezas existen, no lo buenas que son. Previsto, en el mismo paquete ([roadmap](https://github.com/preflightrig/cli/blob/main/ROADMAP.md)):

- `preflightrig lint-spec`: comprueba que una spec tiene criterios de éxito verificables, una sección de qué queda fuera y decisiones con responsable.
- Niveles de madurez en lugar de un recuento.
- Detección de tests más allá de JavaScript y TypeScript (`pytest`, `go test`, `cargo test`).
- `npm create preflightrig`: crea las piezas que faltan, con tu confirmación.
- `preflightrig risk`: un sí o un no a un cambio antes de integrarlo.

## Cómo está hecho este repositorio

Con el método que comprueba: [`AGENTS.md`](https://github.com/preflightrig/cli/blob/main/AGENTS.md), una spec por cambio en [`specs/`](https://github.com/preflightrig/cli/tree/main/specs), decisiones en [`decisions/`](https://github.com/preflightrig/cli/tree/main/decisions), tests escritos antes que el código, ESLint y una integración continua que ejecuta `preflightrig check` sobre este repositorio. Saca 4/4.

---

Hecho por [Gala Calero](https://galacalero.com) · [YouTube](https://www.youtube.com/@galacalero) · Licencia MIT
