// Only this selection page reads the comparison settings. The URL keeps the
// choices available on reload and allows a selection to be shared from mobile.
const media = "../../assets/media/2025/08/";
const thesis = media + "PhD-Defense.jpg";
const bench = media + "IMG20250730124304-scaled.jpg";
const sections = [
  ["trayectoria", "Trayectoria", [
    ["Actual", media + "1750954398339.jpg", "Patio de la ETSE", .38, 52],
    ["OPTOEL", "optoel.jpg", "Jorge Parra junto a su póster en OPTOEL 2025", .45, 17],
  ]],
  ["investigacion", "Investigación", [
    ["Actual", bench, "Montaje del banco óptico", .56, 30],
    ["Detalle", bench, "Lente y objetivo del banco óptico", .47, 13, 1.6],
    ["Primer plano", bench, "Primer plano del objetivo", .48, 12, 2],
  ]],
  ["docencia", "Docencia", [
    ["Actual", thesis, "Jorge Parra en el atril durante su defensa de tesis", 1, 44, 1.62, .35],
    ["Clase", "clase.png", "Jorge Parra explica el uso de una placa de prototipado junto a una diapositiva", .89, 0, 1, .36],
    ["Diapositiva", "clase.png", "Jorge Parra presenta los objetivos de una práctica de montaje de circuitos", .5, 0, 1, .045],
    ["Laboratorio", "laboratorio.jpg", "Mesa de prácticas con instrumentos de medida", .85, 58, 1.25],
    ["Circuito", "circuito.jpg", "Circuito en una placa de pruebas", .1, 79, 1.7],
  ]],
  ["formacion", "Formación investigadora", [
    ["Actual", media + "1750954398478.jpg", "Parc Científic de la Universitat de València", .45, 48],
    ["Defensa", thesis, "Jorge Parra durante la defensa de su tesis en 2022", 1, 47, 1.24, .22],
  ]],
];

const url = new URL(location.href);
for (const [key, title, photos] of sections) {
  const section = document.querySelector("template").content.firstElementChild.cloneNode(true);
  const group = section.querySelector(".photos");
  const heading = section.querySelector("h2");
  const glass = section.querySelector(".glass");
  const figure = section.querySelector("figure");
  const image = section.querySelector("img");
  section.id = key;
  heading.id = key + "-titulo";
  heading.textContent = title;
  group.setAttribute("aria-labelledby", heading.id);
  glass.style.setProperty("--count", 20);
  for (let i = 0; i < 20; i++) {
    const pane = document.createElement("i");
    pane.style.setProperty("--i", i);
    glass.append(pane);
  }

  function show([, src, alt, x, y, crop = 1, edge]) {
    image.alt = alt;
    image.onload = () => {
      const style = figure.style;
      style.setProperty("--photo", 'url("' + image.src + '")');
      style.setProperty("--photo-ratio", image.naturalWidth / image.naturalHeight);
      style.setProperty("--anchor", x);
      style.setProperty("--top", y + "%");
      style.setProperty("--crop", crop);
      style.setProperty("--edge-light", edge ?? "");
    };
    image.src = src;
  }
  const selected = photos.find((photo) => photo[0] === url.searchParams.get(key)) ?? photos[1];
  for (const photo of photos) {
    const label = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = key;
    radio.value = photo[0];
    radio.checked = photo === selected;
    radio.addEventListener("change", () => {
      show(photo);
      url.searchParams.set(key, radio.value);
      history.replaceState(null, "", url);
    });
    label.append(radio, radio.value);
    group.append(label);
  }
  document.querySelector("main").append(section);
  show(selected);
}
