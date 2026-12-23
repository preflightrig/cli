# preflightrig

**¿Es verdad lo que dice tu `AGENTS.md`? Compruébalo con un comando.**

[![npm](https://img.shields.io/npm/v/preflightrig?color=2563EB&label=npm)](https://www.npmjs.com/package/preflightrig)
[![CI](https://github.com/preflightrig/cli/actions/workflows/ci.yml/badge.svg)](https://github.com/preflightrig/cli/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/license-MIT-111317)](https://github.com/preflightrig/cli/blob/main/LICENSE)

> **Idioma:** [English](https://github.com/preflightrig/cli/blob/main/README.md) | Español

Claude Code, Cursor, Copilot y otros agentes de programación se guían por tu `AGENTS.md`, tu `CLAUDE.md` o tus archivos de reglas. Cuando ahí se nombra un archivo que se movió o un script de test que ya no existe, el agente trabaja con información falsa. En los `AGENTS.md` de 70 repositorios populares, 253 de las 926 rutas citadas (27 %) [no estaban en el repositorio](https://github.com/preflightrig/cli/blob/main/decisions/0002-declare-then-verify.md). Algunas son ejemplos o archivos generados; otras son errores que un agente seguirá.

`preflightrig check` lee esos archivos, contrasta con tu repositorio las rutas, las specs y los comandos de test y de lint que nombran, y enseña el archivo y la línea de lo que falla. Ejecútalo en la raíz de tu repositorio. No hay nada que configurar y no cambia nada:

```bash
npx preflightrig check
```

![Salida de preflightrig check: cada comprobación marcada como verified, detected o missing, con el archivo y la línea en que se basa](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-output.png)

La salida del comando está en inglés.

## El contrato

Los nombres de carpeta no son un estándar: según el equipo, las specs viven en `specs/`, `docs/rfcs/`, `decisions/` o `_docs/03-tickets/`. Así que preflightrig no adivina. **Tus instrucciones para agentes dicen dónde está cada cosa; preflightrig comprueba que es verdad.** Es lo mismo que necesita cualquier agente: si tu `AGENTS.md` no dice cómo se lanzan los tests, el agente tampoco lo sabe.

Un `AGENTS.md` mínimo que saca 5 verificadas:

```markdown
# AGENTS.md

## Specs
Write a spec in `specs/` before coding: success criteria and what is out of scope.

## Commands
- `npm test` — run the tests before every commit
- `npm run lint` — fix what it reports
```

Escribe las rutas y los comandos entre comillas invertidas. Sirve cualquier nombre de carpeta si la línea dice qué es, por ejemplo: Specs live in `_docs/03-tickets/`. También se lee un archivo Markdown al que apunte tu `AGENTS.md` (por ejemplo: Read `AI_PROTOCOL.md` first).

## Qué comprueba

Cada comprobación sale **✓ verified** (declarado y cierto), **~ detected** (encontrado por convención, pero nada se lo dice a un agente) o **✗ missing** (no existe, está vacío, o está declarado pero es falso).

| Comprobación | ✓ verified | ~ detected | ✗ missing |
| --- | --- | --- | --- |
| Instrucciones para agentes | `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules` o `.cursor/rules/` tienen contenido | — | no hay, o están vacías |
| Referencias | existen todas las rutas que citan las instrucciones | — | una ruta citada no existe (con archivo y línea) |
| Specs | una carpeta que nombran las instrucciones tiene specs en Markdown | `specs/`, `docs/adr/`, `rfcs/`, `decisions/`… tienen specs | nada, o una carpeta con solo un README |
| Tests | un comando de test declarado que existe, o `npm test`, `go test`, `cargo test`, `make test` | scripts `test:*`, o archivos de test sin comando | nada, un script declarado que no existe, o el de relleno de npm |
| Linter | un comando de lint declarado que existe, o un script `lint` | solo una configuración (ESLint, Biome, Oxlint, Ruff, golangci-lint, RuboCop…) | nada, o un script declarado que no existe |

Cada resultado lleva sus pruebas (`declared in AGENTS.md:12 · 14 Markdown files · runs in CI: .github/workflows/ci.yml:31`). preflightrig comprueba lo que está declarado y lo que existe; no puede saber si tu equipo lo sigue.

## Qué no hace

- **No escribe.** Solo lee archivos de la carpeta que le indicas, y nunca sigue un enlace simbólico que salga de ella. Un test comprueba que la carpeta queda idéntica, byte a byte, después de ejecutarlo.
- **No envía nada ni ejecuta nada.** Sin telemetría, sin llamadas de red, sin subprocesos (ni siquiera `git`). Un test lo garantiza.
- **No tiene dependencias en tiempo de ejecución.** Solo módulos de Node, así que `npx` arranca en mucho menos de un segundo y no hay nada más que auditar.

## Uso

```bash
npx preflightrig check            # carpeta actual
npx preflightrig check ../otro    # otra carpeta
npx preflightrig check --json     # resultado para máquinas, con estado y pruebas
npx preflightrig check --strict   # falla si alguna comprobación no está verificada
```

Necesita Node 20 o posterior. Solo usa color en una terminal, y nunca si está definida `NO_COLOR`.

### Códigos de salida e integración continua

| Código | Significado |
| --- | --- |
| `0` | No falta nada (con `--strict`: todo verificado) |
| `1` | Falta al menos una (con `--strict`: o solo está detectada) |
| `2` | Error de uso: comando u opción desconocidos, o la ruta no es una carpeta o no se puede leer |
| `3` | Error interno: ha fallado el propio preflightrig. Avísanos, por favor |

Así que sirve tal cual como control en la integración continua. Copia este archivo en `.github/workflows/preflightrig.yml`:

```yaml
name: preflightrig

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      # Fails the job if a check is missing. Add --strict to require every check verified.
      - run: npx --yes preflightrig@0.2 check
```

No necesita token ni secretos: preflightrig solo lee los archivos descargados. Para informar sin romper la build, termina la línea con `|| true`.

## En un entorno cerrado

Para bancos, aseguradoras y cualquier equipo con una política de cadena de suministro. [`SECURITY.md`](SECURITY.md) enumera lo que hace y lo que no hace la herramienta, cada promesa con el test que la garantiza, y cómo avisar de una vulnerabilidad.

**Desde la 0.2.1, cada versión lleva procedencia firmada.** Solo la publica [`release.yml`](.github/workflows/release.yml) en este repositorio, nunca un portátil, y npm registra qué commit y qué flujo la construyeron. Compruébalo después de instalar:

```bash
npm audit signatures
```

**`npx preflightrig` descarga del registro público en cada uso.** Donde eso esté bloqueado, replica el paquete en tu registro interno (Artifactory, Nexus, Verdaccio…) e instala una versión exacta como dependencia de desarrollo, para que tu lockfile fije su hash de integridad:

```bash
npm install --save-dev --save-exact --ignore-scripts preflightrig@0.2.2
npx --no-install preflightrig check   # nunca sale a la red
```

El paquete no tiene dependencias en tiempo de ejecución ni scripts de instalación, así que ese único tarball es todo lo que hay que revisar.

## Arréglalo con tu agente

preflightrig le dice a tu agente exactamente qué falta, con archivo y línea. Pega esto en Claude Code, Codex, Cursor o Copilot:

```text
Ejecuta `npx preflightrig check` y arregla lo que señale. Para cada comprobación que
no salga verificada, edita AGENTS.md (o créalo) para que nombre nuestra carpeta real
de specs, el comando de tests y el de lint, entre comillas invertidas. Corrige o quita
las rutas que dice que no existen. No inventes carpetas ni scripts: si falta algo,
dímelo en vez de crearlo. Vuelve a ejecutarlo hasta que no falte nada y enséñame el diff.
```

Las dos últimas reglas importan: el objetivo son instrucciones que digan la verdad, no un resultado en verde.

## Qué viene después

La v0.2 comprueba que las piezas existen y están declaradas, no lo buenas que son. Previsto, en el mismo paquete salvo que se indique ([roadmap](https://github.com/preflightrig/cli/blob/main/ROADMAP.md)):

- `preflightrig lint-spec`: comprueba que una spec tiene criterios de éxito verificables, una sección de qué queda fuera y decisiones con responsable.
- Niveles de madurez en lugar de un recuento.
- `preflightrig risk`: un sí o un no a un cambio antes de integrarlo.

¿Aún no tienes `AGENTS.md`? [`npm create preflightrig`](https://www.npmjs.com/package/create-preflightrig) te propone uno corto, con comandos que existen en tu repo, y pregunta antes de escribirlo.

## Cómo está hecho este repositorio

Con el método que comprueba: [`AGENTS.md`](https://github.com/preflightrig/cli/blob/main/AGENTS.md), una spec por cambio en [`specs/`](https://github.com/preflightrig/cli/tree/main/specs), decisiones en [`decisions/`](https://github.com/preflightrig/cli/tree/main/decisions), tests escritos antes que el código, ESLint y una integración continua que ejecuta `preflightrig check --strict` sobre este repositorio. Saca 5 verificadas.

---

Hecho por [Gala Calero](https://galacalero.com) · [YouTube](https://www.youtube.com/@galacalero) · Licencia MIT
