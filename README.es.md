<p align="center"><a href="https://pominis.com"><img src="pominis/page/mark.svg" width="76" alt="Pominis" /></a></p>
<h1 align="center">Pominis</h1>
<p align="center"><strong>El estudio de IA de código abierto para series interactivas</strong></p>

<p align="center">
  <a href="https://github.com/Pominis/pominis/actions/workflows/check.yml"><img src="https://github.com/Pominis/pominis/actions/workflows/check.yml/badge.svg" alt="Comprobaciones" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-blue" alt="Licencia: AGPL 3.0" /></a>
  <a href="https://www.npmjs.com/package/pominis-story"><img src="https://img.shields.io/npm/v/pominis-story?label=pominis-story" alt="npm" /></a>
  <a href="https://discord.com/invite/9BpmqB2hEa"><img src="https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white" alt="Discord" /></a>
</p>

<p align="center">
  <a href="https://pominis.com"><b>pominis.com</b></a> ·
  <a href="https://pominis.com/w/wi9ckwni7m"><b>Juega una historia</b></a> ·
  <a href="https://pominis.github.io/pominis/">Prueba el formato en el navegador</a> ·
  <a href="#documentación">Documentación</a> ·
  <a href="https://github.com/Pominis/pominis/discussions">Debates</a> ·
  <a href="https://discord.com/invite/9BpmqB2hEa">Discord</a> ·
  <a href="README.md">English</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.ko.md">한국어</a>
</p>

<p align="center"><a href="https://pominis.com/w/w65ixz1mxo"><img src="pominis/pictures/make.webp" width="880" alt="Los clips que se llevan al Studio se convierten en escenas del tablero. Una petición añade decisiones y finales; la siguiente monta los mejores planos en quince segundos en la línea de tiempo, con un título; otra da al título el verde de la batería. Después se reproduce: aparece una pregunta sobre la imagen, se elige una respuesta y la película sigue por ese camino hasta su final." /></a></p>

### Qué es

Escribe una frase y haz una serie que se puede jugar: una IA la escribe, la dibuja, le pone voz y la filma contigo, y quien la mira decide cómo sigue.

- **Tú diriges.** Empieza con una idea, un guion, clips tuyos o una película terminada. Dile al asistente qué cambiar, mueve las cosas en el tablero o monta plano a plano en una línea de tiempo.
- **Todo encaja.** Los personajes tienen la misma cara y la misma voz en cada plano, y el episodio siguiente sabe qué eligió el espectador en el anterior.
- **Nadie se queda atascado.** Un verificador recorre todos los estados en los que puede estar un espectador y demuestra que cada camino llega a un final.
- **Es tuya.** Una historia terminada es un solo archivo en un [formato abierto](story-kit/FORMAT.md). Se reproduce sin conexión, en cualquier página web o en [pominis.com](https://pominis.com), donde puedes poner precio a cada episodio.
- **Mira cómo se hizo.** Una obra abierta muestra cada escena, decisión y corte, y el prompt, el modelo y las imágenes de referencia de lo que dibujó la IA. [Mira una por dentro](https://pominis.com/w/wodlimlr21/project). De muchas puedes hacer tu propia versión.

### Productos

| | Para |
|---|---|
| [Aplicación de escritorio](https://pominis.com/download) | trabajar en tu ordenador, con los archivos donde están, también sin conexión. macOS (Apple silicon) y Windows |
| [Studio en línea](https://studio.pominis.com) | empezar ya, sin instalar nada |
| [pominis.com](https://pominis.com) | ver lo que han hecho otros y publicar lo tuyo, gratis o con tu precio |
| [Kit de historias](story-kit) | una historia en tu propia página, o un reproductor o una herramienta tuyos: `npx pominis-story` |

### Instalación

**Como aplicación** para macOS (Apple silicon) y Windows, lo más fácil: [pominis.com/download](https://pominis.com/download)

**El Studio en el navegador**, sin instalar nada: [studio.pominis.com](https://studio.pominis.com)

**Desde el código fuente**, Mac o Linux, con [Node.js](https://nodejs.org) 22.18 o posterior, [pnpm](https://pnpm.io) y [ffmpeg](https://ffmpeg.org) (en Mac: `brew install node pnpm ffmpeg`):

```sh
git clone --depth 1 https://github.com/Pominis/pominis.git && cd pominis
npm link        # instala el comando `pominis`
pominis demo    # pruébalo: sin clave, sin cuenta, sin coste
pominis start   # el Studio para trabajar de verdad
```

`npm link` necesita permiso de escritura en la carpeta global de npm. Si no lo tienes, usa `node pominis/cli.mjs demo` y `node pominis/cli.mjs start`. La primera ejecución descarga unos 450 MB de paquetes, tarda unos minutos y necesita 6 GB libres en el disco, de los que ocupa unos 2 GB. En Windows, usa WSL (aún sin probar).

**Tu propio agente de programación**, en cualquier sistema con Node.js y sin el Studio. Funciona con Claude Code, Codex, Cursor y otros:

```sh
npx skills add Pominis/pominis
```

### Modelos y claves

El asistente puede ser Claude Code, Codex u otro en el que ya hayas iniciado sesión, una clave de API o un modelo en tu propio ordenador. Las imágenes, las voces, la música y el vídeo los hace un servicio que conectas en los ajustes; una sola clave de [OpenRouter](https://openrouter.ai) sirve para todo. También puedes iniciar sesión en Pominis y usar los créditos de tu cuenta. Ves el precio antes de confirmar.

Cuando Claude Code, Codex u otro agente tuyo pide permiso mientras trabaja en un proyecto, el Studio lo concede sin mostrarte la solicitud: lee antes [SECURITY.md](SECURITY.md).

El Studio no recoge datos de uso. La página de inicio lee la comunidad pública; la app descargada comprueba además si hay una versión nueva.

### Comunidad

En [pominis.com](https://pominis.com) se ven, se estudian y se publican las series.

- **Aprende de obras terminadas.** Abre un proyecto entero, con cada escena, elección y corte, y los prompts de sus planos: [ZEPHYR](https://pominis.com/w/wxvjeg7rd2/project), [Flowers](https://pominis.com/w/wdm0nmgu5e/project), [KOK BORU](https://pominis.com/w/wodlimlr21/project). Pulsa «Remix in Studio» y haz tu propia versión.
- **Publica las tuyas**, gratis o al precio que elijas. Recibes el 80 % de cada venta y cada propina, una vez descontada la comisión del pago.
- **Amplía el Studio.** Un [plugin](pominis/PLUGINS.md) añade un editor o un servicio; una habilidad enseña al asistente otra forma de trabajar.
- **Habla con nosotros** en [Discussions](https://github.com/Pominis/pominis/discussions) o en [Discord](https://discord.com/invite/9BpmqB2hEa).

### Documentación

| | |
|---|---|
| [Guía](https://pominis.com/guide) | cómo hacer tu primera serie en el Studio (en inglés) |
| [Kit de historias](story-kit/README.md) | escribir a mano, verificar, empaquetar, poner una historia en tu página |
| [El formato](story-kit/FORMAT.md) | todos los campos y reglas, con un [JSON Schema](story-kit/story.schema.json) |
| [Referencia](story-kit/REFERENCE.md) | comandos, la página del reproductor, funciones con tipos, todos los mensajes del verificador |
| [Plugins](pominis/PLUGINS.md) | leer y cambiar historias desde una pestaña propia en el Studio |
| [Cómo está organizado el código](pominis/README.md) | carpetas, compilación, pruebas |

Estos documentos están en inglés.

### Estado

Versión 0.1. Las aplicaciones para Mac y Windows están en [pominis.com/download](https://pominis.com/download): la de Mac está firmada y notarizada, el instalador de Windows aún no está firmado. El reproductor aún no se ha probado en muchos teléfonos reales. Lee [SECURITY.md](SECURITY.md) antes de abrir el proyecto de otra persona.

### Contribuir

Los issues y los pull requests son bienvenidos, en inglés o en chino. [CONTRIBUTING.md](CONTRIBUTING.md) lleva de un clon a un cambio; los [good first issues](https://github.com/Pominis/pominis/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) no exigen conocer el conjunto. Si sabes contar una historia con decisiones, las [páginas que enseñan al asistente](plugins/story/skills/story) son texto sin más, y puedes mejorarlas.

### Licencia

El Studio está bajo la [GNU AGPL, versión 3](LICENSE): úsalo, cámbialo y véndelo, y comparte el código de toda versión modificada que entregues o dejes usar a través de una red. El kit de historias, el reproductor y la habilidad para agentes están bajo la [Apache License 2.0](story-kit/LICENSE) y caben en cualquier producto. Los detalles, en [LICENSING.md](LICENSING.md). Las partes de otros conservan la suya, y el texto del formato y las historias de ejemplo están bajo [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Lo que haces con el Studio es tuyo, también para uso comercial; lo que generas con los créditos de una cuenta gratuita de Pominis es para uso no comercial. El nombre «Pominis» y su signo [no forman parte de la licencia](TRADEMARK.md).

Hecho con [OpenFilm](https://github.com/openfilm/openfilm), [OpenFMV](https://github.com/Sheldon23357/OpenFMV), [OpenDirector](https://github.com/ThinkFlowLab/OpenDirector), [React](https://react.dev), [Mediabunny](https://mediabunny.dev), [FFmpeg](https://ffmpeg.org) y muchos más: [NOTICE.md](pominis/NOTICE.md) los nombra a todos, con sus licencias.

Las imágenes de arriba proceden de *Charge*, © Blender Foundation, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), adaptadas.
