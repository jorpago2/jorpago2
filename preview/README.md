# Firma

La maqueta se genera con `SITE_PREVIEW=true` en GitHub Pages. La portada en castellano está en [maqueta/firma/](https://jorpago2.github.io/jorpago2/maqueta/firma/). Las versiones en inglés y valenciano terminan en `en/` y `va/`.

Firma usa [Newsreader de Production Type](https://productiontype.com/font/newsreader) con los ejes de peso y tamaño óptico. El archivo local `newsreader-latin-standard-normal.woff2` procede de [Fontsource 6.0.3](https://www.npmjs.com/package/@fontsource-variable/newsreader/v/6.0.3) y conserva la [licencia OFL](static/fonts/newsreader/LICENSE). Las propuestas anteriores usan la variante de solo peso.

La cabecera de la portada usa el [logotipo en una línea sin xano](https://www.uv.es/uwm/LogotipUV/logo_UV_1_linia.jpg) del [manual de identidad de la Universitat de València](https://www.uv.es/unidad-web-marketing/es/identidad-visual/elementos-identidad/logotipo.html). Se sirve una copia local del original para que la portada pueda cargar sin conectarse a la UV.

## Organización

El punto de entrada sigue siendo [scripts/build.mjs](../scripts/build.mjs). Carga [preview/build.mjs](build.mjs) para GitHub Pages, para el ensayo local y cuando la UV tenga seleccionado el diseño Firma. El generador escribe HTML estático para los tres idiomas.

| Para cambiar | Archivo o directorio |
|---|---|
| Una dirección o su variante de idioma | [routes.mjs](routes.mjs) |
| El contenido de una página | [data/](data/) y [pages/](pages/) |
| El HTML de una sección | [templates/pages/](templates/pages/) |
| La cabecera, los idiomas y los pies comunes | [templates/components/](templates/components/) |
| Las fuentes, el cristal o las transiciones | [styles/base/](styles/base/) |
| Los estilos de una página | [styles/](styles/) |
| El comportamiento en el navegador | [scripts/](scripts/) |
| Las fuentes y los logotipos | [static/](static/) |
| La ilustración de la ETSE y el acceso desde la parada À Punt | [artwork/](artwork/) |
| La presentación del blog y su buscador | [blog/](blog/) |
| Los títulos, los datos estructurados y los canales RSS | [seo/](seo/), [data/seo-titles.json](data/seo-titles.json) y [data/uv-descriptions.json](data/uv-descriptions.json) |
| Los metadatos y las imágenes para compartir | [metadata.mjs](metadata.mjs) y [share.mjs](share.mjs) |
| Las propuestas anteriores y el comparador | [legacy/](legacy/) |

[assets.mjs](assets.mjs) reúne los estilos de base, cristal y transiciones en `firma-base.css`. El navegador recibe las mismas rutas de CSS, JavaScript, fuentes e imágenes que antes. [templates.mjs](templates.mjs) selecciona los recursos necesarios para cada página. Las variables de las plantillas admiten fragmentos HTML, por lo que los textos y enlaces se escapan al preparar los datos.

## Contenidos compartidos

- En [teaching.json](../content/data/teaching.json), cada asignatura actual tiene un código UV (`code`), una titulación (`degree`) y dos campos traducidos (`title` y `activity`). El nombre de la titulación se edita una vez en `programmes`. El curso académico de los enlaces se actualiza en [data/teaching.json](data/teaching.json).
- Investigación y el CV leen las mismas [publicaciones](../content/data/publications.json). El título de cada cita se delimita con comillas, la revista con `em` y el DOI con el destino del enlace. Los artículos destacados se eligen por DOI.

- `data/investigar.json` contiene los textos de Formación investigadora en los tres idiomas. Conserva la ruta `investigar/` y las anclas de iniciación, doctorado y carrera. Los enlaces proceden de las guías en `content/pages`. La primera referencia de la guía de preguntas frecuentes corresponde a las salidas profesionales. Los demás apartados mantienen el orden de los temas del doctorado.
- `data/libro.json` contiene la ficha del ensayo y la cita de su presentación pública en LinkedIn. El manual de circuitos continúa en `content/data/teaching.json`.
- `data/recursos.json` contiene los textos de la interfaz y los rótulos propios de las aplicaciones. Las aplicaciones y las referencias se leen de `content/data/resources.json`. [resource-descriptions.json](data/resource-descriptions.json) recoge las descripciones revisadas para Firma por URL e idioma. Las demás conservan los textos y enlaces de la web de la UV.
- En el CV, las dos distinciones de la edición 2020 del COIT y la AEIT figuran en 2021, año del [fallo del jurado](https://www.coit.es/sites/default/files/acta-premios_coit-aeit-xli_convocatoria_edic_2020_.pdf#page=1).
- En Investigación y en el CV, [publication-records.json](data/publication-records.json) completa por DOI el volumen y el número de [Advanced Optical Materials](https://doi.org/10.1002/adom.71583) y la última página de [Optics Express](https://opg.optica.org/OE/issue.cfm?issue=16&volume=34). La comprobación de los ciclos de escritura y borrado corresponde a la [figura 2 y su discusión](https://www.nature.com/articles/s44310-024-00038-1#Fig2).

## Blog semanal

La portada del blog, el archivo y las ediciones utilizan las mismas semanas y figuras que la web de la UV. Cada edición se escribe una sola vez por idioma en el flujo semanal habitual. La maqueta lee el HTML ya publicado en `content/pages` con `parse5` y adapta en memoria los encabezados, las referencias y la navegación. No escribe en los archivos editoriales.

- [Pagefind](https://pagefind.app/docs/node-api/) genera el índice al compilar la maqueta. Cada resultado enlaza a una reseña de su idioma, incluida la última semana. El buscador descarga el índice al escribir y las consultas se resuelven en el navegador. El archivo por meses sigue disponible sin JavaScript.
- La maqueta reserva el espacio de las figuras con las dimensiones de la imagen que se muestra. `data/blog-figure-sizes.json` recoge las medidas que faltaban en el archivo histórico. Las nuevas figuras sin medidas se muestran completas en un espacio de proporción 4:3. La publicación semanal no requiere actualizar este archivo ni consultar las editoriales durante la compilación.

## Identidad, buscadores y RSS

Firma escribe JSON-LD en la cabecera de cada documento. Las tres traducciones comparten el identificador de Jorge Parra Gómez. Trayectoria contiene su perfil. Investigación y el CV conservan la autoría y el orden de firma de cada trabajo. El blog identifica al responsable de la web como editor, acredita al asistente de IA y enlaza cada reseña con los autores del artículo original.

Los registros de [publicaciones](data/publication-records.json) se contrastaron por DOI con [Crossref](https://www.crossref.org/documentation/retrieve-metadata/rest-api/) y [OpenAlex](https://openalex.org/). La fecha procede de `published-online` o, en su defecto, de `published`, con la precisión disponible. OpenAlex mezcla homónimos en la ficha de autor, por lo que se enlazan únicamente las obras verificadas. Una nueva publicación sin registro complementario conserva el año y el DOI de la bibliografía.

Cada edición usa el título editorial y una descripción de frases completas. El intervalo de la semana indica qué artículos cubre. Las [fechas históricas](data/blog-releases.json) proceden del primer despliegue público verificado de cada lote. El campo `run` identifica la ejecución de [GitHub Actions](https://github.com/jorpago2/jorpago2/actions). Las semanas nuevas pueden incluir `datePublished` o `published` si se conoce el dato. Sin fecha confirmada la entrada sigue apareciendo en el canal y el sitemap usa su fecha de modificación. La fecha del archivo se calcula a partir de sus ediciones. El generador semanal sigue funcionando sin pasos nuevos ni consultas de red.

| Idioma | RSS de la maqueta | Ruta en el ensayo de la UV |
|---|---|---|
| Castellano | [feed.xml](https://jorpago2.github.io/jorpago2/maqueta/firma/blog/feed.xml) | `/jorpago2/es/lecturas/feed.xml` |
| Valencià | [feed.xml](https://jorpago2.github.io/jorpago2/maqueta/firma/blog/va/feed.xml) | `/jorpago2/va/lectures/feed.xml` |
| English | [feed.xml](https://jorpago2.github.io/jorpago2/maqueta/firma/blog/en/feed.xml) | `/jorpago2/blog/feed.xml` |

Cada página anuncia el canal de su idioma en la cabecera. Los enlaces del canal apuntan a su propio entorno. El identificador de cada edición se conserva al pasar de GitHub a la UV.

## Contacto

La vista de la ETSE en Contacto se ha renderizado en Blender a partir de la ortofoto del PNOA, el [plano del nivel 1](https://www.uv.es/preven/Prevencio/Aforament/ETSEval.pdf#page=2) y las [fotografías de la entrada](https://www.uv.es/patrimonio/Etse/Burjassot-Etse-046.jpg). Las cuatro vistas en `artwork/` comparten la cámara y los rótulos de `etse.svg`. La página y el cristal de fondo usan la misma imagen, elegida según la hora de Valencia (`Europe/Madrid`). A las 07:00 empieza la mañana (`etse-morning.webp`), a las 12:00 el mediodía (`etse.webp`), a las 18:00 el atardecer (`etse-evening.webp`) y a las 21:00 la noche (`etse-night.webp`). Para ver la iluminación nocturna a cualquier hora, añade `?luz=noche` a la URL de Contacto. La vista de mediodía también se usa sin JavaScript y al compartir el enlace.

El tranvía de la L4 se ha modelado en Blender con una [fotografía de referencia de la UV](https://www.uv.es/diofeya/cedya2026/tranvia.jpg). El mapa (`#interactive`) y el tranvía (`#tram-only`) se muestran por separado a partir de un mismo archivo SVG. Sin fragmento, la ilustración muestra el conjunto con el tranvía detenido.

Cuando la ilustración está visible, el tranvía llega a À Punt una sola vez. Al detenerse comienza el recorrido a pie. Al final se apaga el trazado. Quedan iluminadas las ventanas de la segunda planta del edificio 2, aproximadamente a tres cuartos de la fachada desde la pasarela. El título del despacho permite repetir el recorrido a pie. Con movimiento reducido aparece directamente el trazado completo. El trazado de [campus-route.html](templates/components/campus-route.html) comparte las coordenadas de [etse.svg](artwork/etse.svg). Si cambia la cámara, hay que alinear ambos dibujos y la máscara del perímetro. La ilustración sigue enlazando a Google Maps.

## Iconos e imágenes al compartir

Cada página de Firma incluye la dirección pública de su propia imagen `social.jpg` de 1200 × 630 píxeles. GitHub Pages y el ensayo de la UV usan las mismas imágenes, con direcciones de cada servidor. [share.mjs](share.mjs) usa Playwright y [templates/share.html](templates/share.html) para generarlas con las fuentes y los recursos locales. El icono vectorial `static/firma.svg` también se exporta en PNG a 32 y 180 píxeles.

Las imágenes de las ediciones del blog toman el título y la fecha de cada traducción. No hay que preparar archivos adicionales al publicar una semana. Las imágenes se generan en `publish/` y no se guardan en Git.

Firma usa un navegador para generar las imágenes. Si el equipo carece de uno compatible, se puede instalar Chromium con `pnpm exec playwright install chromium`. La compilación clásica de la UV sigue funcionando sin navegador.

## Accesibilidad y carga

La primera pulsación de Tab muestra el acceso directo al contenido en el idioma de la página. Intro lleva el foco a `main`. El documento de error usa rutas absolutas desde la raíz para funcionar también en direcciones anidadas. Las tres versiones se pueden revisar en `maqueta/firma/404.html`, `maqueta/firma/va/404.html` y `maqueta/firma/en/404.html`. La página de error queda fuera del sitemap.

[photos.mjs](photos.mjs) genera copias WebP de 384 y 768 píxeles de ancho para las fotografías y cubiertas secundarias con `sizes` de Trayectoria y Docencia. Las traducciones comparten los archivos. El navegador elige el tamaño según el espacio de la imagen y la densidad de pantalla. Se conserva el original en `src` y como opción de mayor resolución en `srcset`.

## Comprobaciones locales

Desde la raíz del proyecto, en PowerShell, con Node.js 24 y las dependencias instaladas mediante `pnpm install --frozen-lockfile`.

```powershell
$env:SITE_PREVIEW = "true"
pnpm test
node --test tests/preview/browser.mjs
Remove-Item Env:SITE_PREVIEW
pnpm test
```

La primera compilación prueba las páginas, los datos de entrada y las ediciones del blog. La prueba opcional con Playwright revisa el diseño a distintos anchos, la navegación con teclado y la estabilidad del texto cuando las figuras tardan en llegar. Utiliza archivos locales y simula la respuesta de las editoriales. La última compilación vuelve a dejar en `publish/jorpago2/` la versión habitual de la UV. Estos comandos no suben archivos a ningún servidor.

## Integración con la publicación semanal

[uv-layout.json](../scripts/site/uv-layout.json) contiene la única opción que determina el diseño de la UV. El generador y las pruebas de publicación consultan [target.mjs](../scripts/site/target.mjs). Se mantiene seleccionado `classic`.

| Contexto | Salida local |
|---|---|
| Compilación normal con `classic` | Web actual en `publish/jorpago2/` |
| Compilación normal con `firma` | Firma con las direcciones de la UV en `publish/jorpago2/` |
| GitHub Pages con `SITE_PREVIEW=true` | Espejo y maqueta excluidos de la indexación en `publish/jorpago2/` |
| Ensayo explícito con `--firma-uv` | Firma en una carpeta temporal nueva, incluso si está activa la variable de GitHub |

Para comprobar la integración se ejecuta `pnpm test:uv`. En una copia temporal se simula la llegada de una semana en los tres idiomas, se construye Firma, se comprueba que la validación detecta una reseña dañada y una traducción ausente, y se reconstruye el diseño clásico con esa misma semana. La prueba utiliza las dos órdenes locales del publicador y prescinde de credenciales, SFTP y borradores privados.

El importador sigue produciendo los fragmentos y el índice de cada idioma. [site.test.mjs](../tests/site.test.mjs) comprueba los archivos que se van a publicar. Ambos diseños conservan las [comprobaciones editoriales](../tests/weekly.mjs). Para Firma se validan también las fechas de los tres idiomas, las referencias, las figuras, la última edición, el archivo, las ediciones contiguas, los alias, los canales RSS, el buscador y el sitemap.

El futuro cambio de diseño se hace en el campo `layout` del fichero de configuración. Fuera de GitHub Pages, con `SITE_PREVIEW` desactivada, `pnpm test` permite revisar el resultado local antes de publicar. Una vez seleccionado `firma`, el siguiente despliegue habitual de la UV lo usará en todas las páginas. Volver a `classic` cambia la siguiente compilación. La restauración del servidor a partir de una copia de seguridad es una operación aparte.

## Ensayo local de las direcciones de la UV

```sh
node scripts/build.mjs --firma-uv
node --test tests/firma-uv.test.mjs
```

El primer comando genera una copia en una carpeta temporal nueva e imprime su ruta. El segundo crea su propia copia de prueba y comprueba los enlaces internos, las traducciones, las redirecciones y las imágenes para redes sociales. Ambos dejan intactos `publish/`, el despliegue de GitHub Pages y el servidor de la UV.

La copia usa el inglés en la raíz y conserva los prefijos `es/` y `va/`. El CV y el ensayo cuelgan de la página de trayectoria. El directorio de software está en `software/` en los tres idiomas. Las antiguas páginas de doctorado y carrera conducen a sus apartados en la guía para estudiantes. El blog conserva las direcciones de las ediciones y sus alias por fecha.

Para verla en local, sirve la carpeta que contiene el directorio `jorpago2` generado y abre `/jorpago2/es/`. Esta copia incorpora las URL canónicas y los metadatos de la UV. La maqueta de GitHub sigue excluida de la indexación.

Para comprobar los permisos de rastreo antes de un traslado, pasa al siguiente comando la ruta `jorpago2` que imprime el ensayo.

```sh
python tests/firma-crawlers.py "<ruta del ensayo>/jorpago2"
```

Es una comprobación opcional. Descarga una vez el [robots.txt de la UV](https://www.uv.es/robots.txt) y contrasta sus reglas con las direcciones locales del sitemap y los canales para Googlebot, Bingbot, OAI-SearchBot y PerplexityBot. Las reglas de rastreo se administran en la raíz del dominio. La prueba no verifica la indexación efectiva ni modifica la configuración de los rastreadores de entrenamiento.
