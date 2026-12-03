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

export async function descargarEquiposExcel(filas: FilaEquipo[], incluir?: EstatusEquipo[]) {
  const ExcelJS: any = (await import("exceljs")).default ?? (await import("exceljs"));
  const grupos = agrupar(filas, incluir);
  const wb = new ExcelJS.Workbook();
  wb.creator = "PIPSA Montacargas";
  const hex = (c: string) => "FF" + c.replace("#", "").toUpperCase();
  const borde = { style: "thin", color: { argb: "FFE2E8F0" } };
  const bordes = { top: borde, left: borde, bottom: borde, right: borde };

  // ── Resumen ──
  const r = wb.addWorksheet("Resumen", { views: [{ showGridLines: false }] });
  r.columns = [{ width: 3 }, { width: 26 }, { width: 14 }, { width: 14 }, { width: 40 }];
  r.mergeCells("B2:E2");
  r.getCell("B2").value = "REPORTE DE EQUIPOS";
  r.getCell("B2").font = { name: "Calibri", size: 22, bold: true, color: { argb: "FF0F172A" } };
  r.getRow(2).height = 34;
  r.mergeCells("B3:E3");
  r.getCell("B3").value = `Inventario de montacargas · ${new Date().toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" })}`;
  r.getCell("B3").font = { size: 11, color: { argb: "FF64748B" } };
  ["B", "C", "D", "E"].forEach(c => { r.getCell(`${c}4`).border = { bottom: { style: "thick", color: { argb: "FFF59E0B" } } }; });
  r.getCell("B6").value = "Estatus"; r.getCell("C6").value = "Equipos"; r.getCell("D6").value = "% del total";
  ["B6", "C6", "D6"].forEach(a => {
    const c = r.getCell(a);
    c.font = { bold: true, color: { argb: "FFFFFFFF" } };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F172A" } };
    c.alignment = { horizontal: a === "B6" ? "left" : "center", vertical: "middle" };
  });
  r.getRow(6).height = 22;
  const total = grupos.reduce((a, g) => a + g.filas.length, 0);
  grupos.forEach((g, i) => {
    const row = 7 + i;
    r.getCell(`B${row}`).value = `${g.icono}  ${g.titulo}`;
    r.getCell(`B${row}`).font = { bold: true, color: { argb: hex(g.color) } };
    r.getCell(`B${row}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: hex(g.color) + "" } };
    r.getCell(`B${row}`).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    r.getCell(`C${row}`).value = g.filas.length;
    r.getCell(`D${row}`).value = total ? g.filas.length / total : 0;
    r.getCell(`D${row}`).numFmt = "0%";
    ["C", "D"].forEach(c => { r.getCell(`${c}${row}`).alignment = { horizontal: "center" }; r.getCell(`${c}${row}`).font = { bold: true, size: 12 }; });
    ["B", "C", "D"].forEach(c => { r.getCell(`${c}${row}`).border = { ...bordes, left: c === "B" ? { style: "thick", color: { argb: hex(g.color) } } : borde }; });
    r.getRow(row).height = 22;
  });
  const rt = 7 + grupos.length;
  r.getCell(`B${rt}`).value = "TOTAL";
  r.getCell(`C${rt}`).value = total;
  ["B", "C", "D"].forEach(c => {
    const cell = r.getCell(`${c}${rt}`);
    cell.font = { bold: true, size: 12 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } };
    cell.border = { top: { style: "medium", color: { argb: "FFF59E0B" } } };
  });
  r.getCell(`C${rt}`).alignment = { horizontal: "center" };
  r.getRow(rt).height = 24;

  // ── Una hoja por estatus ──
  for (const g of grupos) {
    const ws = wb.addWorksheet(g.titulo, { views: [{ state: "frozen", ySplit: 4, showGridLines: false }], properties: { tabColor: { argb: hex(g.color) } } });
    const conCli = g.k === "rentado" || g.k === "vendido";
    const cols: { h: string; w: number; k: string; al?: string }[] = [
      { h: "No. económico", w: 16, k: "numeroEconomico", al: "center" },
      { h: "Marca", w: 16, k: "marca" },
      { h: "Modelo", w: 22, k: "modelo" },
      { h: "Tipo", w: 13, k: "tipo", al: "center" },
      { h: "Capacidad", w: 14, k: "capacidad", al: "center" },
      { h: "Serie", w: 22, k: "serie" },
      { h: "Horómetro (h)", w: 15, k: "horometro", al: "right" },
    ];
    if (conCli) cols.push({ h: g.k === "vendido" ? "Comprador" : "Cliente", w: 34, k: "cliente" });
    if (g.k === "vendido") cols.push({ h: "Venta", w: 26, k: "detalle" });
    if (g.k === "rentado") cols.push({ h: "Renta mensual", w: 17, k: "monto", al: "right" });
    if (g.k === "vendido") cols.push({ h: "Importe venta", w: 17, k: "monto", al: "right" });
    ws.columns = cols.map(c => ({ width: c.w }));
    const last = String.fromCharCode(64 + cols.length);
    ws.mergeCells(`A1:${last}1`);
    const t = ws.getCell("A1");
    t.value = `${g.icono}  ${g.titulo.toUpperCase()}  ·  ${g.filas.length} equipo${g.filas.length === 1 ? "" : "s"}`;
    t.font = { size: 15, bold: true, color: { argb: "FFFFFFFF" } };
    t.fill = { type: "pattern", pattern: "solid", fgColor: { argb: hex(g.color) } };
    t.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(1).height = 32;
    ws.getRow(2).height = 6;
    ws.getRow(3).height = 4;
    const hr = ws.getRow(4);
    hr.values = cols.map(c => c.h);
    hr.height = 24;
    hr.eachCell((c: any, n: number) => {
      c.font = { bold: true, size: 10, color: { argb: "FF334155" } };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
      c.alignment = { horizontal: (cols[n - 1].al as any) || "left", vertical: "middle", indent: 0 };
      c.border = { bottom: { style: "medium", color: { argb: hex(g.color) } } };
    });
    g.filas.forEach((f, i) => {
      const row = ws.addRow(cols.map(c => c.k === "horometro" ? (f.horometro ?? "") : ((f as any)[c.k] || "—")));
      row.height = 21;
      row.eachCell((c: any, n: number) => {
        const col = cols[n - 1];
        c.alignment = { horizontal: (col.al as any) || "left", vertical: "middle", indent: col.al ? 0 : 1 };
        c.border = bordes;
        c.font = { size: 11, bold: col.k === "numeroEconomico", color: { argb: col.k === "serie" ? "FF64748B" : "FF1E293B" } };
        if (i % 2) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
        if (col.k === "horometro") c.numFmt = '#,##0" h"';
        if (col.k === "monto") c.font = { size: 11, bold: true, color: { argb: "FF0F172A" } };
      });
    });
    if (!g.filas.length) { const row = ws.addRow(["Sin equipos"]); row.getCell(1).font = { italic: true, color: { argb: "FF94A3B8" } }; }
    ws.autoFilter = { from: "A4", to: `${last}4` };
    ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  }

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `Reporte-de-equipos-${hoy()}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}