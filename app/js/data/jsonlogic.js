// Kleine JSON-Logic-Auswertung (kompatibel zu json-logic-js für die im Katalog genutzten Operatoren).
// Bewusst ohne Bibliothek: nur Daten, kein eval, nur Lesen aus dem Kontext.

export function truthy(v) {
  return Array.isArray(v) ? v.length > 0 : !!v;
}

export function getVar(daten, pfad, standard = null) {
  if (pfad === "" || pfad == null) return daten;
  let o = daten;
  for (const t of String(pfad).split(".")) {
    if (o == null || typeof o !== "object") return standard;
    o = o[t];
    if (o === undefined) return standard;
  }
  return o ?? standard;
}

const OPS = {
  "==": (a, b) => a == b,          // eslint-disable-line eqeqeq
  "===": (a, b) => a === b,
  "!=": (a, b) => a != b,          // eslint-disable-line eqeqeq
  "!==": (a, b) => a !== b,
  ">": (a, b) => a > b,
  ">=": (a, b) => a >= b,
  "<": (a, b, c) => (c === undefined ? a < b : a < b && b < c),
  "<=": (a, b, c) => (c === undefined ? a <= b : a <= b && b <= c),
  "!": (a) => !truthy(a),
  "!!": (a) => truthy(a),
  "in": (a, b) => (b && typeof b.indexOf === "function" ? b.indexOf(a) !== -1 : false),
  "+": (...a) => a.reduce((s, x) => s + Number(x), 0),
  "-": (a, b) => (b === undefined ? -a : a - b),
  "*": (...a) => a.reduce((s, x) => s * Number(x), 1),
  "/": (a, b) => a / b,
  "min": (...a) => Math.min(...a),
  "max": (...a) => Math.max(...a),
};

export const OPERATOREN = [...Object.keys(OPS), "var", "and", "or", "if", "missing"];

export function apply(logic, daten = {}) {
  if (Array.isArray(logic)) return logic.map((l) => apply(l, daten));
  if (logic === null || typeof logic !== "object") return logic;
  const keys = Object.keys(logic);
  if (keys.length !== 1) return logic;           // kein Operator → Literal
  const op = keys[0];
  let args = logic[op];
  if (!Array.isArray(args)) args = [args];

  switch (op) {
    case "var": {
      const [pfad, standard] = args.map((a) => apply(a, daten));
      return getVar(daten, pfad, standard ?? null);
    }
    case "and": { let v; for (const a of args) { v = apply(a, daten); if (!truthy(v)) return v; } return v; }
    case "or": { let v; for (const a of args) { v = apply(a, daten); if (truthy(v)) return v; } return v; }
    case "if": {
      let i = 0;
      for (; i < args.length - 1; i += 2) if (truthy(apply(args[i], daten))) return apply(args[i + 1], daten);
      return i === args.length - 1 ? apply(args[i], daten) : null;
    }
    case "missing": {
      const pfade = args.map((a) => apply(a, daten)).flat();
      return pfade.filter((p) => { const v = getVar(daten, p); return v === null || v === ""; });
    }
  }
  const fn = OPS[op];
  if (!fn) throw new Error(`Unbekannter JSON-Logic-Operator: ${op}`);
  return fn(...args.map((a) => apply(a, daten)));
}

/** Alle var-Pfade einer Regel (für Fingerabdruck und Katalog-Prüfung). */
export function varPfade(o, acc = []) {
  if (Array.isArray(o)) o.forEach((x) => varPfade(x, acc));
  else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) k === "var" ? acc.push(Array.isArray(v) ? v[0] : v) : varPfade(v, acc);
  return acc;
}

/** Unbekannte Operatoren einer Regel (Ladewarnung). */
export function unbekannteOperatoren(o, acc = new Set()) {
  if (Array.isArray(o)) o.forEach((x) => unbekannteOperatoren(x, acc));
  else if (o && typeof o === "object") {
    const ks = Object.keys(o);
    if (ks.length === 1) { if (!OPERATOREN.includes(ks[0])) acc.add(ks[0]); unbekannteOperatoren(o[ks[0]], acc); }
  }
  return [...acc];
}
