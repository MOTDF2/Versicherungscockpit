// In-Memory-Host für automatische Tests. Gleiche Schnittstelle wie fsa.js (Pfade relativ).
export function createMockHost(initial = {}) {
  const norm = (p) => String(p).split("/").filter((s) => s && s !== ".").join("/");
  const files = new Map(Object.entries(initial).map(([k, v]) => [norm(k), v]));
  const dirs = new Set([""]);
  const parent = (p) => norm(p).split("/").slice(0, -1).join("/");
  const addParents = (p) => { let c = parent(p); while (c && !dirs.has(c)) { dirs.add(c); c = parent(c); } };
  for (const k of files.keys()) addParents(k);
  const log = [];
  const host = {
    kind: "mock", name: "Test", files, dirs, log,
    async readText(p) { p = norm(p); if (!files.has(p)) throw new Error("ENOENT: " + p); const v = files.get(p); return typeof v === "string" ? v : new TextDecoder().decode(v); },
    async readBytes(p) { p = norm(p); if (!files.has(p)) throw new Error("ENOENT: " + p); const v = files.get(p); return typeof v === "string" ? new TextEncoder().encode(v) : v; },
    async writeText(p, t) { p = norm(p); addParents(p); files.set(p, String(t)); log.push(["write", p]); },
    async writeBytes(p, b) { p = norm(p); addParents(p); files.set(p, b); log.push(["write", p]); },
    async appendText(p, t) { p = norm(p); addParents(p); files.set(p, (files.get(p) ?? "") + t); },
    async exists(p) { p = norm(p); return files.has(p) || dirs.has(p); },
    async mkdirp(p) { p = norm(p); if (p) { dirs.add(p); addParents(p); } },
    async readdir(p = "") {
      p = norm(p); if (!dirs.has(p)) throw new Error("ENOENT: " + p);
      const pre = p ? p + "/" : ""; const out = new Map();
      for (const k of [...files.keys(), ...dirs]) {
        if (k && k.startsWith(pre) && k !== p) {
          const name = k.slice(pre.length).split("/")[0];
          const isDir = dirs.has(pre + name);
          out.set(name, { name, isFile: !isDir, isDirectory: isDir });
        }
      }
      return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
    },
    async stat(p) { p = norm(p); if (!files.has(p)) throw new Error("ENOENT: " + p); const v = files.get(p); return { size: typeof v === "string" ? new TextEncoder().encode(v).length : v.byteLength, mtimeMs: 0 }; },
    async move(a, b) { a = norm(a); b = norm(b); if (await host.exists(b)) throw new Error("EEXIST: " + b); addParents(b); files.set(b, files.get(a)); files.delete(a); log.push(["move", a, b]); },
    async copy(a, b) { a = norm(a); b = norm(b); if (await host.exists(b)) throw new Error("EEXIST: " + b); addParents(b); files.set(b, files.get(a)); },
    async moveDir(a, b) {
      a = norm(a); b = norm(b); if (await host.exists(b)) throw new Error("EEXIST: " + b);
      for (const k of [...files.keys()]) if (k.startsWith(a + "/")) { const z = b + k.slice(a.length); addParents(z); files.set(z, files.get(k)); files.delete(k); }
      for (const d of [...dirs]) if (d === a || d.startsWith(a + "/")) { dirs.delete(d); dirs.add(b + d.slice(a.length)); }
      addParents(b + "/x"); log.push(["moveDir", a, b]);
    },
    async blobUrl() { return "blob:mock"; },
  };
  return host;
}
