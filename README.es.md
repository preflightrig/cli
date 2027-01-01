<img src="https://raw.githubusercontent.com/preflightrig/cli/main/docs/brand/logo.png" width="96" height="96" alt="Logo de preflightrig: una probeta entre corchetes de código">

# preflightrig

**¿Es verdad lo que dice tu `AGENTS.md`? Compruébalo con un comando.**

[![npm](https://img.shields.io/npm/v/preflightrig?color=2563EB&label=npm)](https://www.npmjs.com/package/preflightrig)
[![CI](https://github.com/preflightrig/cli/actions/workflows/ci.yml/badge.svg)](https://github.com/preflightrig/cli/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/license-MIT-111317)](https://github.com/preflightrig/cli/blob/main/LICENSE)

> **Idioma:** [English](https://github.com/preflightrig/cli/blob/main/README.md) | Español

Claude Code, Cursor, Copilot y otros agentes de programación se guían por tu `AGENTS.md`, tu `CLAUDE.md` o tus archivos de reglas. Cuando ahí se nombra un archivo que se movió o un script de test que ya no existe, el agente trabaja con información falsa.

`preflightrig check` contrasta lo que dicen esos archivos con tu repositorio y enseña el archivo y la línea de lo que falla. Ejecútalo en la raíz de tu repositorio. No hay nada que configurar y no cambia nada:

```bash
npx preflightrig check
```

![Salida de preflightrig check: un problema, un enlace de AGENTS.md a un archivo que no está; y una pregunta, una ruta que no está, con el lugar donde hay ahora un archivo con ese nombre](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-output.png)

Cuando todo va bien, escribe una sola línea. La salida del comando está en inglés.

## Hecho para agentes de programación

Un agente que mueve o borra un archivo no suele darse cuenta de que `AGENTS.md` lo sigue nombrando. `--changed` se lo dice antes de que termine:

```bash
{ git ls-files -ot --exclude-standard; git diff --no-ext-diff --no-renames --relative HEAD; } |
  npx preflightrig check --changed -
```

![Un agente de IA mueve un archivo. Antes de terminar ejecuta preflightrig check --changed, que marca la línea 4 de AGENTS.md con una cruz roja, y el agente corrige esa línea](https://raw.githubusercontent.com/preflightrig/cli/main/docs/check-changed.gif)

La primera línea le da el cambio entero, con los archivos nuevos. Responde con lo que el cambio ha dejado falso, que hace fallar el comando, y con las líneas que hablan de los archivos cambiados, para releerlas. Lo que ya estaba mal no hace fallar. En 280 commits reales, 3 de cada 10 tenían algo que releer: tres líneas de mediana.

Para que tu agente lo ejecute, añade esto a tu `AGENTS.md`:

```markdown
- After moving, renaming, deleting or changing files, run this, and correct the
  instructions that your change made false:
  `{ git ls-files -ot --exclude-standard; git diff --no-ext-diff --no-renames --relative HEAD; } | npx preflightrig check --changed -`
```

[`docs/agents.md`](https://github.com/preflightrig/cli/blob/main/docs/agents.md) explica el formato JSON, todos los códigos y un hook para Claude Code. Está escrito para agentes, en inglés, y va dentro del paquete.

## Qué responde

| | Cuándo | Ejemplo |
| --- | --- | --- |
| **✗ Problema** | Los archivos contradicen las instrucciones | Un enlace a un archivo que no está; `npm run lint` sin ese script; un archivo que este cambio ha borrado |
| **? Pregunta** | Algo no está donde se nombra, y los archivos no dicen por qué | Una ruta que no está: puede haberse movido, o ser un ejemplo |
| **Releer** (`Read again`) | Solo con `--changed`: una línea habla de un archivo que ha cambiado | Solo quien la lea sabe si sigue siendo verdad |
| **Ya estaba** (`Already there`) | Solo con un diff entero: ya estaba mal antes de este cambio | No hace fallar el comando |
| **Está en otra carpeta** (`Found in another folder`) | No está donde dice la línea, y solo hay un sitio que acabe igual | `--json` dice dónde |
| **No comprobado** (`Not checked`) | Ha visto algo y no lo ha comprobado | Contado por motivo en `--json` |

Solo los problemas hacen fallar el comando. No hay nota: un repositorio sin specs o sin linter no está mal, así que solo sale una línea diciendo que no se declara ninguno.

Lee `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursorrules`, `.windsurfrules`, `.clinerules` y `.cursor/rules/`, y los archivos que importan con `@`. En cualquier carpeta lee también `AGENTS.md`, `CLAUDE.md` y `.claude/rules/`. De las skills de `.claude/skills/` lee las que escribió el proyecto, no las que trajo un instalador. Si encuentra instrucciones que no lee, dice cuántas. Mira los enlaces, y las rutas y los comandos escritos entre comillas invertidas, también con espacios o abreviados con `…`.

También sirve en una carpeta que no es un proyecto de código: con un repositorio de git dentro de otro, o con un `.gitignore` que lo ignora todo menos unos pocos archivos. Si deja fuera más rutas de las que comprueba, es lo primero que dice.

Además cuenta las palabras que Claude Code carga al empezar cada sesión. Da el número, sin opinar.

## Hasta dónde fiarse

**Comprueba lo que tus archivos pueden demostrar:** enlaces, rutas, scripts de `package.json` y objetivos de `make`, también después de un `cd`. Nunca los ejecuta. Los mismos archivos dan siempre la misma respuesta, con el archivo y la línea, así que puedes ver por ti si tiene razón.

**No juzga lo que significa una frase.** «La lógica de negocio vive en el núcleo» necesita a alguien que la lea. Por eso, un resultado limpio significa que no ha encontrado nada mal en lo que puede comprobar, no que todas las líneas estén bien.

Lo probamos con 40 repositorios públicos que no había visto nunca, con dos modelos de IA de empresas distintas como jueces. De sus 33 preguntas, un juez vio 13 que señalaban un error real y el otro 16. Se le escapó la mayoría de las líneas falsas, porque casi todas hablan de cómo funciona el proyecto y no de una ruta o un comando. Las cifras, un primer examen que suspendió y otras dos herramientas parecidas con los mismos repositorios están en [`docs/exam.md`](https://github.com/preflightrig/cli/blob/main/docs/exam.md), en inglés.

## Qué no hace

- **No escribe.** Solo lee archivos de la carpeta que le indicas, y nunca sigue un enlace simbólico que salga de ella. Un test comprueba que la carpeta queda idéntica, byte a byte, después de ejecutarlo.
- **No envía nada ni ejecuta nada.** Sin telemetría, sin llamadas de red, sin subprocesos (ni siquiera `git`). Un test lo garantiza.
- **No tiene dependencias en tiempo de ejecución.** Solo módulos de Node, así que `npx` arranca en mucho menos de un segundo y no hay nada más que auditar.

## Uso

```bash
npx preflightrig check              # carpeta actual
npx preflightrig check ../otro      # otra carpeta
npx preflightrig check --changed -  # solo lo que afecta a un cambio
npx preflightrig check --json       # para programas y agentes
npx preflightrig check --strict     # falla también si hay preguntas
npx preflightrig check --json --all   # todas las rutas encontradas y las no comprobadas
npx preflightrig check --max-words 2000  # falla si se cargan siempre más palabras
npx preflightrig check --no-animation
```

Necesita Node 20 o posterior. Solo usa color en una terminal, y nunca si está definida `NO_COLOR`.

Una persona ante una terminal ve una probeta que cuenta el resultado, en 1,6 segundos como máximo: se vuelve verde, ámbar si hay alguna pregunta, o roja y se rompe si hay un problema. Los agentes, los scripts y la integración continua reciben solo el texto, al momento. `--no-animation` la quita.

### Códigos de salida e integración continua

| Código | Significado |
| --- | --- |
| `0` | Ningún problema (con `--strict`: tampoco preguntas) |
| `1` | Al menos un problema (con `--strict`: o una pregunta; con `--max-words`: o más palabras) |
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
      # Fails the job if there is a problem. Add --strict to fail on questions too.
      - run: npx --yes preflightrig@0.4 check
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
npm install --save-dev --save-exact --ignore-scripts preflightrig@0.5.1
npx --no-install preflightrig check   # nunca sale a la red
```

El paquete no tiene dependencias en tiempo de ejecución ni scripts de instalación, así que ese único tarball es todo lo que hay que revisar.

## Arréglalo con tu agente

Pega esto en Claude Code, Codex, Cursor o Copilot:

```text
Ejecuta `npx preflightrig check`. Arregla los problemas de nuestras instrucciones para
agentes. Con cada pregunta, mira el repositorio y decide: corrige la línea si está mal,
y déjala si es un ejemplo o un archivo que se crea después. No crees archivos ni scripts
para que salga limpio: si falta algo y no sabes qué debería ser, pregúntame. Después
enséñame el diff.
```

El objetivo son instrucciones que digan la verdad, no un resultado limpio.

## Si vienes de la 0.4

- Puede preguntar donde la 0.4 callaba: una ruta con espacios que ya no está, una que tapaba un `.gitignore` que lo ignora todo, un archivo que ejecuta el Python de un entorno virtual y lo que nombran tus propias skills. Así que `--strict` puede fallar donde antes pasaba, y un enlace roto en una skill es un problema.
- `--json` trae `foundElsewhere`, `paths` y `loaded`. Una ruta citada en parte que está en un solo sitio sale ahora ahí, y no en `notChecked`. No se ha quitado nada más.

## Si vienes de la 0.3

- Lee más: `AGENTS.md`, `CLAUDE.md` y `.claude/rules/` en todas las carpetas. Comprueba scripts con cualquier nombre, objetivos de `make` y comandos después de un `cd`. Así que puede encontrar un problema donde la 0.3 no veía ninguno, y hacer fallar una integración continua que pasaba.
- `--changed -` acepta también un diff entero, y entonces no falla por lo que ya estaba mal. Una lista de nombres funciona como antes.
- `--json` tiene códigos nuevos y `alreadyThere`. No se ha quitado nada.

## Si vienes de la 0.2

- Las cinco comprobaciones y sus estados (verified, detected, missing) desaparecen. Ahora hay problemas y preguntas.
- Que falte un linter, una carpeta de specs o un comando de tests ya no hace fallar el comando. Si tu integración continua contaba con eso, necesita su propia comprobación.
- `--strict` falla ahora si hay preguntas.
- `--json` tiene un formato nuevo, con `schemaVersion`.

## Qué viene después

Un instalador cuyas instrucciones se puedan comprobar todas desde el primer día. Después, comparar agentes que trabajan con la herramienta y sin ella: todavía no hemos medido si les ayuda. El plan está en el [roadmap](https://github.com/preflightrig/cli/blob/main/ROADMAP.md).

¿Aún no tienes `AGENTS.md`? [`npm create preflightrig`](https://www.npmjs.com/package/create-preflightrig) te propone uno corto, con comandos que existen en tu repo, y pregunta antes de escribirlo.

## Cómo está hecho este repositorio

Con el método que comprueba: [`AGENTS.md`](https://github.com/preflightrig/cli/blob/main/AGENTS.md), una spec por cambio en [`specs/`](https://github.com/preflightrig/cli/tree/main/specs), decisiones en [`decisions/`](https://github.com/preflightrig/cli/tree/main/decisions), tests escritos antes que el código, ESLint y una integración continua que ejecuta `preflightrig check --strict` sobre este repositorio.

---

Hecho por [Gala Calero](https://galacalero.com) · [YouTube](https://www.youtube.com/@galacalero) · Licencia MIT
