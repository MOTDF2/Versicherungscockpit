// Personennamen aus Profil und Policen vergleichen: gleich geschrieben, oder nur der Vorname angegeben («Max» = «Max Muster»).
const teile = (n) => String(n ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);

export function gleichePerson(a, b) {
  const x = teile(a), y = teile(b);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  return (x.length === 1 || y.length === 1) && x[0] === y[0];
}
