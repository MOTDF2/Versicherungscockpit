// DOM-Hilfen. Werte immer als Text einsetzen (Regel 4) – nie innerHTML mit Daten.
export const $ = (s, r = document) => r.querySelector(s);

/** el("div", {className:"x", onclick}, "Text", kind) – Strings werden zu Textknoten. */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "dataset") Object.assign(e.dataset, v);
    else if (k in e && k !== "list") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}

export function button(label, fn, { sec = false, id } = {}) {
  const b = el("button", { type: "button", className: sec ? "sec" : "", id }, label);
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { await fn(b); } catch (e) { meldung(e.message, "rot"); console.error(e); } finally { b.disabled = false; }
  });
  return b;
}

/** Kurze Meldung oben im Inhalt. stufe: info | rot | ok */
export function meldung(text, stufe = "info") {
  const box = document.getElementById("meldung");
  if (!box) return;
  box.replaceChildren(el("div", { className: "box box-" + stufe, role: stufe === "rot" ? "alert" : "status" }, text));
}

/** Balken als HTML-Zeilen; Breite per CSSOM (CSP-konform). */
export function balken(zeilen, fmt = String) {
  const max = Math.max(1, ...zeilen.map((z) => z.wert));
  return el("div", { className: "bars" }, ...zeilen.map((z) => {
    const b = el("span", { className: "bar" }); b.style.width = (100 * z.wert / max).toFixed(1) + "%";
    return el("div", { className: "barrow" }, el("span", { className: "barlabel" }, z.label), el("span", { className: "bartrack" }, b), el("span", { className: "barval" }, fmt(z.wert)));
  }));
}
