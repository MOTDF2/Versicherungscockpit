// Belege eines Falls: Dateien unter faelle/<id>/belege/, Beschreibungen in fall.json (belege[]). Massgebend ist der Ordner.
import { inPapierkorb, log } from "./store.js";
import { speichereFall, mitVerlauf } from "./fall.js";
import { heuteIso } from "../util/format.js";
import { istBild, istHeic, endung } from "../util/datei.js";

const ordnerVon = (fall) => {
  if (!/^[a-z0-9-]+$/.test(fall?.id ?? "")) throw new Error("Ungültige Fall-ID.");
  return `faelle/${fall.id}/belege`;
};

/** [{ datei, pfad, groesse, art: "bild"|"heic"|"pdf"|"andere", beschreibung }] */
export async function listeBelege(host, fall) {
  const ordner = ordnerVon(fall);
  if (!(await host.exists(ordner))) return [];
  const out = [];
  for (const e of await host.readdir(ordner)) {
    if (!e.isFile || e.name.startsWith(".")) continue;
    const pfad = `${ordner}/${e.name}`;
    out.push({ datei: e.name, pfad, groesse: (await host.stat(pfad)).size, art: istBild(e.name) ? "bild" : istHeic(e.name) ? "heic" : endung(e.name) === "pdf" ? "pdf" : "andere",
      beschreibung: (fall.belege ?? []).find((b) => b.datei === e.name)?.beschreibung ?? "" });
  }
  return out;
}

/** Noch nicht vergebener Dateiname im Ordner («foto.jpg», «foto-2.jpg» …); unzulässige Zeichen werden ersetzt. */
export async function freierName(host, ordner, name) {
  const n = String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^\.+/, "").trim() || "beleg";
  const i = n.lastIndexOf("."), basis = i > 0 ? n.slice(0, i) : n, end = i > 0 ? n.slice(i) : "";
  let k = n, z = 2;
  while (await host.exists(`${ordner}/${k}`)) k = `${basis}-${z++}${end}`;
  return k;
}

const mitBeleg = (fall, datei, beschreibung, text) => {
  const neu = mitVerlauf(fall, text);
  neu.belege = [...(neu.belege ?? []).filter((b) => b.datei !== datei), { datei, beschreibung, am: heuteIso() }];
  return neu;
};

/** Datei aus dem Eingang als Beleg zum Fall verschieben (Original bleibt unverändert). */
export async function belegAusEingang(host, fall, datei, beschreibung = "") {
  const ordner = ordnerVon(fall), name = await freierName(host, ordner, datei);
  await host.mkdirp(ordner);
  await host.move(`_eingang/${datei}`, `${ordner}/${name}`);
  await log(host, "hand", "beleg.zugeordnet", `${ordner}/${name}`, `aus _eingang/${datei}`);
  return speichereFall(host, mitBeleg(fall, name, beschreibung, `Beleg hinzugefügt: ${name}`), { aktion: "fall.beleg", details: name, alt: fall });
}

/** Neue Datei (vom Nutzer gewählt) als Beleg ablegen. */
export async function belegHinzufuegen(host, fall, datei, bytes, beschreibung = "") {
  const ordner = ordnerVon(fall), name = await freierName(host, ordner, datei);
  await host.mkdirp(ordner);
  await host.writeBytes(`${ordner}/${name}`, bytes);
  return speichereFall(host, mitBeleg(fall, name, beschreibung, `Beleg hinzugefügt: ${name}`), { aktion: "fall.beleg", details: name, alt: fall });
}

export async function belegBeschreiben(host, fall, datei, beschreibung) {
  return speichereFall(host, mitBeleg(fall, datei, beschreibung, `Beleg beschrieben: ${datei}`), { aktion: "fall.beleg", details: `${datei}: ${beschreibung}`, alt: fall });
}

export async function belegInPapierkorb(host, fall, datei) {
  const neu = mitVerlauf(fall, `Beleg entfernt: ${datei}`);
  neu.belege = (neu.belege ?? []).filter((b) => b.datei !== datei);
  const f = await speichereFall(host, neu, { aktion: "fall.beleg", details: `${datei} in Papierkorb`, alt: fall });
  await inPapierkorb(host, `${ordnerVon(fall)}/${datei}`, "hand");
  return f;
}
