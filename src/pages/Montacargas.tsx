import { useEffect, useState } from "react";
import { api } from "../api";
import { descargarReporteEquipos, descargarEquiposExcel, SECCIONES } from "../utils/reporteEquipos";
import type { EstatusEquipo, FilaEquipo } from "../utils/reporteEquipos";

type ServicioHistorial = {
  _id: string;
  folio: string;
  estatus: string;
  fechaReporte: string;
  problema?: string;
  notasCierre?: string;
  horometro?: number;
  horometroCierre?: number;
  horaInicio?: string;
  horaFin?: string;
  cliente?: { nombre: string };
  tipoServicio?: { nombre: string };
  tecnicoAsignado?: { nombre: string };
};

type Venta = {
  fecha?: string;
  importe?: number;
  montoFacturado?: number;
  ivaFacturado?: number;
  numeroFactura?: string;
  montoEfectivo?: number;
  fechaPago?: string | null;
  cliente?: { _id: string; nombre: string } | null;
  clienteNombre?: string;
  asesor?: { _id: string; nombre: string } | null;
  notas?: string;
};

type Monta = {
  _id: string;
  numeroEconomico: string;
  marca?: string;
  modelo?: string;
  serie?: string;
  capacidad?: string;
  tipo?: string;
  alturaColapsada?: string;
  alturaLevante?: string;
  horquillas?: string;
  desplazadorLateral?: boolean;
  tipoLlantas?: string;
  voltaje?: string;
  tipoBateria?: string;
  incluyeCargador?: boolean;
  equipoSeguridad?: {
    alarmaReversa?: boolean;
    torretaAmbar?: boolean;
    luces?: boolean;
    extintor?: boolean;
  };
  horometroActual?: number;
  horasRestantesServicio?: number;
  estatus: "disponible" | "rentado" | "taller" | "mantenimiento" | "vendido";
  clienteActual?: { _id: string; nombre: string } | null;
  costoDia?: number;
  costoSemana?: number;
  costoMes?: number;
  costoAnual?: number;
  precioVenta?: number;
  fechaUltimoMantenimiento?: string;
  proximoMantenimiento?: string;
  fechaUltimoServicio?: string;
  proximoServicio?: string;
  venta?: Venta;
};

type Cliente = { _id: string; nombre: string };
type Asesor  = { _id: string; nombre: string };

const emptyForm = {
  numeroEconomico: "", marca: "", modelo: "", serie: "",
  capacidad: "", tipo: "electrico",
  alturaColapsada: "", alturaLevante: "",
  horquillas: "", desplazadorLateral: false,
  tipoLlantas: "",
  voltaje: "", tipoBateria: "", incluyeCargador: false,
  equipoSeguridad: { alarmaReversa: false, torretaAmbar: false, luces: false, extintor: false },
  horometroActual: 0, horasRestantesServicio: 0,
  estatus: "disponible",
  costoDia: 0, costoSemana: 0, costoMes: 0, costoAnual: 0,
  precioVenta: 0,
  fechaUltimoMantenimiento: "", proximoMantenimiento: "",
  fechaUltimoServicio: "", proximoServicio: "",
};

const ESTATUS_BADGE: Record<string, string> = {
  disponible: "badge-green", rentado: "badge-blue",
  taller: "badge-amber", mantenimiento: "badge-red",
  vendido: "badge-gray",
};

const TIPO_BADGE: Record<string, string> = {
  electrico: "badge-blue", gas: "badge-amber", diesel: "badge-gray",
};

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div onClick={() => onChange(!checked)} style={{
      display: "flex", alignItems: "center", justifyContent: "space-between",
      padding: "10px 14px", borderRadius: 8, cursor: "pointer",
      border: "1.5px solid", borderColor: checked ? "var(--accent)" : "var(--border)",
      background: checked ? "rgba(255,180,0,0.08)" : "var(--input-bg)",
      transition: "all 0.15s",
    }}>
      <span style={{ fontSize: "0.87rem", color: checked ? "var(--accent)" : "var(--text-muted)", fontWeight: checked ? 600 : 400 }}>
        {label}
      </span>
      <div style={{ width: 36, height: 20, borderRadius: 10, position: "relative", transition: "background 0.2s", background: checked ? "var(--accent)" : "var(--border)" }}>
        <div style={{ position: "absolute", top: 3, left: checked ? 19 : 3, width: 14, height: 14, borderRadius: "50%", background: "#fff", transition: "left 0.2s" }} />
      </div>
    </div>
  );
}

function SectionLabel({ text }: { text: string }) {
  return (
    <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.09em", marginTop: 16, marginBottom: 4 }}>
      {text}
    </p>
  );
}

export default function Montacargas() {
  const rol             = localStorage.getItem("rol") ?? "";
  const canEdit         = !["tecnico", "almacen"].includes(rol);
  const canVerHistorial = ["developer", "gerencia", "supervisor_almacen"].includes(rol);
  const canVerReporte   = ["developer", "gerencia"].includes(rol);
  const canEditarVenta  = ["developer", "gerencia"].includes(rol);

  const [montas, setMontas]         = useState<Monta[]>([]);
  const [clientes, setClientes]     = useState<Cliente[]>([]);
  const [asesores, setAsesores]     = useState<Asesor[]>([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState("");
  const [filtroEstatus, setFiltro]  = useState("todos");
  const [modal, setModal]           = useState(false);
  const [editing, setEditing]       = useState<Monta | null>(null);
  const [form, setForm]             = useState<any>(emptyForm);
  const [saving, setSaving]         = useState(false);
  const [asignarModal, setAsignarModal] = useState<Monta | null>(null);
  const [clienteSel, setClienteSel]     = useState("");
  const [detalleModal, setDetalleModal] = useState<Monta | null>(null);

  // ── Alta rápida ──
  const [modalRapido, setModalRapido] = useState(false);
  const [formRapido, setFormRapido]   = useState({
    numeroEconomico: "", marca: "", modelo: "", tipo: "electrico", estatus: "taller",
  });
  const [savingRapido, setSavingRapido] = useState(false);

  // ── Historial de servicios ──
  const [historialModal, setHistorialModal]         = useState<Monta | null>(null);
  const [historialServicios, setHistorialServicios] = useState<ServicioHistorial[]>([]);
  const [loadingHistorial, setLoadingHistorial]     = useState(false);

  // ── Marcar como vendido ──
  const [ventaModal, setVentaModal]     = useState<Monta | null>(null);
  const [modoEdicionVenta, setModoEdicionVenta] = useState(false);
  const [formVenta, setFormVenta]       = useState({
    montoFacturado: "", montoEfectivo: "", numeroFactura: "",
    fecha: new Date().toISOString().split("T")[0],
    fechaPago: "",
    esClienteCatalogo: true, clienteId: "", clienteNombre: "",
    asesorId: "", notas: "",
  });
  const [savingVenta, setSavingVenta]   = useState(false);

  // ── Reporte de ventas ──
  const [reporteModal, setReporteModal] = useState(false);
  const [eqModal, setEqModal] = useState(false);
  const [eqSel, setEqSel] = useState<EstatusEquipo[]>(["disponible", "rentado", "taller", "mantenimiento", "vendido"]);
  const [eqBusy, setEqBusy] = useState(false);

  // ── Capacidades masivas ──
  const [capModal, setCapModal] = useState(false);
  const [capVals, setCapVals] = useState<Record<string, string>>({});
  const [capSoloFalta, setCapSoloFalta] = useState(true);
  const [capSaving, setCapSaving] = useState(false);
  const CAP_RAPIDAS = ["2000 lbs", "3000 lbs", "4000 lbs", "5000 lbs", "6000 lbs", "8000 lbs"];
  function abrirCapacidades() {
    const v: Record<string, string> = {};
    montas.forEach(m => { v[m._id] = m.capacidad || ""; });
    setCapVals(v); setCapModal(true);
  }
  // Normaliza: "5000" → "5000 lbs"
  const normCap = (t: string) => { const x = t.trim(); return /^\d+([.,]\d+)?$/.test(x) ? `${x} lbs` : x; };
  async function guardarCapacidades() {
    const cambios = montas.filter(m => normCap(capVals[m._id] ?? "") !== (m.capacidad || ""));
    if (!cambios.length) { setCapModal(false); return; }
    setCapSaving(true);
    try {
      await Promise.all(cambios.map(m => api.put(`/montacargas/${m._id}`, { capacidad: normCap(capVals[m._id] ?? "") })));
      await load();
      setCapModal(false);
      alert(`✅ Capacidad actualizada en ${cambios.length} equipo${cambios.length !== 1 ? "s" : ""}`);
    } catch (e: any) {
      alert(e?.response?.data?.message || "Error guardando capacidades");
    } finally { setCapSaving(false); }
  }

  const TIPOS_EQ: Record<string, string> = { electrico: "Eléctrico", gas: "Gas LP", gas_lp: "Gas LP", diesel: "Diésel" };
  const mxn = (n?: number) => (n ? n.toLocaleString("es-MX", { style: "currency", currency: "MXN" }) : "");
  const filasEquipos = (): FilaEquipo[] => montas.map(m => ({
    numeroEconomico: m.numeroEconomico,
    marca: m.marca || "", modelo: m.modelo || "",
    tipo: m.tipo ? (TIPOS_EQ[m.tipo] || m.tipo) : "",
    capacidad: m.capacidad || "", serie: m.serie || "",
    horometro: m.horometroActual ?? null,
    estatus: m.estatus,
    cliente: m.estatus === "vendido" ? (m.venta?.cliente?.nombre || m.venta?.clienteNombre || "") : (m.clienteActual?.nombre || ""),
    detalle: m.estatus === "vendido" ? [m.venta?.fecha ? new Date(m.venta.fecha).toLocaleDateString("es-MX") : "", m.venta?.numeroFactura ? "Fact. " + m.venta.numeroFactura : ""].filter(Boolean).join(" · ") : "",
    monto: m.estatus === "vendido" ? mxn(m.venta?.importe ?? m.precioVenta) : m.estatus === "rentado" ? mxn(m.costoMes) : "",
  }));
  async function bajarEq(tipo: "pdf" | "xls") {
    if (!eqSel.length) return;
    setEqBusy(true);
    try {
      if (tipo === "pdf") await descargarReporteEquipos(filasEquipos(), eqSel);
      else await descargarEquiposExcel(filasEquipos(), eqSel);
    } finally { setEqBusy(false); }
  }
  const [repDesde, setRepDesde]         = useState(() => {
    const d = new Date(); d.setDate(1);
    return d.toISOString().split("T")[0];
  });
  const [repHasta, setRepHasta]         = useState(new Date().toISOString().split("T")[0]);
  const [repAsesor, setRepAsesor]       = useState("todos");
  const [reporteData, setReporteData]   = useState<{ equipos: Monta[]; totalEquipos: number; totalImporte: number; porAsesor: { nombre: string; cantidad: number; total: number }[] } | null>(null);
  const [loadingReporte, setLoadingReporte] = useState(false);

  const isElectrico = form.tipo === "electrico";
  const isGasDiesel = form.tipo === "gas" || form.tipo === "diesel";

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const [m, c, a] = await Promise.all([
        api.get("/montacargas"),
        api.get("/clientes"),
        api.get("/asesores").catch(() => ({ data: [] })),
      ]);
      setMontas(m.data);
      setClientes(c.data.filter((cl: any) => cl.estatus === "activo"));
      setAsesores(a.data);
    } catch {}
    finally { setLoading(false); }
  }

  function openNew() { setEditing(null); setForm(emptyForm); setModal(true); }

  function openEdit(m: Monta) {
    setEditing(m);
    setForm({
      numeroEconomico: m.numeroEconomico,
      marca: m.marca ?? "", modelo: m.modelo ?? "", serie: m.serie ?? "",
      capacidad: m.capacidad ?? "", tipo: m.tipo ?? "electrico",
      alturaColapsada: m.alturaColapsada ?? "", alturaLevante: m.alturaLevante ?? "",
      horquillas: m.horquillas ?? "", desplazadorLateral: m.desplazadorLateral ?? false,
      tipoLlantas: m.tipoLlantas ?? "",
      voltaje: m.voltaje ?? "", tipoBateria: m.tipoBateria ?? "",
      incluyeCargador: m.incluyeCargador ?? false,
      equipoSeguridad: {
        alarmaReversa: m.equipoSeguridad?.alarmaReversa ?? false,
        torretaAmbar:  m.equipoSeguridad?.torretaAmbar  ?? false,
        luces:         m.equipoSeguridad?.luces         ?? false,
        extintor:      m.equipoSeguridad?.extintor      ?? false,
      },
      horometroActual: m.horometroActual ?? 0,
      horasRestantesServicio: m.horasRestantesServicio ?? 0,
      estatus: m.estatus,
      costoDia:    m.costoDia    ?? 0,
      costoSemana: m.costoSemana ?? 0,
      costoMes:    m.costoMes    ?? 0,
      costoAnual:  m.costoAnual  ?? 0,
      precioVenta: m.precioVenta ?? 0,
      fechaUltimoMantenimiento: m.fechaUltimoMantenimiento ? m.fechaUltimoMantenimiento.split("T")[0] : "",
      proximoMantenimiento:     m.proximoMantenimiento     ? m.proximoMantenimiento.split("T")[0]     : "",
      fechaUltimoServicio:      m.fechaUltimoServicio      ? m.fechaUltimoServicio.split("T")[0]      : "",
      proximoServicio:          m.proximoServicio          ? m.proximoServicio.split("T")[0]          : "",
    });
    setModal(true);
  }

  function setF(field: string, val: any) { setForm((p: any) => ({ ...p, [field]: val })); }
  function setSeg(field: string, val: boolean) { setForm((p: any) => ({ ...p, equipoSeguridad: { ...p.equipoSeguridad, [field]: val } })); }

  async function save() {
    if (!form.numeroEconomico.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        const { data } = await api.put(`/montacargas/${editing._id}`, form);
        setMontas(prev => prev.map(m => m._id === editing._id ? data : m));
      } else {
        const { data } = await api.post("/montacargas", form);
        setMontas(prev => [data, ...prev]);
      }
      setModal(false);
    } catch {}
    finally { setSaving(false); }
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este montacargas?")) return;
    await api.delete(`/montacargas/${id}`);
    setMontas(prev => prev.filter(m => m._id !== id));
  }

  async function asignar() {
    if (!asignarModal || !clienteSel) return;
    const { data } = await api.post(`/montacargas/${asignarModal._id}/asignar`, { clienteId: clienteSel });
    setMontas(prev => prev.map(m => m._id === data._id ? data : m));
    setAsignarModal(null); setClienteSel("");
  }

  async function guardarRapido() {
    if (!formRapido.numeroEconomico.trim()) return;
    setSavingRapido(true);
    try {
      const { data } = await api.post("/montacargas", formRapido);
      setMontas(prev => [data, ...prev]);
      setModalRapido(false);
      setFormRapido({ numeroEconomico: "", marca: "", modelo: "", tipo: "electrico", estatus: "taller" });
    } catch (e: any) {
      if (e?.response?.data?.message) alert(e.response.data.message);
    }
    finally { setSavingRapido(false); }
  }

  async function abrirHistorial(m: Monta) {
    setHistorialModal(m);
    setLoadingHistorial(true);
    try {
      const { data } = await api.get(`/servicios/por-montacargas/${m._id}`);
      setHistorialServicios(data);
    } catch {
      setHistorialServicios([]);
    } finally {
      setLoadingHistorial(false);
    }
  }

  function abrirVenta(m: Monta) {
    setVentaModal(m);
    setModoEdicionVenta(false);
    setFormVenta({
      montoFacturado: m.precioVenta ? String(m.precioVenta) : "", montoEfectivo: "", numeroFactura: "",
      fecha: new Date().toISOString().split("T")[0],
      fechaPago: "",
      esClienteCatalogo: true, clienteId: "", clienteNombre: "",
      asesorId: "", notas: "",
    });
  }

  function abrirEditarVenta(m: Monta) {
    setVentaModal(m);
    setModoEdicionVenta(true);
    const esCatalogo = !!m.venta?.cliente?._id;
    setFormVenta({
      montoFacturado: m.venta?.montoFacturado ? String(m.venta.montoFacturado) : "",
      montoEfectivo:  m.venta?.montoEfectivo  ? String(m.venta.montoEfectivo)  : "",
      numeroFactura:  m.venta?.numeroFactura ?? "",
      fecha:     m.venta?.fecha     ? m.venta.fecha.split("T")[0]     : new Date().toISOString().split("T")[0],
      fechaPago: m.venta?.fechaPago ? m.venta.fechaPago.split("T")[0] : "",
      esClienteCatalogo: esCatalogo,
      clienteId: m.venta?.cliente?._id ?? "",
      clienteNombre: m.venta?.clienteNombre ?? "",
      asesorId: m.venta?.asesor?._id ?? "",
      notas: m.venta?.notas ?? "",
    });
  }

  // Vista previa del IVA/total — el backend vuelve a calcular esto como fuente de verdad
  const previewFacturado = Number(formVenta.montoFacturado) || 0;
  const previewEfectivo  = Number(formVenta.montoEfectivo) || 0;
  const previewIva       = previewFacturado * 0.16;
  const previewTotal     = previewFacturado + previewIva + previewEfectivo;

  async function confirmarVenta() {
    if (!ventaModal) return;
    const facturado = Number(formVenta.montoFacturado) || 0;
    const efectivo  = Number(formVenta.montoEfectivo) || 0;
    if (facturado <= 0 && efectivo <= 0) return;
    setSavingVenta(true);
    try {
      const payload: any = {
        montoFacturado: facturado,
        montoEfectivo: efectivo,
        numeroFactura: formVenta.numeroFactura.trim(),
        fecha: formVenta.fecha,
        fechaPago: formVenta.fechaPago || null,
        asesorId: formVenta.asesorId || null,
        notas: formVenta.notas,
      };
      if (formVenta.esClienteCatalogo) {
        payload.clienteId = formVenta.clienteId || null;
      } else {
        payload.clienteNombre = formVenta.clienteNombre.trim();
      }
      const { data } = modoEdicionVenta
        ? await api.put(`/montacargas/${ventaModal._id}/editar-venta`, payload)
        : await api.post(`/montacargas/${ventaModal._id}/vender`, payload);
      setMontas(prev => prev.map(m => m._id === data._id ? data : m));
      setVentaModal(null);
    } catch (e: any) {
      if (e?.response?.data?.message) alert(e.response.data.message);
    } finally {
      setSavingVenta(false);
    }
  }

  async function deshacerVenta(m: Monta) {
    if (!confirm(`¿Deshacer la venta de ${m.numeroEconomico}? Regresará a "Disponible".`)) return;
    try {
      const { data } = await api.post(`/montacargas/${m._id}/deshacer-venta`);
      setMontas(prev => prev.map(mm => mm._id === data._id ? data : mm));
    } catch (e: any) {
      if (e?.response?.data?.message) alert(e.response.data.message);
    }
  }

  async function generarReporte() {
    setLoadingReporte(true);
    try {
      const params: any = { desde: repDesde, hasta: repHasta };
      if (repAsesor !== "todos") params.asesorId = repAsesor;
      const { data } = await api.get("/montacargas/reporte-ventas", { params });
      setReporteData(data);
    } catch {
      setReporteData(null);
    } finally {
      setLoadingReporte(false);
    }
  }

  function abrirReporte() {
    setReporteModal(true);
    generarReporte();
  }

  function imprimirReporte() {
    if (!reporteData) return;
    const logoUrl = "https://res.cloudinary.com/dijxgoytw/image/upload/v1790702340/LOGO_OFI_zwzayb.png";
    const rows = reporteData.equipos.map(m => `<tr>
      <td>${m.numeroEconomico}</td>
      <td>${m.marca ?? ""} ${m.modelo ?? ""}</td>
      <td>${m.venta?.cliente?.nombre ?? m.venta?.clienteNombre ?? "—"}</td>
      <td>${m.venta?.asesor?.nombre ?? "—"}</td>
      <td>${fmt(m.venta?.fecha)}</td>
      <td>${m.venta?.numeroFactura || "—"}</td>
      <td style="text-align:right">$${(m.venta?.montoFacturado ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
      <td style="text-align:right">$${(m.venta?.ivaFacturado ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
      <td style="text-align:right">$${(m.venta?.montoEfectivo ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
      <td style="text-align:right;font-weight:700">$${(m.venta?.importe ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
    </tr>`).join("");

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Reporte de Equipos Vendidos</title>
<style>
  * { margin:0;padding:0;box-sizing:border-box; }
  body { font-family:Arial,sans-serif;font-size:9pt;color:#222;padding:20px; }
  .header { display:flex;align-items:center;gap:14px;border-bottom:2px solid #222;padding-bottom:12px;margin-bottom:16px; }
  .logo { width:55px;height:55px;object-fit:contain;background:#000;border-radius:6px; }
  h1 { font-size:13pt;font-weight:900; } p.sub { font-size:8.5pt;color:#555; }
  table { width:100%;border-collapse:collapse;font-size:8.5pt; }
  thead { background:#222;color:#fff; } thead th { padding:5px 8px;text-align:left; }
  tbody tr:nth-child(even) { background:#f5f5f5; } td { padding:4px 8px;border-bottom:1px solid #ddd; }
  .resumen { display:flex; gap:10px; margin-bottom:16px; }
  .box { border:1px solid #ddd;border-radius:4px;padding:10px 16px;text-align:center; }
  .box .val { font-size:16pt;font-weight:900; } .box .lbl { font-size:7.5pt;color:#666;text-transform:uppercase;margin-top:2px; }
  .print-btn { position:fixed;top:16px;right:16px;padding:10px 24px;background:#f59e0b;color:#000;border:none;border-radius:8px;font-size:11pt;font-weight:700;cursor:pointer; }
  @media print { .print-btn { display:none; } }
</style></head><body>
<button class="print-btn" onclick="window.print()">🖨️ Imprimir / PDF</button>
<div class="header">
  <img src="${logoUrl}" class="logo" alt="Pipsa" />
  <div>
    <h1>Reporte de Equipos Vendidos</h1>
    <p class="sub">Equipos Industriales y Montacargas de Guadalajara S de RL de CV</p>
    <p class="sub">Del ${fmt(repDesde)} al ${fmt(repHasta)}</p>
  </div>
</div>
<div class="resumen">
  <div class="box"><div class="val">${reporteData.totalEquipos}</div><div class="lbl">Equipos vendidos</div></div>
  <div class="box"><div class="val" style="color:#16a34a">$${reporteData.totalImporte.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</div><div class="lbl">Total vendido</div></div>
</div>
<table>
  <thead><tr><th>Equipo</th><th>Marca/Modelo</th><th>Cliente</th><th>Asesor</th><th>Fecha</th><th>Factura</th><th style="text-align:right">Facturado</th><th style="text-align:right">IVA</th><th style="text-align:right">Efectivo</th><th style="text-align:right">Total</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="10" style="text-align:center;color:#aaa">Sin ventas en este periodo</td></tr>'}</tbody>
</table>
</body></html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url  = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function fmt(date?: string) {
    if (!date) return "—";
    const [year, month, day] = date.split("T")[0].split("-");
    return new Date(+year, +month - 1, +day).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  }

  // ── Catálogo/inventario normal: excluye vendidos salvo que se pida el filtro "vendido" explícitamente ──
  const filtered = montas.filter(m => {
    const matchSearch =
      m.numeroEconomico.toLowerCase().includes(search.toLowerCase()) ||
      (m.marca ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (m.modelo ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (m.clienteActual?.nombre ?? "").toLowerCase().includes(search.toLowerCase());

    if (filtroEstatus === "todos") {
      // "Todos" en el listado normal NO incluye vendidos — para verlos hay que usar el filtro explícito
      return matchSearch && m.estatus !== "vendido";
    }
    const matchEstatus = m.estatus === filtroEstatus;
    return matchSearch && matchEstatus;
  });

  const totalActivos = montas.filter(m => m.estatus !== "vendido").length;
  const totalVendidos = montas.filter(m => m.estatus === "vendido").length;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Montacargas</h1>
          <p className="page-subtitle">{totalActivos} equipos en flota · {totalVendidos} vendidos</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => setEqModal(true)}>📋 Reporte de equipos</button>
          {canEdit && <button className="btn btn-secondary" onClick={abrirCapacidades}>🏋️ Capacidades</button>}
          {canVerReporte && (
            <button className="btn btn-secondary" onClick={abrirReporte}>📊 Reporte de ventas</button>
          )}
          {canEdit && (
            <>
              <button className="btn btn-secondary" onClick={() => setModalRapido(true)}>⚡ Alta rápida</button>
              <button className="btn btn-primary" onClick={openNew}>+ Nuevo equipo</button>
            </>
          )}
        </div>
      </div>

      <div className="page-content">
        <div className="stats-grid" style={{ gridTemplateColumns: "repeat(5, 1fr)" }}>
          {[
            { label: "Disponibles",   val: montas.filter(m => m.estatus === "disponible").length,   color: "var(--green)",      icon: "✅", key: "disponible" },
            { label: "Rentados",      val: montas.filter(m => m.estatus === "rentado").length,       color: "var(--blue)",       icon: "📦", key: "rentado" },
            { label: "En Taller",     val: montas.filter(m => m.estatus === "taller").length,        color: "var(--accent)",     icon: "🔧", key: "taller" },
            { label: "Mantenimiento", val: montas.filter(m => m.estatus === "mantenimiento").length, color: "var(--red)",        icon: "⚙️", key: "mantenimiento" },
            { label: "Vendidos",      val: totalVendidos,                                            color: "var(--text-muted)", icon: "💰", key: "vendido" },
          ].map(s => (
            <div key={s.label} className="stat-card" style={{ cursor: "pointer" }} onClick={() => setFiltro(s.key)}>
              <span className="stat-card-icon">{s.icon}</span>
              <p className="stat-card-value" style={{ color: s.color }}>{s.val}</p>
              <p className="stat-card-label">{s.label}</p>
              <div className="stat-card-accent" style={{ background: s.color }} />
            </div>
          ))}
        </div>

        <div className="table-card" style={{ overflowX: "auto" }}>
          <div className="table-card-header">
            <p className="table-card-title">{filtroEstatus === "vendido" ? "Equipos vendidos" : "Flota completa"}</p>
            <div className="table-toolbar">
              <input className="search-input" placeholder="🔍 Buscar..." value={search} onChange={e => setSearch(e.target.value)} />
              <select className="form-select" style={{ width: "auto", padding: "8px 14px" }} value={filtroEstatus} onChange={e => setFiltro(e.target.value)}>
                <option value="todos">Todos (activos)</option>
                <option value="disponible">Disponible</option>
                <option value="rentado">Rentado</option>
                <option value="taller">Taller</option>
                <option value="mantenimiento">Mantenimiento</option>
                <option value="vendido">💰 Vendidos</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="loading-state"><div className="spinner" /></div>
          ) : filtered.length === 0 ? (
            <div className="empty-state"><span className="empty-icon">🏗️</span><p>Sin equipos{search ? " con ese filtro" : " registrados"}</p></div>
          ) : (
            <table>
              <thead>
                {filtroEstatus === "vendido" ? (
                  <tr>
                    <th>#</th><th>Marca / Modelo</th><th>Cliente</th><th>Asesor</th>
                    <th>Fecha venta</th><th>Importe</th><th></th>
                  </tr>
                ) : (
                  <tr>
                    <th>#</th><th>Marca / Modelo</th><th>Tipo</th><th>Capacidad</th>
                    <th>Horómetro</th><th>Prox. Mant.</th><th>Estatus</th><th>Cliente</th>
                    <th>Costo/mes</th><th>P. Venta</th><th></th>
                  </tr>
                )}
              </thead>
              <tbody>
                {filtered.map(m => filtroEstatus === "vendido" ? (
                  <tr key={m._id}>
                    <td style={{ fontFamily: "var(--font-head)", fontWeight: 700 }}>{m.numeroEconomico}</td>
                    <td><span style={{ fontWeight: 600 }}>{m.marca}</span>{m.modelo && <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}> {m.modelo}</span>}</td>
                    <td>{m.venta?.cliente?.nombre ?? m.venta?.clienteNombre ?? <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                    <td>{m.venta?.asesor?.nombre ?? <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                    <td>{fmt(m.venta?.fecha)}</td>
                    <td style={{ fontWeight: 700, color: "var(--green)" }}>
                      ${(m.venta?.importe ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}
                      {(m.venta?.montoFacturado ?? 0) > 0 && (m.venta?.montoEfectivo ?? 0) > 0 && (
                        <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", fontWeight: 400 }}>
                          Fact. ${(m.venta!.montoFacturado ?? 0).toLocaleString("es-MX")} + Efvo. ${(m.venta!.montoEfectivo ?? 0).toLocaleString("es-MX")}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => setDetalleModal(m)}>👁️</button>
                        {canEditarVenta && (
                          <button className="btn btn-secondary btn-sm" onClick={() => abrirEditarVenta(m)} title="Editar venta">✏️</button>
                        )}
                        {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => deshacerVenta(m)} title="Deshacer venta">↩️</button>}
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={m._id}>
                    <td style={{ fontFamily: "var(--font-head)", fontWeight: 700 }}>{m.numeroEconomico}</td>
                    <td>
                      <span style={{ fontWeight: 600 }}>{m.marca}</span>
                      {m.modelo && <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}> {m.modelo}</span>}
                    </td>
                    <td><span className={`badge ${TIPO_BADGE[m.tipo ?? ""] ?? "badge-gray"}`}>{m.tipo ?? "—"}</span></td>
                    <td>{m.capacidad || "—"}</td>
                    <td>{m.horometroActual ?? 0} hr</td>
                    <td style={{ color: m.proximoMantenimiento && new Date(m.proximoMantenimiento) < new Date() ? "var(--red)" : "var(--text)" }}>
                      {fmt(m.proximoMantenimiento)}
                    </td>
                    <td><span className={`badge ${ESTATUS_BADGE[m.estatus]}`}>{m.estatus}</span></td>
                    <td>{m.clienteActual?.nombre ?? <span style={{ color: "var(--text-muted)" }}>—</span>}</td>
                    <td>{m.costoMes ? `$${m.costoMes.toLocaleString()}` : "—"}</td>
                    <td>{m.precioVenta ? `$${m.precioVenta.toLocaleString()}` : "—"}</td>
                    <td>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button className="btn btn-secondary btn-sm" onClick={() => setDetalleModal(m)}>👁️</button>
                        {canVerHistorial && (
                          <button className="btn btn-secondary btn-sm" onClick={() => abrirHistorial(m)} title="Historial de servicios">📋</button>
                        )}
                        {canEdit && <button className="btn btn-secondary btn-sm" onClick={() => openEdit(m)}>✏️</button>}
                        {canEdit && m.estatus === "disponible" && (
                          <button className="btn btn-primary btn-sm" onClick={() => { setAsignarModal(m); setClienteSel(""); }}>Asignar</button>
                        )}
                        {canEdit && m.estatus !== "vendido" && (
                          <button className="btn btn-secondary btn-sm" style={{ color: "var(--green)", borderColor: "rgba(34,197,94,0.3)" }}
                            onClick={() => abrirVenta(m)} title="Marcar como vendido">💰 Vender</button>
                        )}
                        {canEdit && <button className="btn btn-danger btn-sm" onClick={() => remove(m._id)}>🗑️</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Modal nuevo / editar ── */}
      {modal && canEdit && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModal(false); }}>
          <div className="modal" style={{ maxWidth: 700 }}>
            <button className="modal-close" onClick={() => setModal(false)}>✕</button>
            <h2 className="modal-title">{editing ? "Editar equipo" : "Nuevo montacargas"}</h2>

            <SectionLabel text="Datos generales" />
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">No. Económico *</label>
                <input className="form-input" value={form.numeroEconomico} onChange={e => setF("numeroEconomico", e.target.value)} placeholder="#01" />
              </div>
              <div className="form-group">
                <label className="form-label">Marca</label>
                <input className="form-input" value={form.marca} onChange={e => setF("marca", e.target.value)} placeholder="Crown, Yale, Hyster..." />
              </div>
              <div className="form-group">
                <label className="form-label">Modelo</label>
                <input className="form-input" value={form.modelo} onChange={e => setF("modelo", e.target.value)} placeholder="GLP050, RC5500..." />
              </div>
              <div className="form-group">
                <label className="form-label">Serie</label>
                <input className="form-input" value={form.serie} onChange={e => setF("serie", e.target.value)} placeholder="1A268108" />
              </div>
              <div className="form-group">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={form.tipo} onChange={e => setF("tipo", e.target.value)}>
                  <option value="electrico">Eléctrico</option>
                  <option value="gas">Gas LP</option>
                  <option value="diesel">Diésel</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Capacidad de carga</label>
                <input className="form-input" value={form.capacidad} onChange={e => setF("capacidad", e.target.value)} placeholder="5000 lbs, 2.2 tn..." />
              </div>
              <div className="form-group">
                <label className="form-label">Altura de levante</label>
                <input className="form-input" value={form.alturaLevante} onChange={e => setF("alturaLevante", e.target.value)} placeholder="4.80 mts" />
              </div>
              <div className="form-group">
                <label className="form-label">Tipo de llantas</label>
                <input className="form-input" value={form.tipoLlantas} onChange={e => setF("tipoLlantas", e.target.value)} placeholder="Sólida, Pneumática..." />
              </div>
              <div className="form-group">
                <label className="form-label">Estatus</label>
                <select className="form-select" value={form.estatus} onChange={e => setF("estatus", e.target.value)}>
                  <option value="disponible">Disponible</option>
                  <option value="rentado">Rentado</option>
                  <option value="taller">Taller</option>
                  <option value="mantenimiento">Mantenimiento</option>
                  <option value="vendido" disabled>Vendido (usa el botón "Vender" en la tabla)</option>
                </select>
              </div>
            </div>

            {isElectrico && (
              <>
                <SectionLabel text="Eléctrico" />
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Voltaje</label>
                    <input className="form-input" value={form.voltaje} onChange={e => setF("voltaje", e.target.value)} placeholder="36v, 48v..." />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Tipo de batería</label>
                    <input className="form-input" value={form.tipoBateria} onChange={e => setF("tipoBateria", e.target.value)} placeholder="Ácido plomo, Litio..." />
                  </div>
                  <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                    <Toggle label="Incluye cargador" checked={form.incluyeCargador} onChange={v => setF("incluyeCargador", v)} />
                  </div>
                </div>
              </>
            )}

            {isGasDiesel && (
              <>
                <SectionLabel text="Gas / Diésel" />
                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Altura contraído</label>
                    <input className="form-input" value={form.alturaColapsada} onChange={e => setF("alturaColapsada", e.target.value)} placeholder="2.30 mts" />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Horquillas</label>
                    <input className="form-input" value={form.horquillas} onChange={e => setF("horquillas", e.target.value)} placeholder='42" (1.06 mts)' />
                  </div>
                  <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                    <Toggle label="Desplazador lateral de horquillas" checked={form.desplazadorLateral} onChange={v => setF("desplazadorLateral", v)} />
                  </div>
                </div>
              </>
            )}

            <SectionLabel text="Equipo de seguridad" />
            <div className="form-grid">
              <Toggle label="Alarma de reversa"  checked={form.equipoSeguridad.alarmaReversa} onChange={v => setSeg("alarmaReversa", v)} />
              <Toggle label="Torreta ámbar"       checked={form.equipoSeguridad.torretaAmbar}  onChange={v => setSeg("torretaAmbar",  v)} />
              <Toggle label="Luces"               checked={form.equipoSeguridad.luces}         onChange={v => setSeg("luces",         v)} />
              <Toggle label="Extintor"            checked={form.equipoSeguridad.extintor}      onChange={v => setSeg("extintor",      v)} />
            </div>

            <SectionLabel text="Horómetro y mantenimiento" />
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Horómetro actual</label>
                <input className="form-input" type="number" value={form.horometroActual} onChange={e => setF("horometroActual", +e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Horas restantes para servicio</label>
                <input className="form-input" type="number" value={form.horasRestantesServicio} onChange={e => setF("horasRestantesServicio", +e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Último mantenimiento</label>
                <input className="form-input" type="date" value={form.fechaUltimoMantenimiento} onChange={e => setF("fechaUltimoMantenimiento", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Próximo mantenimiento</label>
                <input className="form-input" type="date" value={form.proximoMantenimiento} onChange={e => setF("proximoMantenimiento", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Último servicio</label>
                <input className="form-input" type="date" value={form.fechaUltimoServicio} onChange={e => setF("fechaUltimoServicio", e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Próximo servicio</label>
                <input className="form-input" type="date" value={form.proximoServicio} onChange={e => setF("proximoServicio", e.target.value)} />
              </div>
            </div>

            <SectionLabel text="Costos de renta" />
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Costo por día ($)</label>
                <input className="form-input" type="number" value={form.costoDia} onChange={e => setF("costoDia", +e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Costo por semana ($)</label>
                <input className="form-input" type="number" value={form.costoSemana} onChange={e => setF("costoSemana", +e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Costo por mes ($)</label>
                <input className="form-input" type="number" value={form.costoMes} onChange={e => setF("costoMes", +e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Costo anual ($)</label>
                <input className="form-input" type="number" value={form.costoAnual} onChange={e => setF("costoAnual", +e.target.value)} />
              </div>
            </div>

            <SectionLabel text="Precio de venta" />
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Precio de venta ($)</label>
                <input className="form-input" type="number" value={form.precioVenta} onChange={e => setF("precioVenta", +e.target.value)} />
              </div>
            </div>

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Guardando..." : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal marcar como vendido ── */}
      {ventaModal && (canEdit || canEditarVenta) && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setVentaModal(null); }}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <button className="modal-close" onClick={() => setVentaModal(null)}>✕</button>
            <h2 className="modal-title">{modoEdicionVenta ? "✏️ Editar venta" : "💰 Marcar como vendido"}</h2>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: 14 }}>
              <strong style={{ color: "var(--text)" }}>{ventaModal.numeroEconomico}</strong> — {ventaModal.marca} {ventaModal.modelo}
            </p>
            {!modoEdicionVenta && (
              <div style={{ padding: "10px 14px", background: "rgba(239,68,68,0.06)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "var(--radius-sm)", fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: 14 }}>
                ⚠️ Al confirmar, este equipo saldrá del catálogo de disponibles y solo aparecerá en el filtro "Vendidos".
              </div>
            )}
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Monto facturado ($, sin IVA)</label>
                <input className="form-input" type="number" min={0} value={formVenta.montoFacturado}
                  onChange={e => setFormVenta(p => ({ ...p, montoFacturado: e.target.value }))} placeholder="Ej. 150000" autoFocus />
              </div>
              <div className="form-group">
                <label className="form-label">Monto en efectivo / sin factura ($)</label>
                <input className="form-input" type="number" min={0} value={formVenta.montoEfectivo}
                  onChange={e => setFormVenta(p => ({ ...p, montoEfectivo: e.target.value }))} placeholder="Ej. 20000" />
              </div>
              {(previewFacturado > 0 || previewEfectivo > 0) && (
                <div className="form-group span-2" style={{ margin: 0 }}>
                  <div style={{ background: "var(--surface2)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "12px 14px", display: "flex", flexDirection: "column", gap: 4 }}>
                    {previewFacturado > 0 && (
                      <>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                          <span>Facturado (subtotal)</span><span>${previewFacturado.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                          <span>IVA (16%)</span><span>${previewIva.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</span>
                        </div>
                      </>
                    )}
                    {previewEfectivo > 0 && (
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", color: "var(--text-muted)" }}>
                        <span>Efectivo / sin factura</span><span>${previewEfectivo.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</span>
                      </div>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.95rem", fontWeight: 700, color: "var(--green)", borderTop: "1px solid var(--border)", marginTop: 4, paddingTop: 6 }}>
                      <span>Total de la venta</span><span>${previewTotal.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
              )}
              {previewFacturado > 0 && (
                <div className="form-group span-2">
                  <label className="form-label">No. de factura</label>
                  <input className="form-input" value={formVenta.numeroFactura}
                    onChange={e => setFormVenta(p => ({ ...p, numeroFactura: e.target.value }))}
                    placeholder="Ej. A-1234 (si son varias, sepáralas con coma)" />
                </div>
              )}
              <div className="form-group span-2">
                <label className="form-label">Fecha de venta *</label>
                <input className="form-input" type="date" value={formVenta.fecha}
                  onChange={e => setFormVenta(p => ({ ...p, fecha: e.target.value }))} />
              </div>
              <div className="form-group span-2">
                <label className="form-label">
                  Fecha de pago del cliente
                  <span style={{ fontSize: "0.72rem", color: "var(--text-muted)", fontWeight: 400, marginLeft: 6 }}>
                    (opcional — desde aquí se calcula la comisión)
                  </span>
                </label>
                <input className="form-input" type="date" value={formVenta.fechaPago}
                  onChange={e => setFormVenta(p => ({ ...p, fechaPago: e.target.value }))} />
                {formVenta.fechaPago && formVenta.fecha && (() => {
                  const dias = Math.round(
                    (new Date(formVenta.fechaPago).getTime() - new Date(formVenta.fecha).getTime())
                    / (1000 * 60 * 60 * 24)
                  );
                  const pct  = dias <= 30 ? 3.0 : dias <= 60 ? 2.0 : dias <= 90 ? 1.0 : 0.0;
                  const base = (Number(formVenta.montoFacturado) || 0) * 1.16
                             + (Number(formVenta.montoEfectivo)  || 0);
                  const monto = Math.round(base * (pct / 100) * 100) / 100;
                  return (
                    <div style={{
                      marginTop: 6, padding: "8px 12px",
                      background: pct > 0 ? "rgba(34,197,94,0.06)" : "rgba(239,68,68,0.06)",
                      border: `1px solid ${pct > 0 ? "rgba(34,197,94,0.2)" : "rgba(239,68,68,0.2)"}`,
                      borderRadius: "var(--radius-sm)", fontSize: "0.78rem", lineHeight: 1.6,
                    }}>
                      <strong>{dias} días de cobro</strong>
                      {" → "}
                      <strong style={{ color: pct > 0 ? "var(--green)" : "var(--red)" }}>
                        {pct}% de comisión
                      </strong>
                      {pct > 0 && base > 0 && (
                        <span style={{ color: "var(--text-muted)", marginLeft: 6 }}>
                          ≈ ${monto.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      )}
                      {pct === 0 && (
                        <span style={{ color: "var(--red)", marginLeft: 6 }}>
                          requiere autorización de Dirección
                        </span>
                      )}
                      <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: 2 }}>
                        ⚠ El % final depende también del margen bruto. Consulta la política de comisiones.
                      </div>
                    </div>
                  );
                })()}
              </div>
              <div className="form-group span-2" style={{ margin: 0 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: 10 }}>
                  <input type="checkbox" checked={formVenta.esClienteCatalogo}
                    onChange={e => setFormVenta(p => ({ ...p, esClienteCatalogo: e.target.checked }))}
                    style={{ width: 16, height: 16, accentColor: "var(--accent)" }} />
                  <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>Cliente del catálogo</span>
                </label>
                {formVenta.esClienteCatalogo ? (
                  <select className="form-select" value={formVenta.clienteId} onChange={e => setFormVenta(p => ({ ...p, clienteId: e.target.value }))}>
                    <option value="">Sin cliente / no especificado</option>
                    {clientes.map(c => <option key={c._id} value={c._id}>{c.nombre}</option>)}
                  </select>
                ) : (
                  <input className="form-input" value={formVenta.clienteNombre}
                    onChange={e => setFormVenta(p => ({ ...p, clienteNombre: e.target.value }))}
                    placeholder="Nombre del comprador" />
                )}
              </div>
              <div className="form-group span-2">
                <label className="form-label">Asesor que realizó la venta</label>
                <select className="form-select" value={formVenta.asesorId} onChange={e => setFormVenta(p => ({ ...p, asesorId: e.target.value }))}>
                  <option value="">Sin asesor</option>
                  {asesores.map(a => <option key={a._id} value={a._id}>{a.nombre}</option>)}
                </select>
              </div>
              <div className="form-group span-2">
                <label className="form-label">Notas (opcional)</label>
                <textarea className="form-textarea" rows={2} value={formVenta.notas}
                  onChange={e => setFormVenta(p => ({ ...p, notas: e.target.value }))}
                  placeholder="Ej. Pago de contado, incluye traslado" />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setVentaModal(null)}>Cancelar</button>
              <button className="btn btn-primary" onClick={confirmarVenta}
                disabled={savingVenta || (previewFacturado <= 0 && previewEfectivo <= 0)}
                style={{ background: "var(--green)", color: "#fff" }}>
                {savingVenta ? "Guardando..." : modoEdicionVenta ? "✅ Guardar cambios" : "✅ Confirmar venta"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal capacidades masivas ── */}
      {capModal && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 720, width: "94vw", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
            <button className="modal-close" onClick={() => setCapModal(false)}>✕</button>
            <h2 className="modal-title">🏋️ Capacidad de los equipos</h2>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10, flexWrap: "wrap" }}>
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, cursor: "pointer" }}>
                <input type="checkbox" checked={capSoloFalta} onChange={e => setCapSoloFalta(e.target.checked)} /> Solo los que no tienen capacidad
              </label>
              <span style={{ marginLeft: "auto", fontSize: 12, opacity: .7 }}>
                {montas.filter(m => !(capVals[m._id] ?? "").trim()).length} sin capacidad
              </span>
            </div>
            <div style={{ overflowY: "auto", flex: 1, display: "flex", flexDirection: "column", gap: 8, paddingRight: 4 }}>
              {[...montas]
                .filter(m => !capSoloFalta || !(m.capacidad || "").trim())
                .sort((a, b) => a.numeroEconomico.localeCompare(b.numeroEconomico, "es", { numeric: true }))
                .map(m => (
                  <div key={m._id} style={{ display: "grid", gridTemplateColumns: "110px 1fr", gap: 10, alignItems: "center", padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(148,163,184,.3)" }}>
                    <div>
                      <div style={{ fontWeight: 800 }}>{m.numeroEconomico}</div>
                      <div style={{ fontSize: 11, opacity: .65 }}>{[m.marca, m.modelo].filter(Boolean).join(" ") || "—"}</div>
                    </div>
                    <div>
                      <input className="form-input" value={capVals[m._id] ?? ""} placeholder="Ej. 5000 lbs"
                        onChange={e => setCapVals(v => ({ ...v, [m._id]: e.target.value }))} />
                      <div style={{ display: "flex", gap: 5, marginTop: 6, flexWrap: "wrap" }}>
                        {CAP_RAPIDAS.map(c => (
                          <button key={c} type="button" onClick={() => setCapVals(v => ({ ...v, [m._id]: c }))}
                            style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, cursor: "pointer", border: "1px solid rgba(148,163,184,.5)", background: capVals[m._id] === c ? "rgba(245,158,11,.25)" : "transparent", color: "inherit" }}>{c}</button>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              {!montas.filter(m => !capSoloFalta || !(m.capacidad || "").trim()).length && (
                <p style={{ textAlign: "center", opacity: .6, padding: 20 }}>Todos los equipos ya tienen capacidad 🎉</p>
              )}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
              <button className="btn btn-secondary" onClick={() => setCapModal(false)}>Cancelar</button>
              <button className="btn btn-primary" disabled={capSaving} onClick={guardarCapacidades}>{capSaving ? "Guardando…" : "Guardar capacidades"}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal reporte de equipos ── */}
      {eqModal && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setEqModal(false); }}>
          <div className="modal" style={{ maxWidth: 560, width: "94vw" }}>
            <button className="modal-close" onClick={() => setEqModal(false)}>✕</button>
            <h2 className="modal-title">📋 Reporte de equipos</h2>
            <p style={{ color: "var(--text-muted, #64748b)", fontSize: 13, marginBottom: 14 }}>Elige qué equipos incluir y descarga el reporte.</p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {SECCIONES.map(sec => {
                const n = montas.filter(m => m.estatus === sec.k).length;
                const on = eqSel.includes(sec.k);
                return (
                  <button key={sec.k} type="button"
                    onClick={() => setEqSel(v => on ? v.filter(x => x !== sec.k) : [...v, sec.k])}
                    style={{ textAlign: "left", cursor: "pointer", padding: "12px 14px", borderRadius: 12, border: `2px solid ${on ? sec.color : "rgba(148,163,184,.4)"}`, background: on ? sec.color + "18" : "transparent", color: "inherit", opacity: on ? 1 : .55 }}>
                    <div style={{ fontSize: 24, fontWeight: 800, color: sec.color, lineHeight: 1.1 }}>{n}</div>
                    <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>{on ? "✓ " : ""}{sec.titulo}</div>
                  </button>
                );
              })}
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 18, justifyContent: "flex-end", flexWrap: "wrap" }}>
              <button className="btn btn-secondary" disabled={!eqSel.length || eqBusy} onClick={() => bajarEq("xls")}>⬇ Descargar Excel</button>
              <button className="btn btn-primary" disabled={!eqSel.length || eqBusy} onClick={() => bajarEq("pdf")}>{eqBusy ? "Generando…" : "⬇ Descargar PDF"}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal reporte de ventas ── */}
      {reporteModal && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setReporteModal(false); }}>
          <div className="modal" style={{ maxWidth: 820, width: "94vw" }}>
            <button className="modal-close" onClick={() => setReporteModal(false)}>✕</button>
            <h2 className="modal-title">📊 Reporte de equipos vendidos</h2>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 16 }}>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Desde</label>
                <input className="form-input" type="date" value={repDesde} onChange={e => setRepDesde(e.target.value)} />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Hasta</label>
                <input className="form-input" type="date" value={repHasta} onChange={e => setRepHasta(e.target.value)} />
              </div>
              <div className="form-group" style={{ margin: 0 }}>
                <label className="form-label">Asesor</label>
                <select className="form-select" value={repAsesor} onChange={e => setRepAsesor(e.target.value)}>
                  <option value="todos">Todos</option>
                  {asesores.map(a => <option key={a._id} value={a._id}>{a.nombre}</option>)}
                </select>
              </div>
              <button className="btn btn-primary" onClick={generarReporte} disabled={loadingReporte}>
                {loadingReporte ? "Buscando..." : "🔍 Buscar"}
              </button>
              {reporteData && (
                <button className="btn btn-secondary" onClick={imprimirReporte}>🖨️ Imprimir / PDF</button>
              )}
            </div>

            {loadingReporte ? (
              <div className="loading-state"><div className="spinner" /></div>
            ) : !reporteData ? (
              <div className="empty-state"><span className="empty-icon">📊</span><p>Selecciona un rango y busca</p></div>
            ) : (
              <>
                <div className="stats-grid" style={{ gridTemplateColumns: "repeat(2, 1fr)", marginBottom: 16 }}>
                  <div className="stat-card">
                    <span className="stat-card-icon">🏗️</span>
                    <p className="stat-card-value" style={{ color: "var(--blue)" }}>{reporteData.totalEquipos}</p>
                    <p className="stat-card-label">Equipos vendidos</p>
                  </div>
                  <div className="stat-card">
                    <span className="stat-card-icon">💰</span>
                    <p className="stat-card-value" style={{ color: "var(--green)" }}>${reporteData.totalImporte.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</p>
                    <p className="stat-card-label">Total vendido</p>
                  </div>
                </div>

                {reporteData.porAsesor.length > 0 && (
                  <div style={{ marginBottom: 16 }}>
                    <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", fontWeight: 700, textTransform: "uppercase", marginBottom: 8 }}>Por asesor</p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      {reporteData.porAsesor.map((g, i) => (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", background: "var(--surface2)", borderRadius: "var(--radius-sm)", border: "1px solid var(--border)", fontSize: "0.85rem" }}>
                          <span style={{ fontWeight: 600 }}>{g.nombre} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>· {g.cantidad} equipo{g.cantidad !== 1 ? "s" : ""}</span></span>
                          <span style={{ fontWeight: 700, color: "var(--green)" }}>${g.total.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ overflowX: "auto" }}>
                  <table style={{ fontSize: "0.82rem" }}>
                    <thead>
                      <tr><th>Equipo</th><th>Marca/Modelo</th><th>Cliente</th><th>Asesor</th><th>Fecha</th><th>Factura</th><th style={{ textAlign: "right" }}>Facturado</th><th style={{ textAlign: "right" }}>IVA</th><th style={{ textAlign: "right" }}>Efectivo</th><th style={{ textAlign: "right" }}>Total</th></tr>
                    </thead>
                    <tbody>
                      {reporteData.equipos.length === 0 ? (
                        <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-muted)", padding: 20 }}>Sin ventas en este periodo</td></tr>
                      ) : reporteData.equipos.map(m => (
                        <tr key={m._id}>
                          <td style={{ fontWeight: 700 }}>{m.numeroEconomico}</td>
                          <td>{m.marca} {m.modelo}</td>
                          <td>{m.venta?.cliente?.nombre ?? m.venta?.clienteNombre ?? "—"}</td>
                          <td>{m.venta?.asesor?.nombre ?? "—"}</td>
                          <td>{fmt(m.venta?.fecha)}</td>
                          <td style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{m.venta?.numeroFactura || "—"}</td>
                          <td style={{ textAlign: "right" }}>${(m.venta?.montoFacturado ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
                          <td style={{ textAlign: "right" }}>${(m.venta?.ivaFacturado ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
                          <td style={{ textAlign: "right" }}>${(m.venta?.montoEfectivo ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
                          <td style={{ textAlign: "right", fontWeight: 700, color: "var(--green)" }}>${(m.venta?.importe ?? 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setReporteModal(false)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal detalle ── */}
      {detalleModal && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setDetalleModal(null); }}>
          <div className="modal" style={{ maxWidth: 560 }}>
            <button className="modal-close" onClick={() => setDetalleModal(null)}>✕</button>
            <h2 className="modal-title">{detalleModal.numeroEconomico} — {detalleModal.marca} {detalleModal.modelo}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 24px" }}>
              {[
                { label: "Serie",               val: detalleModal.serie },
                { label: "Tipo",                val: detalleModal.tipo },
                { label: "Capacidad",           val: detalleModal.capacidad },
                { label: "Altura levante",      val: detalleModal.alturaLevante },
                { label: "Altura contraído",    val: detalleModal.alturaColapsada },
                { label: "Horquillas",          val: detalleModal.horquillas },
                { label: "Desplazador lat.",    val: detalleModal.desplazadorLateral ? "Sí" : null },
                { label: "Tipo de llantas",     val: detalleModal.tipoLlantas },
                { label: "Voltaje",             val: detalleModal.voltaje },
                { label: "Tipo batería",        val: detalleModal.tipoBateria },
                { label: "Incluye cargador",    val: detalleModal.incluyeCargador ? "Sí" : null },
                { label: "Alarma reversa",      val: detalleModal.equipoSeguridad?.alarmaReversa ? "✅" : null },
                { label: "Torreta ámbar",       val: detalleModal.equipoSeguridad?.torretaAmbar  ? "✅" : null },
                { label: "Luces",               val: detalleModal.equipoSeguridad?.luces         ? "✅" : null },
                { label: "Extintor",            val: detalleModal.equipoSeguridad?.extintor      ? "✅" : null },
                { label: "Horómetro",           val: detalleModal.horometroActual ? `${detalleModal.horometroActual} hr` : null },
                { label: "Horas restantes",     val: detalleModal.horasRestantesServicio ? `${detalleModal.horasRestantesServicio} hr` : null },
                { label: "Últ. mantenimiento",  val: fmt(detalleModal.fechaUltimoMantenimiento) },
                { label: "Próx. mantenimiento", val: fmt(detalleModal.proximoMantenimiento) },
                { label: "Últ. servicio",       val: fmt(detalleModal.fechaUltimoServicio) },
                { label: "Próx. servicio",      val: fmt(detalleModal.proximoServicio) },
                { label: "Costo día",           val: detalleModal.costoDia    ? `$${detalleModal.costoDia.toLocaleString()}`    : null },
                { label: "Costo semana",        val: detalleModal.costoSemana ? `$${detalleModal.costoSemana.toLocaleString()}` : null },
                { label: "Costo mes",           val: detalleModal.costoMes    ? `$${detalleModal.costoMes.toLocaleString()}`    : null },
                { label: "Costo anual",         val: detalleModal.costoAnual  ? `$${detalleModal.costoAnual.toLocaleString()}`  : null },
                { label: "Precio venta",        val: detalleModal.precioVenta ? `$${detalleModal.precioVenta.toLocaleString()}` : null },
                { label: "Cliente actual",      val: detalleModal.clienteActual?.nombre },
                ...(detalleModal.estatus === "vendido" ? [
                  { label: "🏷️ Vendido a",       val: detalleModal.venta?.cliente?.nombre ?? detalleModal.venta?.clienteNombre },
                  { label: "🏷️ Fecha de venta",  val: fmt(detalleModal.venta?.fecha) },
                  { label: "🏷️ Facturado (subtotal)", val: (detalleModal.venta?.montoFacturado ?? 0) > 0 ? `$${detalleModal.venta!.montoFacturado!.toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : null },
                  { label: "🏷️ No. de factura",  val: detalleModal.venta?.numeroFactura },
                  { label: "🏷️ IVA (16%)",       val: (detalleModal.venta?.ivaFacturado ?? 0) > 0 ? `$${detalleModal.venta!.ivaFacturado!.toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : null },
                  { label: "🏷️ Efectivo / sin factura", val: (detalleModal.venta?.montoEfectivo ?? 0) > 0 ? `$${detalleModal.venta!.montoEfectivo!.toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : null },
                  { label: "🏷️ Total de la venta", val: detalleModal.venta?.importe ? `$${detalleModal.venta.importe.toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : null },
                  { label: "🏷️ Asesor",          val: detalleModal.venta?.asesor?.nombre },
                  { label: "🏷️ Notas de venta",  val: detalleModal.venta?.notas },
                  { label: "💳 Fecha de pago",    val: detalleModal.venta?.fechaPago ? fmt(detalleModal.venta.fechaPago) : null },
                ] : []),
              ].map(item => item.val ? (
                <div key={item.label}>
                  <p style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>{item.label}</p>
                  <p style={{ fontSize: "0.9rem", color: "var(--text)", margin: "2px 0 0", fontWeight: 500 }}>{item.val}</p>
                </div>
              ) : null)}
            </div>
            <div className="modal-footer">
              {canEdit && detalleModal.estatus !== "vendido" && (
                <button className="btn btn-primary" onClick={() => { setDetalleModal(null); openEdit(detalleModal); }}>✏️ Editar</button>
              )}
              {canEditarVenta && detalleModal.estatus === "vendido" && (
                <button className="btn btn-primary" onClick={() => { setDetalleModal(null); abrirEditarVenta(detalleModal); }}>✏️ Editar venta</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Modal historial de servicios ── */}
      {historialModal && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setHistorialModal(null); }}>
          <div className="modal" style={{ maxWidth: 640 }}>
            <button className="modal-close" onClick={() => setHistorialModal(null)}>✕</button>
            <h2 className="modal-title">
              📋 Historial — {historialModal.numeroEconomico} <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>{historialModal.marca} {historialModal.modelo}</span>
            </h2>
            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: 16 }}>
              {historialServicios.length} servicio{historialServicios.length !== 1 ? "s" : ""} registrado{historialServicios.length !== 1 ? "s" : ""}
            </p>

            {loadingHistorial ? (
              <div className="loading-state"><div className="spinner" /></div>
            ) : historialServicios.length === 0 ? (
              <div className="empty-state"><span className="empty-icon">🔧</span><p>Sin servicios registrados para este equipo</p></div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 480, overflowY: "auto" }}>
                {historialServicios.map(s => (
                  <div key={s._id} style={{
                    background: "var(--surface2)", border: "1px solid var(--border)",
                    borderRadius: "var(--radius-sm)", padding: "12px 14px",
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                      <span style={{ fontFamily: "var(--font-head)", fontWeight: 700, color: "var(--accent)" }}>{s.folio}</span>
                      <span style={{
                        fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase",
                        color: s.estatus === "cerrado" ? "var(--green)" : s.estatus === "en_proceso" ? "var(--blue)" : s.estatus === "pausado" ? "var(--text-muted)" : "var(--red)",
                      }}>
                        {s.estatus === "en_proceso" ? "en proceso" : s.estatus}
                      </span>
                    </div>
                    <div style={{ display: "flex", gap: 16, fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: 6, flexWrap: "wrap" }}>
                      <span>📅 {fmt(s.fechaReporte)}</span>
                      {s.tipoServicio && <span>🔧 {s.tipoServicio.nombre}</span>}
                      {s.tecnicoAsignado && <span>👷 {s.tecnicoAsignado.nombre}</span>}
                      {s.cliente && <span>🏢 {s.cliente.nombre}</span>}
                    </div>
                    {s.problema && (
                      <p style={{ fontSize: "0.82rem", color: "var(--text)", margin: "6px 0 0" }}>{s.problema}</p>
                    )}
                    {s.notasCierre && (
                      <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: "6px 0 0", fontStyle: "italic" }}>✅ {s.notasCierre}</p>
                    )}
                    {(s.horometro || s.horometroCierre) && (
                      <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", margin: "6px 0 0" }}>
                        Horómetro: {s.horometro ?? "—"} → {s.horometroCierre ?? "—"} hr
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setHistorialModal(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal asignar cliente ── */}
      {asignarModal && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setAsignarModal(null); }}>
          <div className="modal" style={{ maxWidth: 380 }}>
            <button className="modal-close" onClick={() => setAsignarModal(null)}>✕</button>
            <h2 className="modal-title">Asignar a cliente</h2>
            <p style={{ color: "var(--text-muted)", fontSize: "0.88rem" }}>
              Equipo <strong style={{ color: "var(--text)" }}>{asignarModal.numeroEconomico}</strong> — {asignarModal.marca} {asignarModal.modelo}
            </p>
            <div className="form-group">
              <label className="form-label">Cliente</label>
              <select className="form-select" value={clienteSel} onChange={e => setClienteSel(e.target.value)}>
                <option value="">Selecciona un cliente...</option>
                {clientes.map(c => <option key={c._id} value={c._id}>{c.nombre}</option>)}
              </select>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setAsignarModal(null)}>Cancelar</button>
              <button className="btn btn-primary" onClick={asignar} disabled={!clienteSel}>Asignar</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal alta rápida ── */}
      {modalRapido && canEdit && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModalRapido(false); }}>
          <div className="modal" style={{ maxWidth: 400 }}>
            <button className="modal-close" onClick={() => setModalRapido(false)}>✕</button>
            <h2 className="modal-title">⚡ Alta rápida</h2>
            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: 14 }}>
              Captura lo que tengas a la mano. Puedes completar el resto de los datos después editando el equipo.
            </p>
            <div className="form-grid">
              <div className="form-group span-2">
                <label className="form-label">No. Económico *</label>
                <input className="form-input" value={formRapido.numeroEconomico}
                  onChange={e => setFormRapido(p => ({ ...p, numeroEconomico: e.target.value }))}
                  placeholder="#01" autoFocus />
              </div>
              <div className="form-group">
                <label className="form-label">Marca</label>
                <input className="form-input" value={formRapido.marca}
                  onChange={e => setFormRapido(p => ({ ...p, marca: e.target.value }))}
                  placeholder="Crown, Yale..." />
              </div>
              <div className="form-group">
                <label className="form-label">Modelo</label>
                <input className="form-input" value={formRapido.modelo}
                  onChange={e => setFormRapido(p => ({ ...p, modelo: e.target.value }))}
                  placeholder="GLP050..." />
              </div>
              <div className="form-group">
                <label className="form-label">Tipo</label>
                <select className="form-select" value={formRapido.tipo}
                  onChange={e => setFormRapido(p => ({ ...p, tipo: e.target.value }))}>
                  <option value="electrico">Eléctrico</option>
                  <option value="gas">Gas LP</option>
                  <option value="diesel">Diésel</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Estatus</label>
                <select className="form-select" value={formRapido.estatus}
                  onChange={e => setFormRapido(p => ({ ...p, estatus: e.target.value }))}>
                  <option value="disponible">Disponible</option>
                  <option value="taller">Taller (no sirve)</option>
                  <option value="mantenimiento">Mantenimiento</option>
                </select>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalRapido(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={guardarRapido} disabled={savingRapido || !formRapido.numeroEconomico.trim()}>
                {savingRapido ? "Guardando..." : "✅ Guardar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}