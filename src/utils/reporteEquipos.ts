// src/utils/reporteEquipos.ts
// Reporte de equipos (Disponibles, Rentados, En taller, Mantenimiento y Vendidos): PDF y Excel (CSV).
import { htmlAPdf } from "./estadoCuenta";

const LOGO_URL = "https://res.cloudinary.com/dijxgoytw/image/upload/v1790702340/LOGO_OFI_zwzayb.png";

export type EstatusEquipo = "disponible" | "rentado" | "taller" | "mantenimiento" | "vendido";

export type FilaEquipo = {
  numeroEconomico: string;
  marca: string;
  modelo: string;
  tipo: string;          // "Eléctrico" | "Gas LP" | "Diésel" | ""
  capacidad: string;
  serie: string;
  horometro: number | null;
  estatus: EstatusEquipo;
  cliente: string;       // rentado: cliente actual · vendido: comprador
  detalle: string;       // vendido: fecha de venta y factura
  monto: string;         // rentado: renta mensual · vendido: importe
};

export const SECCIONES: { k: EstatusEquipo; titulo: string; color: string; icono: string }[] = [
  { k: "disponible",    titulo: "Disponibles",   color: "#16a34a", icono: "✓" },
  { k: "rentado",       titulo: "Rentados",      color: "#2563eb", icono: "▣" },
  { k: "taller",        titulo: "En taller",     color: "#d97706", icono: "⚒" },
  { k: "mantenimiento", titulo: "Mantenimiento", color: "#7c3aed", icono: "⚙" },
  { k: "vendido",       titulo: "Vendidos",      color: "#334155", icono: "$" },
];

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const hoy = () => new Date().toISOString().split("T")[0];
const ahora = () => new Date().toLocaleString("es-MX", { dateStyle: "long", timeStyle: "short" });

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Segoe UI',Helvetica,Arial,sans-serif;color:#1e293b;background:#fff;font-size:11.5px;line-height:1.4}
.page{padding:30px 34px 26px}
.top{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;border-bottom:3px solid #f59e0b}
.logo{height:54px;width:auto;object-fit:contain}
.ttl{text-align:right}.ttl h1{font-size:22px;letter-spacing:.04em;color:#0f172a;font-weight:800}.ttl p{color:#64748b;font-size:11.5px;margin-top:3px}
.cards{display:grid;gap:10px;margin:18px 0 12px}
.card{border-radius:12px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-top:4px solid var(--c)}
.card .n{font-size:26px;font-weight:800;color:var(--c);line-height:1.1}
.card .l{font-size:10px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748b;margin-top:3px}
.bar{display:flex;height:12px;border-radius:8px;overflow:hidden;gap:2px;margin-bottom:18px}
.sec{margin-top:18px}
.sech{display:flex;align-items:center;gap:10px;padding:9px 14px;border-radius:10px 10px 0 0;color:#fff;background:var(--c)}
.sech b{font-size:14px;letter-spacing:.02em}.sech span{margin-left:auto;font-size:11px;opacity:.9}
table{width:100%;border-collapse:collapse}
thead th{background:#f1f5f9;color:#475569;font-size:9.5px;letter-spacing:.07em;text-transform:uppercase;padding:7px 8px;text-align:left;border-bottom:2px solid var(--c)}
td{padding:8px;border-bottom:1px solid #e2e8f0;vertical-align:top;font-size:11px}
tbody tr:nth-child(even) td{background:#f8fafc}
.num{font-weight:800;color:#0f172a;white-space:nowrap}
.mut{color:#64748b;font-size:10px}
.r{text-align:right;white-space:nowrap}
.vacio{padding:14px;text-align:center;color:#94a3b8}
.foot{margin-top:16px;padding-top:10px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;color:#94a3b8;font-size:10px}
`;

function agrupar(filas: FilaEquipo[], incluir?: EstatusEquipo[]) {
  const sec = SECCIONES.filter(s => !incluir || incluir.includes(s.k));
  return sec.map(s => ({ ...s, filas: filas.filter(f => f.estatus === s.k).sort((a, b) => a.numeroEconomico.localeCompare(b.numeroEconomico, "es", { numeric: true })) }));
}

function htmlReporte(filas: FilaEquipo[], incluir?: EstatusEquipo[]) {
  const grupos = agrupar(filas, incluir);
  const total = grupos.reduce((a, g) => a + g.filas.length, 0) || 1;
  const cards = grupos.map(g => `<div class="card" style="--c:${g.color}"><p class="n">${g.filas.length}</p><p class="l">${g.titulo}</p></div>`).join("")
    + `<div class="card" style="--c:#f59e0b"><p class="n" style="color:#0f172a">${grupos.reduce((a, g) => a + g.filas.length, 0)}</p><p class="l">Total equipos</p></div>`;
  const barra = grupos.map(g => { const p = (g.filas.length / total) * 100; return p < 0.5 ? "" : `<div style="width:${p}%;background:${g.color}"></div>`; }).join("");

  const secciones = grupos.map(g => {
    const mostrarCli = g.k === "rentado" || g.k === "vendido";
    const colCli = g.k === "vendido" ? "Comprador" : "Cliente";
    const colMonto = g.k === "vendido" ? "Importe venta" : g.k === "rentado" ? "Renta mensual" : "";
    const cabeza = `<tr><th>No. económico</th><th>Equipo</th><th>Tipo</th><th>Capacidad</th><th>Serie</th><th class="r">Horómetro</th>${mostrarCli ? `<th>${colCli}</th>` : ""}${g.k === "vendido" ? "<th>Venta</th>" : ""}${colMonto ? `<th class="r">${colMonto}</th>` : ""}</tr>`;
    const cuerpo = g.filas.length ? g.filas.map(f => `<tr>
      <td class="num">${esc(f.numeroEconomico)}</td>
      <td>${esc([f.marca, f.modelo].filter(Boolean).join(" ")) || "—"}</td>
      <td>${esc(f.tipo) || "—"}</td>
      <td>${esc(f.capacidad) || "—"}</td>
      <td class="mut">${esc(f.serie) || "—"}</td>
      <td class="r">${f.horometro != null ? f.horometro.toLocaleString("es-MX") + " h" : "—"}</td>
      ${mostrarCli ? `<td>${esc(f.cliente) || "—"}</td>` : ""}
      ${g.k === "vendido" ? `<td class="mut">${esc(f.detalle) || "—"}</td>` : ""}
      ${colMonto ? `<td class="r" style="font-weight:700">${esc(f.monto) || "—"}</td>` : ""}
    </tr>`).join("") : `<tr><td class="vacio" colspan="9">Sin equipos</td></tr>`;
    return `<div class="sec" style="--c:${g.color}"><div class="sech"><b>${g.icono}  ${g.titulo}</b><span>${g.filas.length} equipo${g.filas.length === 1 ? "" : "s"}</span></div>
      <table><thead>${cabeza}</thead><tbody>${cuerpo}</tbody></table></div>`;
  }).join("");

  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="page">
    <div class="top"><img class="logo" src="${LOGO_URL}" crossorigin="anonymous" />
      <div class="ttl"><h1>REPORTE DE EQUIPOS</h1><p>Inventario de montacargas · ${new Date().toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" })}</p></div></div>
    <div class="cards" style="grid-template-columns:repeat(${grupos.length + 1},1fr)">${cards}</div>
    <div class="bar">${barra}</div>
    ${secciones}
    <div class="foot"><span>PIPSA Montacargas</span><span>Generado el ${ahora()}</span></div>
  </div></body></html>`;
}

export function descargarReporteEquipos(filas: FilaEquipo[], incluir?: EstatusEquipo[]) {
  return htmlAPdf(htmlReporte(filas, incluir), `Reporte-de-equipos-${hoy()}.pdf`, 1100, "landscape");
}

export function descargarEquiposExcel(filas: FilaEquipo[], incluir?: EstatusEquipo[]) {
  const grupos = agrupar(filas, incluir);
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Estatus", "No. económico", "Marca", "Modelo", "Tipo", "Capacidad", "Serie", "Horómetro", "Cliente / Comprador", "Detalle venta", "Renta mensual / Importe"].map(q).join(",")];
  for (const g of grupos) for (const f of g.filas)
    rows.push([g.titulo, f.numeroEconomico, f.marca, f.modelo, f.tipo, f.capacidad, f.serie, f.horometro ?? "", f.cliente, f.detalle, f.monto].map(q).join(","));
  const blob = new Blob(["﻿" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `Reporte-de-equipos-${hoy()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}