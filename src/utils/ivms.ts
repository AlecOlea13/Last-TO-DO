// src/utils/ivms.ts
// Lector del CSV "Informe de los registros originales" de iVMS-4200.
// Codificación Windows-1252, separador coma. No modifica datos: solo los lee.

export type FilaIvms = {
  id: string; nombre: string; depto: string; hora: string; estado: string; punto: string; fuente: string;
  crudo: Record<string, string>;
};
export type LecturaIvms = { filas: FilaIvms[]; columnas: string[]; errores: string[]; sha256: string; archivo: string };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** CSV con comillas (RFC 4180). */
export function parseCsv(texto: string): string[][] {
  const out: string[][] = []; let fila: string[] = [], cel = "", q = false;
  const t = texto.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cel += '"'; i++; }
      else if (c === '"') q = false;
      else cel += c;
    } else if (c === '"') q = true;
    else if (c === ",") { fila.push(cel); cel = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(cel); cel = "";
      if (fila.some(x => x.trim() !== "")) out.push(fila);
      fila = [];
    } else cel += c;
  }
  if (cel !== "" || fila.length) { fila.push(cel); if (fila.some(x => x.trim() !== "")) out.push(fila); }
  return out;
}

/** El ID es TEXTO: se conserva tal cual (con ceros); solo se quita UN apóstrofo inicial de la exportación. */
export const limpiarId = (v: string) => String(v ?? "").trim().replace(/^'/, "");

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  try {
    const h = await crypto.subtle.digest("SHA-256", buf);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, "0")).join("");
  } catch { return ""; }
}

export async function leerCsvIvms(buf: ArrayBuffer, archivo = ""): Promise<LecturaIvms> {
  const texto = new TextDecoder("windows-1252").decode(buf);
  const filas = parseCsv(texto);
  const errores: string[] = [];
  if (filas.length < 2) return { filas: [], columnas: [], errores: ["El archivo está vacío o no tiene registros."], sha256: "", archivo };

  const cab = filas[0].map(h => h.trim());
  const idx = (...nombres: string[]) => cab.findIndex(h => nombres.includes(norm(h)));
  const iId = idx("id de persona"), iHora = idx("hora"), iEstado = idx("estado de asistencia");
  const iNombre = idx("nombre"), iDepto = idx("departamento"), iPunto = idx("punto de verificacion de asistencia"), iFuente = idx("fuente de datos");
  for (const [i, n] of [[iId, "ID de persona"], [iHora, "Hora"], [iEstado, "Estado de asistencia"]] as [number, string][])
    if (i < 0) errores.push(`Falta la columna "${n}". ¿Es el "Informe de los registros originales" de iVMS-4200?`);
  if (errores.length) return { filas: [], columnas: cab, errores, sha256: "", archivo };

  const get = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "").trim() : "");
  const out: FilaIvms[] = filas.slice(1).map(r => ({
    id: limpiarId(get(r, iId)), nombre: get(r, iNombre), depto: get(r, iDepto), hora: get(r, iHora),
    estado: get(r, iEstado), punto: get(r, iPunto), fuente: get(r, iFuente),
    crudo: Object.fromEntries(cab.map((h, k) => [h, (r[k] ?? "").trim()])),
  }));
  return { filas: out, columnas: cab, errores, sha256: await sha256Hex(buf), archivo };
}