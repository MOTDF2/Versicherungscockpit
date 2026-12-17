// Host über die File System Access API (Edge/Chrome). Die App sieht nur die freigegebenen Ordner.
// Einheitliche Host-Schnittstelle (gleich in mock.js), Pfade relativ zum freigegebenen Ordner:
//   kind, name, readText, readBytes, writeText, writeBytes, appendText, exists, mkdirp, readdir, move, copy

import { idbGet, idbSet, idbDel } from "../util/idb.js";

export const fsaAvailable = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

/** Gemerkten Ordner laden (ohne Rückfrage). */
export async function gemerkterOrdner(key) {
  return (await idbGet("ordner:" + key)) ?? null;
}

/** Ordner wählen – nur aus einem Klick aufrufen. */
export async function ordnerWaehlen(key) {
  const handle = await window.showDirectoryPicker({ id: "vc-" + key, mode: "readwrite", startIn: "documents" });
  await idbSet("ordner:" + key, handle);
  return handle;
}

export async function ordnerVergessen(key) { await idbDel("ordner:" + key); }

/** "granted" | "prompt" | "denied". Mit anfragen=true nur aus einem Klick. */
export async function berechtigung(handle, anfragen = false) {
  const opts = { mode: "readwrite" };
  let s = await handle.queryPermission(opts);
  if (s === "prompt" && anfragen) s = await handle.requestPermission(opts);
  return s;
}

const segs = (p) => String(p).split("/").filter((s) => s && s !== ".");

function fehler(e, p) {
  if (e?.name === "NotFoundError" || e?.name === "TypeMismatchError") return new Error("ENOENT: " + p);
  if (e?.name === "NotAllowedError" || e?.name === "SecurityError") return new Error("EPERM: keine Freigabe für " + p);
  if (e?.name === "InvalidModificationError") return new Error("EBUSY: " + p);
  return e;
}

export function createFsaHost(root) {
  async function dir(parts, create = false) {
    let d = root;
    for (const s of parts) d = await d.getDirectoryHandle(s, { create });
    return d;
  }
  async function file(p, create = false) {
    const s = segs(p); const name = s.pop();
    return (await dir(s, create)).getFileHandle(name, { create });
  }
  const w = (fn, p) => fn().catch((e) => { throw fehler(e, p); });

  const host = {
    kind: "fsa",
    name: root.name,
    root,
    async readText(p) { return w(async () => (await (await file(p)).getFile()).text(), p); },
    async readBytes(p) { return w(async () => new Uint8Array(await (await (await file(p)).getFile()).arrayBuffer()), p); },
    /** Der Browser schreibt in eine Hilfsdatei und ersetzt erst bei close() – damit atomar (Regel 3). */
    async writeText(p, text) { return w(async () => { const s = await (await file(p, true)).createWritable(); await s.write(text); await s.close(); }, p); },
    async writeBytes(p, bytes) { return w(async () => { const s = await (await file(p, true)).createWritable(); await s.write(bytes); await s.close(); }, p); },
    async appendText(p, text) {
      return w(async () => {
        const h = await file(p, true); const f = await h.getFile();
        const s = await h.createWritable({ keepExistingData: true }); await s.seek(f.size); await s.write(text); await s.close();
      }, p);
    },
    async exists(p) {
      if (!segs(p).length) return true;
      try { await file(p); return true; } catch { try { await dir(segs(p)); return true; } catch { return false; } }
    },
    async mkdirp(p) { return w(() => dir(segs(p), true), p); },
    async readdir(p = "") {
      return w(async () => {
        const out = [];
        for await (const [name, h] of (await dir(segs(p))).entries()) out.push({ name, isFile: h.kind === "file", isDirectory: h.kind === "directory" });
        return out.sort((a, b) => a.name.localeCompare(b.name, "de"));
      }, p);
    },
    async stat(p) { return w(async () => { const f = await (await file(p)).getFile(); return { size: f.size, mtimeMs: f.lastModified }; }, p); },
    /** Verschieben einer Datei innerhalb des Ordners. Ziel darf nicht existieren. */
    async move(von, nach) {
      if (await host.exists(nach)) throw new Error("EEXIST: " + nach);
      const s = segs(nach); const name = s.pop(); const ziel = await dir(s, true);
      const h = await file(von);
      if (typeof h.move === "function") return w(() => h.move(ziel, name), von);
      await host.writeBytes(nach, await host.readBytes(von));
      const q = segs(von); const qn = q.pop(); await (await dir(q)).removeEntry(qn);
    },
    async copy(von, nach) {
      if (await host.exists(nach)) throw new Error("EEXIST: " + nach);
      await host.writeBytes(nach, await host.readBytes(von));
    },
    /** Ordner verschieben: rekursiv kopieren, Kopie prüfen, erst dann Quelle entfernen (kein Datenverlust). */
    async moveDir(von, nach) {
      if (await host.exists(nach)) throw new Error("EEXIST: " + nach);
      let n = 0;
      async function kopiere(q, z) {
        await host.mkdirp(z);
        for (const e of await host.readdir(q)) {
          if (e.isDirectory) await kopiere(`${q}/${e.name}`, `${z}/${e.name}`);
          else { await host.writeBytes(`${z}/${e.name}`, await host.readBytes(`${q}/${e.name}`)); n++; }
        }
      }
      await kopiere(von, nach);
      let m = 0;
      async function zaehle(d) { for (const e of await host.readdir(d)) e.isDirectory ? await zaehle(`${d}/${e.name}`) : m++; }
      await zaehle(nach);
      if (m !== n) throw new Error(`EIO: Kopie unvollständig (${m}/${n}), Quelle bleibt erhalten`);
      const q = segs(von); const name = q.pop();
      await w(() => dir(q).then((d) => d.removeEntry(name, { recursive: true })), von);
    },
    /** Datei als Blob-URL öffnen (z. B. PDF in neuem Tab). */
    async blobUrl(p, type = "application/pdf") {
      const bytes = await host.readBytes(p);
      return URL.createObjectURL(new Blob([bytes], { type }));
    },
  };
  return host;
}
