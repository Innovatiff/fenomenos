// Utilidades compartidas por los monitores (navegador y Node, sin DOM).
export const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Hora de República Dominicana y Puerto Rico: UTC−4 todo el año (sin horario de verano).
export function horaRD(ms, { dia = true } = {}) {
  const d = new Date(ms - 4 * 3600 * 1000);
  let h = d.getUTCHours();
  const min = String(d.getUTCMinutes()).padStart(2, "0");
  const ampm = h < 12 ? "a. m." : "p. m.";
  h = h % 12 || 12;
  const hora = `${h}:${min} ${ampm}`;
  return dia ? `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}, ${hora}` : hora;
}

export function numero(value, decimales = 1) {
  return Number(value).toFixed(decimales).replace(".", ",");
}
