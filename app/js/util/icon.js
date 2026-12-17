// App-Icon: Schild mit Häkchen, per Canvas gezeichnet (SPEC 7).
export function drawShield(canvas, { fill = "#0b5563", check = "#ffffff", bg = null } = {}) {
  const s = canvas.width, c = canvas.getContext("2d");
  c.clearRect(0, 0, s, s);
  if (bg) { c.fillStyle = bg; c.fillRect(0, 0, s, s); }
  const u = s / 64;
  c.beginPath();
  c.moveTo(32 * u, 4 * u);
  c.lineTo(56 * u, 12 * u);
  c.bezierCurveTo(56 * u, 36 * u, 48 * u, 52 * u, 32 * u, 60 * u);
  c.bezierCurveTo(16 * u, 52 * u, 8 * u, 36 * u, 8 * u, 12 * u);
  c.closePath();
  c.fillStyle = fill; c.fill();
  c.beginPath();
  c.moveTo(21 * u, 32 * u); c.lineTo(29 * u, 40 * u); c.lineTo(44 * u, 23 * u);
  c.strokeStyle = check; c.lineWidth = 5.5 * u; c.lineCap = "round"; c.lineJoin = "round"; c.stroke();
  return canvas;
}

export function iconDataUrl(size = 256, opts) {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  return drawShield(cv, opts).toDataURL("image/png");
}
