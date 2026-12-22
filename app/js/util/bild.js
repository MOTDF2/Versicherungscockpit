// Foto verkleinert als JPEG (für die Einbettung ins PDF). Neu gezeichnet: Drehung korrekt, Metadaten (GPS-Standort, Gerät) fallen weg.
export async function alsJpeg(bytes, typ, { max = 1600, qualitaet = 0.82 } = {}) {
  const bild = await createImageBitmap(new Blob([bytes], { type: typ }), { imageOrientation: "from-image" });
  const f = Math.min(1, max / Math.max(bild.width, bild.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bild.width * f)); c.height = Math.max(1, Math.round(bild.height * f));
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bild, 0, 0, c.width, c.height);
  bild.close();
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", qualitaet));
  if (!blob) throw new Error("Bild nicht umwandelbar.");
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), breite: c.width, hoehe: c.height };
}
