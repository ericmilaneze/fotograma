import english from "./en.json";

const picker = document.getElementById("language");
let language = navigator.language.startsWith("pt") ? "pt-BR" : "en";
try {
  language = localStorage.getItem("language") || language;
} catch {}
export function t(text) {
  return language === "en" ? (english[text] ?? text) : text;
}
export function locale() {
  return language;
}

// Capture only the template, before any user-provided filenames are displayed.
const labels = [];
const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
while (nodes.nextNode()) {
  const node = nodes.currentNode,
    text = node.data.trim();
  if (Object.hasOwn(english, text)) {
    const source = node.data;
    labels.push(() => {
      node.data = source.replace(text, t(text));
    });
  }
}
for (const element of document.querySelectorAll(
  "[title],[aria-label],[placeholder]",
)) {
  for (const attr of ["title", "aria-label", "placeholder"]) {
    const value = element.getAttribute(attr);
    if (value) labels.push(() => element.setAttribute(attr, t(value)));
  }
}
function apply() {
  document.documentElement.lang = language;
  picker.value = language;
  for (const update of labels) update();
  window.fotograma?.language(language);
}
export function initializeLanguage(refresh) {
  apply();
  picker.onchange = () => {
    language = picker.value;
    try {
      localStorage.setItem("language", language);
    } catch {}
    apply();
    refresh();
  };
}
