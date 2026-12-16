import { cropEditor } from "./crop.js";

const params = new URLSearchParams(location.search);
const en = params.get("lang") === "en";
document.documentElement.lang = en ? "en" : "pt-BR";
const { width, height, rect } = JSON.parse(params.get("selection"));
const surface = document.getElementById("surface");
const box = document.getElementById("box");
const footer = document.querySelector("footer");
const label = document.querySelector("output");
const help = document.querySelector("small");
const confirm = document.getElementById("confirm");
confirm.textContent = en ? "Use area (Enter)" : "Usar área (Enter)";

const editor = cropEditor(surface, box, width, height, (area, dragging) => {
  label.value = area
    ? area.w + " × " + area.h + " px"
    : en
      ? "Drag to select an area"
      : "Arraste para selecionar uma área";
  help.textContent = area
    ? en
      ? "Drag to move or resize · Esc to cancel"
      : "Arraste para mover ou redimensionar · Esc para cancelar"
    : en
      ? "Esc to go back"
      : "Esc para voltar";
  help.hidden = dragging;
  confirm.hidden = !area || dragging;
  footer.style.top = area && area.y < height / 2 ? "auto" : "20px";
  footer.style.bottom = area && area.y < height / 2 ? "20px" : "auto";
});
editor.set(rect.w === width && rect.h === height ? null : rect);
confirm.onclick = () => window.confirmArea(editor.current());
document.onkeyup = (event) => {
  if (event.key === "Escape") window.confirmArea(null);
  if (event.key === "Enter" && !confirm.hidden) confirm.click();
};
