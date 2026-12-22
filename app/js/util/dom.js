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
  for (const c of kids.flat(2)) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}

export function button(label, fn, { sec = false, id, klein = false, gefahr = false } = {}) {
  const b = el("button", { type: "button", className: [sec && "sec", klein && "klein", gefahr && "gefahr"].filter(Boolean).join(" "), id }, label);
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
  box.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

/** Balken als HTML-Zeilen; Breite per CSSOM (CSP-konform). */
export function balken(zeilen, fmt = String) {
  const max = Math.max(1, ...zeilen.map((z) => z.wert));
  const extra = zeilen.some((z) => "extra" in z);
  return el("div", { className: "bars" + (extra ? " mit-extra" : "") }, ...zeilen.map((z) => {
    const b = el("span", { className: "bar" }); b.style.width = (100 * z.wert / max).toFixed(1) + "%";
    return el("div", { className: "barrow" }, el("span", { className: "barlabel" }, z.label), el("span", { className: "bartrack" }, b), el("span", { className: "barval" }, fmt(z.wert)),
      extra ? el("span", { className: "barextra " + (z.extraKlasse ?? "") }, z.extra ?? "") : null);
  }));
}

/**
 * Eigener Dialog (confirm() ist in Apps unzuverlässig). felder: [{key,label,typ:"text"|"zahl"|"auswahl"|"datum"|"textarea",wert,optionen}]
 * Gibt null (abgebrochen) oder { key: wert } zurück; ohne Felder true/null.
 */
export function dialog({ titel, text, felder = [], ok = "OK", abbrechen = "Abbrechen", gefahr = false }) {
  return new Promise((resolve) => {
    const inputs = felder.map((f, i) => {
      const id = "dlg-" + i;
      let inp;
      if (f.typ === "auswahl") inp = el("select", { id }, ...f.optionen.map(([v, t]) => el("option", { value: v, selected: String(v) === String(f.wert ?? "") }, t)));
      else if (f.typ === "textarea") inp = el("textarea", { id, rows: 4, value: f.wert ?? "" });
      else inp = el("input", { id, type: f.typ === "zahl" ? "number" : f.typ === "datum" ? "date" : "text", step: f.typ === "zahl" ? "any" : null, value: f.wert ?? "" });
      return { f, inp, wrap: el("label", { htmlFor: id }, f.label, inp) };
    });
    const d = el("dialog", { className: "dlg" });
    const fertig = (wert) => { d.close(); d.remove(); resolve(wert); };
    const okBtn = el("button", { type: "button", className: gefahr ? "gefahr" : "", onclick: () => {
      if (!felder.length) return fertig(true);
      const out = {};
      for (const { f, inp } of inputs) {
        const v = inp.value.trim();
        out[f.key] = f.typ === "zahl" ? (v === "" ? null : Number(v)) : v === "" ? (f.typ === "datum" ? null : "") : v;
      }
      fertig(out);
    } }, ok);
    d.append(...[el("h2", {}, titel), text ? el("p", {}, text) : null, ...inputs.map((x) => x.wrap),
      el("div", { className: "row" }, okBtn, el("button", { type: "button", className: "sec", onclick: () => fertig(null) }, abbrechen))].filter(Boolean));
    d.addEventListener("cancel", (e) => { e.preventDefault(); fertig(null); });
    document.body.append(d);
    d.showModal();
    (inputs[0]?.inp ?? okBtn).focus();
  });
}
