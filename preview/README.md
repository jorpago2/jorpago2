# Firma

La maqueta se genera con `SITE_PREVIEW=true` en GitHub Pages. La portada en castellano está en [maqueta/firma/](https://jorpago2.github.io/jorpago2/maqueta/firma/). Las versiones en inglés y valenciano terminan en `en/` y `va/`.

Firma usa [Newsreader de Production Type](https://productiontype.com/font/newsreader) con los ejes de peso y tamaño óptico. El archivo local `newsreader-latin-standard-normal.woff2` procede de [Fontsource 6.0.3](https://www.npmjs.com/package/@fontsource-variable/newsreader/v/6.0.3) y conserva la [licencia OFL](maqueta/fonts/newsreader/LICENSE). Las propuestas anteriores usan la variante de solo peso.

La cabecera de la portada usa el [logotipo en una línea sin xano](https://www.uv.es/uwm/LogotipUV/logo_UV_1_linia.jpg) del [manual de identidad de la Universitat de València](https://www.uv.es/unidad-web-marketing/es/identidad-visual/elementos-identidad/logotipo.html). Se sirve una copia local del original para que la portada pueda cargar sin conectarse a la UV.

## Dónde se edita cada sección

- `investigar.json` contiene el ejemplo, las respuestas abreviadas sobre el doctorado y las cinco preguntas sobre la carrera investigadora. Los enunciados de las preguntas frecuentes y los enlaces proceden de las guías en `content/pages`.
- `libro.json` contiene la ficha del ensayo y la cita de su presentación pública en LinkedIn. El manual de circuitos continúa en `content/data/teaching.json`.
- `recursos.json` contiene los textos de la interfaz. Las aplicaciones y las referencias se leen de `content/data/resources.json`.
- La portada del blog, el archivo y las ediciones utilizan las mismas semanas y figuras que la web de la UV. Cada edición se escribe una sola vez por idioma en el flujo semanal habitual.
- [Pagefind](https://pagefind.app/docs/node-api/) genera el índice al compilar la maqueta. Cada resultado enlaza a una reseña de su idioma, incluida la última semana. El buscador descarga el índice al escribir y las consultas se resuelven en el navegador. El archivo por meses sigue disponible sin JavaScript.
- La maqueta reserva el espacio de las figuras con las dimensiones de la imagen que se muestra. `blog-figure-sizes.json` recoge las medidas que faltaban en el archivo histórico. Las nuevas figuras sin medidas se muestran completas en un espacio de proporción 4:3. La publicación semanal no requiere actualizar este archivo ni consultar las editoriales durante la compilación.

## Ensayo local de las direcciones de la UV

```sh
node scripts/build.mjs --firma-uv
node --test tests/firma-uv.test.mjs
```

El primer comando genera una copia en una carpeta temporal nueva e imprime su ruta. El segundo crea su propia copia de prueba y comprueba los enlaces internos, las traducciones, las redirecciones y las imágenes para redes sociales. Ambos dejan intactos `publish/`, el despliegue de GitHub Pages y el servidor de la UV.

La copia usa el inglés en la raíz y conserva los prefijos `es/` y `va/`. El CV y el ensayo cuelgan de la página de trayectoria. El directorio de software está en `software/` en los tres idiomas. Las antiguas páginas de doctorado y carrera conducen a sus apartados en la guía para estudiantes. El blog conserva las direcciones de las ediciones y sus alias por fecha.

Para verla en local, sirve la carpeta que contiene el directorio `jorpago2` generado y abre `/jorpago2/es/`. Esta copia incorpora las URL canónicas y los metadatos de la UV. La maqueta de GitHub sigue excluida de la indexación.
