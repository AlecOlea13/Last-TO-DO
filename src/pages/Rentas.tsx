import { useEffect, useState } from "react";
import { api } from "../api";
import { Ico, Combobox, Segmentado, Buscador, MenuAcciones } from "../components/GlassUI";
import "../glass.css";

type Renovacion = {
  _id: string;
  fechaFinAnterior?: string;
  precioMensualAnterior: number;
  fechaFinNueva: string;
  precioMensualNuevo: number;
  fechaRenovacion: string;
  notas?: string;
};

type Renta = {
  _id: string;
  cliente?: { _id: string; nombre: string };
  montacargas?: { _id: string; numeroEconomico: string; marca: string; modelo: string; tipo?: string };
  asesor?: { _id: string; nombre: string };
  fechaInicio: string;
  fechaFin?: string;
  tipoPeriodo?: "semanal" | "mensual" | "anual";
  precioMensual: number;
  flete?: number;
  deposito?: number;
  estatus: "activa" | "vencida" | "terminada";
  renovaciones?: Renovacion[];
};

type Cliente     = { _id: string; nombre: string };
type Montacargas = {
  _id: string; numeroEconomico: string; marca: string; modelo: string; estatus: string;
  tipo?: string; // "electrico" | "gas" | "diesel"
  costoSemana?: number; costoMes?: number; costoAnual?: number;
};
type Asesor = { _id: string; nombre: string };

const emptyForm = {
  cliente: "", montacargas: "", asesor: "", fechaInicio: "", fechaFin: "",
  tipoPeriodo: "mensual",
  precioMensual: 0, flete: 0, deposito: 0, estatus: "activa",
};

const ESTATUS_BADGE: Record<string, string> = {
  activa: "badge-green", vencida: "badge-amber", terminada: "badge-gray",
};

const PERIODO_LABEL: Record<string, string> = {
  semanal: "📅 Semanal", mensual: "🗓️ Mensual", anual: "📆 Anual",
};

function tipoEnergiaLabel(tipo?: string): string {
  if (tipo === "electrico") return "Eléctrico";
  if (tipo === "gas")       return "Gas LP";
  if (tipo === "diesel")    return "Diésel";
  return "Sin especificar";
}

export default function Rentas() {
  const rol            = localStorage.getItem("rol") ?? "";
  const canEditRenta   = ["developer", "gerencia"].includes(rol);
  const canCreateRenta = ["developer", "gerencia", "oficina"].includes(rol);
  const soloVerRentas  = rol === "supervisor_almacen";

  const [rentas, setRentas]           = useState<Renta[]>([]);
  const [clientes, setClientes]       = useState<Cliente[]>([]);
  const [montas, setMontas]           = useState<Montacargas[]>([]);
  const [todosMontas, setTodosMontas] = useState<Montacargas[]>([]);
  const [asesores, setAsesores]       = useState<Asesor[]>([]);
  const [loading, setLoading]         = useState(true);
  const [search, setSearch]           = useState("");
  const [vista, setVista]             = useState<"clientes" | "todas">("clientes");
  const [filtro, setFiltro]           = useState("todos");
  const [filtroCli, setFiltroCli]     = useState("vivas");   // vista por cliente: activas + vencidas
  const [ordenCli, setOrdenCli]       = useState("nombre");
  const [abiertos, setAbiertos]       = useState<Set<string>>(new Set());
  const [filtroAsesor, setFiltroAsesor] = useState("todos");
  const [modal, setModal]             = useState(false);
  const [form, setForm]               = useState<any>(emptyForm);
  const [saving, setSaving]           = useState(false);

  const [modalEditar, setModalEditar]     = useState<Renta | null>(null);
  const [formEditar, setFormEditar]       = useState<any>(emptyForm);
  const [savingEditar, setSavingEditar]   = useState(false);

  const [modalRenovar, setModalRenovar]   = useState<Renta | null>(null);
  const [formRenovar, setFormRenovar]     = useState({ fechaFinNueva: "", precioMensualNuevo: 0, notas: "" });
  const [savingRenovar, setSavingRenovar] = useState(false);

  const [modalHistorial, setModalHistorial] = useState<Renta | null>(null);

  // ── Reporte de flota ──
  const [modalReporte, setModalReporte] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const [r, c, m, a] = await Promise.all([
        api.get("/rentas"),
        api.get("/clientes"),
        api.get("/montacargas"),
        api.get("/asesores"),
      ]);
      setRentas(r.data);
      setClientes(c.data.filter((cl: any) => cl.estatus === "activo"));
      setTodosMontas(m.data);
      setMontas(m.data.filter((mt: any) => mt.estatus === "disponible"));
      setAsesores(a.data);
    } catch {}
    finally { setLoading(false); }
  }

  function aplicarPrecioAutomatico(montaId: string, periodo: string, setter: typeof setForm) {
    const m = todosMontas.find(m => m._id === montaId);
    if (!m) return;
    const precios: Record<string, number> = {
      semanal: m.costoSemana ?? 0,
      mensual: m.costoMes    ?? 0,
      anual:   m.costoAnual  ?? 0,
    };
    const precio = precios[periodo] ?? 0;
    if (precio) setter((p: any) => ({ ...p, precioMensual: precio }));
  }

  function handleMontaChange(montaId: string) {
    setForm((p: any) => ({ ...p, montacargas: montaId }));
    aplicarPrecioAutomatico(montaId, form.tipoPeriodo, setForm);
  }

  function handlePeriodoChange(periodo: string) {
    setForm((p: any) => ({ ...p, tipoPeriodo: periodo }));
    if (form.montacargas) aplicarPrecioAutomatico(form.montacargas, periodo, setForm);
  }

  async function save() {
    if (!form.cliente || !form.montacargas || !form.fechaInicio || !form.precioMensual) return;
    setSaving(true);
    try {
      const { data } = await api.post("/rentas", form);
      setRentas(prev => [data, ...prev]);
      setModal(false);
      load();
    } catch {}
    finally { setSaving(false); }
  }

  async function cerrar(renta: Renta) {
    if (!confirm("¿Cerrar esta renta?")) return;
    await api.post(`/rentas/${renta._id}/cerrar`, { estatusMonta: "disponible" });
    load();
  }

  function abrirModalEditar(renta: Renta) {
    setModalEditar(renta);
    setFormEditar({
      cliente:       renta.cliente?._id ?? "",
      montacargas:   renta.montacargas?._id ?? "",
      asesor:        renta.asesor?._id ?? "",
      fechaInicio:   renta.fechaInicio ? renta.fechaInicio.split("T")[0] : "",
      fechaFin:      renta.fechaFin ? renta.fechaFin.split("T")[0] : "",
      tipoPeriodo:   renta.tipoPeriodo ?? "mensual",
      precioMensual: renta.precioMensual,
      flete:         renta.flete ?? 0,
      deposito:      renta.deposito ?? 0,
      estatus:       renta.estatus,
    });
  }

  async function guardarEdicion() {
    if (!modalEditar || !formEditar.cliente || !formEditar.montacargas || !formEditar.fechaInicio || !formEditar.precioMensual) return;
    setSavingEditar(true);
    try {
      const { data } = await api.put(`/rentas/${modalEditar._id}`, formEditar);
      setRentas(prev => prev.map(r => r._id === modalEditar._id ? { ...r, ...data } : r));
      setModalEditar(null);
      load();
    } catch (e: any) {
      if (e?.response?.data?.message) alert(e.response.data.message);
    }
    finally { setSavingEditar(false); }
  }

  function abrirModalRenovar(renta: Renta) {
    setModalRenovar(renta);
    setFormRenovar({ fechaFinNueva: "", precioMensualNuevo: renta.precioMensual, notas: "" });
  }

  async function renovar() {
    if (!modalRenovar || !formRenovar.fechaFinNueva || !formRenovar.precioMensualNuevo) return;
    setSavingRenovar(true);
    try {
      const { data } = await api.post(`/rentas/${modalRenovar._id}/renovar`, formRenovar);
      setRentas(prev => prev.map(r => r._id === modalRenovar._id ? data : r));
      setModalRenovar(null);
    } catch (e: any) {
      if (e?.response?.data?.message) alert(e.response.data.message);
    }
    finally { setSavingRenovar(false); }
  }

  const filtered = rentas.filter(r => {
    const matchSearch =
      (r.cliente?.nombre ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (r.montacargas?.numeroEconomico ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (r.asesor?.nombre ?? "").toLowerCase().includes(search.toLowerCase());
    const matchFiltro = filtro === "todos" || r.estatus === filtro;
    const matchAsesor = filtroAsesor === "todos" || r.asesor?._id === filtroAsesor;
    return matchSearch && matchFiltro && matchAsesor;
  });

  // ── Vista por cliente: solo rentas VIVAS (activas o vencidas, no terminadas) ──
  function esVencida(r: Renta) {
    if (r.estatus === "vencida") return true;
    if (r.estatus !== "activa" || !r.fechaFin) return false;
    return new Date(r.fechaFin).getTime() < Date.now();
  }
  const vivas = rentas.filter(r => r.estatus !== "terminada");
  const vivasFiltradas = vivas.filter(r => {
    const q = search.toLowerCase();
    const matchSearch = !q ||
      (r.cliente?.nombre ?? "").toLowerCase().includes(q) ||
      (r.montacargas?.numeroEconomico ?? "").toLowerCase().includes(q) ||
      (r.montacargas?.marca ?? "").toLowerCase().includes(q) ||
      (r.asesor?.nombre ?? "").toLowerCase().includes(q);
    const venc = esVencida(r);
    const matchEstado = filtroCli === "vivas" || (filtroCli === "vencida" ? venc : !venc);
    const matchAsesor = filtroAsesor === "todos" || r.asesor?._id === filtroAsesor;
    return matchSearch && matchEstado && matchAsesor;
  });
  const grupos = (() => {
    const m = new Map<string, { key: string; nombre: string; rentas: Renta[] }>();
    for (const r of vivasFiltradas) {
      const key = r.cliente?._id ?? "sin-cliente";
      if (!m.has(key)) m.set(key, { key, nombre: r.cliente?.nombre ?? "Sin cliente", rentas: [] });
      m.get(key)!.rentas.push(r);
    }
    const arr = [...m.values()].map(g => ({
      ...g,
      vencidas: g.rentas.filter(esVencida).length,
      mensual: g.rentas.reduce((a, r) => a + ((r.tipoPeriodo ?? "mensual") === "mensual" ? r.precioMensual : 0), 0),
    }));
    arr.sort((a, b) =>
      ordenCli === "renta"   ? b.mensual - a.mensual :
      ordenCli === "equipos" ? b.rentas.length - a.rentas.length :
      ordenCli === "vencidas" ? (b.vencidas - a.vencidas) || a.nombre.localeCompare(b.nombre) :
      a.nombre.localeCompare(b.nombre));
    return arr;
  })();
  const totEquipos  = vivasFiltradas.length;
  const totVencidas = vivasFiltradas.filter(esVencida).length;
  const totMensual  = vivasFiltradas.reduce((a, r) => a + ((r.tipoPeriodo ?? "mensual") === "mensual" ? r.precioMensual : 0), 0);
  const money = (n: number) => "$" + n.toLocaleString("es-MX", { maximumFractionDigits: 0 });
  function toggleAbierto(k: string) {
    setAbiertos(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n; });
  }
  const todosAbiertos = grupos.length > 0 && grupos.every(g => abiertos.has(g.key));

  function fmt(date?: string) {
    if (!date) return "—";
    const [year, month, day] = date.split("T")[0].split("-");
    return new Date(+year, +month - 1, +day).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtHora(date: string) {
    return new Date(date).toLocaleString("es-MX", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function diasRestantes(fechaFin?: string) {
    if (!fechaFin) return null;
    return Math.ceil((new Date(fechaFin).getTime() - Date.now()) / 86400000);
  }

  // ── Generar reporte HTML de flota rentada ──
  function generarReporteFlota() {
    const logoUrl = "https://res.cloudinary.com/dijxgoytw/image/upload/v1790702340/LOGO_OFI_zwzayb.png";
    const activas = rentas.filter(r => r.estatus === "activa");

    const conTipo = activas.map(r => {
      const monta = todosMontas.find(m => m._id === r.montacargas?._id);
      return { ...r, tipoEnergia: monta?.tipo ?? "sin_tipo" };
    });

    const porTipo = new Map<string, number>();
    for (const r of conTipo) {
      const key = r.tipoEnergia;
      porTipo.set(key, (porTipo.get(key) ?? 0) + 1);
    }

    const rows = conTipo
      .sort((a, b) => (a.cliente?.nombre ?? "").localeCompare(b.cliente?.nombre ?? ""))
      .map(r => `<tr>
        <td>${r.cliente?.nombre ?? "—"}</td>
        <td>${r.montacargas?.numeroEconomico ?? "—"} ${r.montacargas?.marca ?? ""}</td>
        <td>${tipoEnergiaLabel(r.tipoEnergia)}</td>
        <td style="text-transform:capitalize">${r.tipoPeriodo ?? "mensual"}</td>
        <td style="text-align:right">$${r.precioMensual.toLocaleString("es-MX", { minimumFractionDigits: 2 })}</td>
        <td>${fmt(r.fechaInicio)}</td>
        <td>${fmt(r.fechaFin)}</td>
      </tr>`).join("");

    const resumenTipoHtml = [...porTipo.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([tipo, count]) => `
        <div class="box">
          <div class="val">${count}</div>
          <div class="lbl">${tipoEnergiaLabel(tipo)}</div>
        </div>`).join("");

    const totalRentaMensual = conTipo.reduce((a, r) => a + (r.tipoPeriodo === "mensual" ? r.precioMensual : 0), 0);

    const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>Reporte de Flota Rentada</title>
<style>
  * { margin:0;padding:0;box-sizing:border-box; }
  body { font-family:Arial,sans-serif;font-size:9pt;color:#222;padding:20px;max-width:900px;margin:auto; }
  .header { display:flex;align-items:center;gap:14px;border-bottom:2px solid #222;padding-bottom:12px;margin-bottom:16px; }
  .logo { width:55px;height:55px;object-fit:contain;background:#000;border-radius:6px; }
  h1 { font-size:13pt;font-weight:900; } h2 { font-size:10pt;font-weight:700;margin:18px 0 8px;border-bottom:1px solid #ccc;padding-bottom:4px; }
  p.sub { font-size:8.5pt;color:#555; }
  table { width:100%;border-collapse:collapse;font-size:8.5pt;margin-bottom:6px; }
  thead { background:#222;color:#fff; } thead th { padding:5px 8px;text-align:left; }
  tbody tr:nth-child(even) { background:#f5f5f5; } td { padding:4px 8px;border-bottom:1px solid #ddd; }
  .resumen-grid { display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:10px;margin-bottom:16px; }
  .box { border:1px solid #ddd;border-radius:4px;padding:10px;text-align:center; }
  .box .val { font-size:18pt;font-weight:900;color:#222; }
  .box .lbl { font-size:7.5pt;color:#666;text-transform:uppercase;margin-top:2px; }
  .print-btn { position:fixed;top:16px;right:16px;padding:10px 24px;background:#f59e0b;color:#000;border:none;border-radius:8px;font-size:11pt;font-weight:700;cursor:pointer; }
  @media print { .print-btn { display:none; } }
</style></head><body>
<button class="print-btn" onclick="window.print()">🖨️ Imprimir / PDF</button>
<div class="header">
  <img src="${logoUrl}" class="logo" alt="Pipsa" />
  <div>
    <h1>Reporte de Flota Rentada</h1>
    <p class="sub">Equipos Industriales y Montacargas de Guadalajara S de RL de CV</p>
    <p class="sub">Generado el ${new Date().toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" })}</p>
  </div>
</div>
<div class="resumen-grid">
  <div class="box"><div class="val">${activas.length}</div><div class="lbl">Equipos rentados</div></div>
  ${resumenTipoHtml}
  <div class="box"><div class="val" style="font-size:13pt">$${totalRentaMensual.toLocaleString("es-MX", { minimumFractionDigits: 0 })}</div><div class="lbl">Ingreso mensual estimado</div></div>
</div>
<h2>Detalle de equipos rentados</h2>
<table>
  <thead><tr><th>Cliente</th><th>Equipo</th><th>Tipo</th><th>Periodo</th><th style="text-align:right">Precio</th><th>Inicio</th><th>Fin</th></tr></thead>
  <tbody>${rows || '<tr><td colspan="7" style="text-align:center;color:#aaa">Sin rentas activas</td></tr>'}</tbody>
</table>
</body></html>`;

    const blob = new Blob([html], { type: "text/html" });
    const url  = URL.createObjectURL(blob);
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setModalReporte(false);
  }

  const montaSeleccionada = montas.find(m => m._id === form.montacargas);
  const precioLabel = form.tipoPeriodo === "semanal" ? "Precio semanal" : form.tipoPeriodo === "anual" ? "Precio anual" : "Precio mensual";

  const montasParaEditar = modalEditar
    ? todosMontas.filter(m => m.estatus === "disponible" || m._id === modalEditar.montacargas?._id)
    : [];
  const montaSeleccionadaEditar = todosMontas.find(m => m._id === formEditar.montacargas);
  const precioLabelEditar = formEditar.tipoPeriodo === "semanal" ? "Precio semanal" : formEditar.tipoPeriodo === "anual" ? "Precio anual" : "Precio mensual";

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Rentas</h1>
          <p className="page-subtitle">{vivas.length} rentas vigentes en {new Set(vivas.map(r => r.cliente?._id)).size} clientes</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-secondary" onClick={() => setModalReporte(true)}>📊 Reporte de flota</button>
          {canCreateRenta && (
            <button className="btn btn-primary" onClick={() => { setForm(emptyForm); setModal(true); }}>
              + Nueva renta
            </button>
          )}
        </div>
      </div>

      <div className="page-content">
        {/* ── Barra de vista y filtros ── */}
        <div className="rc-toolbar">
          <Segmentado value={vista} onChange={v => setVista(v as "clientes" | "todas")}
            opciones={[{ v: "clientes", label: "Por cliente" }, { v: "todas", label: "Todas las rentas" }]} />
          <Buscador value={search} onChange={setSearch} placeholder="Buscar cliente, equipo o asesor..." />
          <div style={{ width: 200 }}>
            {vista === "clientes" ? (
              <Combobox value={filtroCli} onChange={v => setFiltroCli(v || "vivas")} options={[
                { value: "vivas", label: "Activas y vencidas" }, { value: "vigente", label: "Solo vigentes" }, { value: "vencida", label: "Solo vencidas" },
              ]} />
            ) : (
              <Combobox value={filtro} onChange={v => setFiltro(v || "todos")} options={[
                { value: "todos", label: "Todas" }, { value: "activa", label: "Activas" }, { value: "vencida", label: "Vencidas" }, { value: "terminada", label: "Terminadas" },
              ]} />
            )}
          </div>
          <div style={{ width: 210 }}>
            <Combobox value={filtroAsesor} onChange={v => setFiltroAsesor(v || "todos")}
              options={[{ value: "todos", label: "Todos los asesores" }, ...asesores.map(a => ({ value: a._id, label: a.nombre }))]} />
          </div>
          {vista === "clientes" && (
            <div style={{ width: 200 }}>
              <Combobox value={ordenCli} onChange={v => setOrdenCli(v || "nombre")} options={[
                { value: "nombre", label: "Orden: nombre A–Z" }, { value: "vencidas", label: "Orden: vencidas primero" },
                ...(!soloVerRentas ? [{ value: "renta", label: "Orden: mayor renta" }] : []), { value: "equipos", label: "Orden: más equipos" },
              ]} />
            </div>
          )}
        </div>

        {vista === "clientes" ? (
          loading ? (
            <div className="loading-state"><div className="spinner" /></div>
          ) : (
            <>
              <div className="rc-stats">
                <div className="g-ag-cell" style={{ ["--c" as any]: "#3b82f6" }}><span className="g-ag-lbl">Clientes con renta</span><span className="g-ag-val">{grupos.length}</span></div>
                <div className="g-ag-cell" style={{ ["--c" as any]: "#22c55e" }}><span className="g-ag-lbl">Equipos rentados</span><span className="g-ag-val">{totEquipos}</span></div>
                <div className="g-ag-cell" style={{ ["--c" as any]: "#f59e0b" }}><span className="g-ag-lbl">Rentas vencidas</span><span className="g-ag-val">{totVencidas}</span></div>
                {!soloVerRentas && <div className="g-ag-cell g-ag-total"><span className="g-ag-lbl">Renta mensual estimada</span><span className="g-ag-val">{money(totMensual)}</span></div>}
              </div>

              {grupos.length === 0 ? (
                <div className="table-card"><div className="empty-state"><span className="empty-icon">📋</span><p>Sin rentas{search ? " con ese filtro" : " vigentes"}</p></div></div>
              ) : (
                <>
                  <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => setAbiertos(todosAbiertos ? new Set() : new Set(grupos.map(g => g.key)))}>
                      {todosAbiertos ? "Contraer todos" : "Expandir todos"}
                    </button>
                  </div>
                  <div className="rc-list">
                    {grupos.map(g => {
                      const abierto = abiertos.has(g.key);
                      return (
                        <div key={g.key} className={`rc-card${abierto ? " open" : ""}`}>
                          <div className="rc-head" onClick={() => toggleAbierto(g.key)} role="button" tabIndex={0}
                            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleAbierto(g.key); } }}>
                            <div className="rc-avatar">{g.nombre.trim()[0]?.toUpperCase() ?? "?"}</div>
                            <div className="rc-main">
                              <p className="rc-name">{g.nombre}</p>
                              <div className="rc-chips">
                                <span className="rc-count">{g.rentas.length} equipo{g.rentas.length !== 1 ? "s" : ""}</span>
                                {g.vencidas > 0 && <span className="g-pill g-pill--amber g-pill--static"><i />{g.vencidas} vencida{g.vencidas !== 1 ? "s" : ""}</span>}
                                {g.rentas.length - g.vencidas > 0 && <span className="g-pill g-pill--green g-pill--static"><i />{g.rentas.length - g.vencidas} vigente{g.rentas.length - g.vencidas !== 1 ? "s" : ""}</span>}
                                {!abierto && g.rentas.slice(0, 6).map(r => <span key={r._id} className="rc-eq">{r.montacargas?.numeroEconomico ?? "—"}</span>)}
                                {!abierto && g.rentas.length > 6 && <span className="rc-eq">+{g.rentas.length - 6}</span>}
                              </div>
                            </div>
                            {!soloVerRentas && g.mensual > 0 && (
                              <div className="rc-total"><span>{money(g.mensual)}</span><small>renta mensual</small></div>
                            )}
                            <span className="rc-chev"><Ico name="chevron" size={18} /></span>
                          </div>

                          {abierto && (
                            <div className="rc-body">
                              {g.rentas.map(r => {
                                const dias = diasRestantes(r.fechaFin);
                                const venc = esVencida(r);
                                return (
                                  <div key={r._id} className="rc-row">
                                    <div className="rc-cell rc-eqcell">
                                      <p className="rc-eqnum">{r.montacargas?.numeroEconomico ?? "—"}</p>
                                      <p className="rc-sub">{[r.montacargas?.marca, r.montacargas?.modelo].filter(Boolean).join(" ")}{(r.montacargas?.tipo ?? todosMontas.find(m => m._id === r.montacargas?._id)?.tipo) ? ` · ${tipoEnergiaLabel(r.montacargas?.tipo ?? todosMontas.find(m => m._id === r.montacargas?._id)?.tipo)}` : ""}</p>
                                    </div>
                                    <div className="rc-cell">
                                      <p className="rc-lbl">Periodo</p>
                                      <p>{fmt(r.fechaInicio)} → {fmt(r.fechaFin)}</p>
                                      <p className="rc-sub" style={{ textTransform: "capitalize" }}>{r.tipoPeriodo ?? "mensual"}{r.asesor?.nombre ? ` · ${r.asesor.nombre}` : ""}</p>
                                    </div>
                                    <div className="rc-cell">
                                      <p className="rc-lbl">Días restantes</p>
                                      {dias !== null ? (
                                        <p style={{ fontWeight: 700, color: dias <= 0 ? "var(--red)" : dias <= 7 ? "var(--red)" : dias <= 30 ? "var(--accent)" : "var(--green)" }}>
                                          {dias > 0 ? `${dias} días` : `Venció hace ${Math.abs(dias)} d`}
                                        </p>
                                      ) : <p>—</p>}
                                    </div>
                                    {!soloVerRentas && (
                                      <div className="rc-cell">
                                        <p className="rc-lbl">Precio</p>
                                        <p style={{ fontWeight: 700 }}>${r.precioMensual.toLocaleString()}</p>
                                        {(r.flete || r.deposito) ? <p className="rc-sub">{r.flete ? `Flete $${r.flete.toLocaleString()}` : ""}{r.flete && r.deposito ? " · " : ""}{r.deposito ? `Dep. $${r.deposito.toLocaleString()}` : ""}</p> : null}
                                      </div>
                                    )}
                                    <div className="rc-cell rc-state">
                                      <span className={`g-pill g-pill--static g-pill--${venc ? "amber" : "green"}`}><i />{venc ? "Vencida" : "Vigente"}</span>
                                      {(r.renovaciones?.length ?? 0) > 0 && (
                                        <button className="rc-renov" onClick={() => setModalHistorial(r)} title="Ver historial de renovaciones">🔄 {r.renovaciones!.length}</button>
                                      )}
                                    </div>
                                    {!soloVerRentas && (
                                      <div className="rc-cell rc-actions">
                                        <button className="btn btn-secondary btn-sm" style={{ color: "var(--blue)" }} onClick={() => abrirModalRenovar(r)}>Renovar</button>
                                        <MenuAcciones items={[
                                          ...(canEditRenta ? [{ label: "Editar", icon: "✏️", onClick: () => abrirModalEditar(r) }] : []),
                                          ...(r.estatus === "activa" ? [{ label: "Cerrar renta", icon: "🏁", onClick: () => cerrar(r), danger: true }] : []),
                                          { label: "Historial", icon: "📋", onClick: () => setModalHistorial(r), disabled: (r.renovaciones?.length ?? 0) === 0 },
                                        ]} />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )
        ) : (
        <div className="table-card" style={{ overflowX: "auto" }}>
          <div className="table-card-header">
            <p className="table-card-title">Todas las rentas</p>
          </div>

          {loading ? (
            <div className="loading-state"><div className="spinner" /></div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon">📋</span>
              <p>Sin rentas{search ? " con ese filtro" : " registradas"}</p>
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Equipo</th>
                  <th>Asesor</th>
                  <th>Inicio</th>
                  <th>Fin</th>
                  <th>Periodo</th>
                  {!soloVerRentas && <th>Precio</th>}
                  {!soloVerRentas && <th>Flete</th>}
                  {!soloVerRentas && <th>Depósito</th>}
                  <th>Días restantes</th>
                  <th>Estatus</th>
                  {!soloVerRentas && <th></th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => {
                  const dias = diasRestantes(r.fechaFin);
                  return (
                    <tr key={r._id}>
                      <td style={{ fontWeight: 600 }}>{r.cliente?.nombre ?? "—"}</td>
                      <td>
                        <span style={{ fontWeight: 600 }}>{r.montacargas?.numeroEconomico}</span>
                        <span style={{ color: "var(--text-muted)", fontSize: "0.8rem" }}> {r.montacargas?.marca}</span>
                      </td>
                      <td style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>{r.asesor?.nombre ?? "—"}</td>
                      <td>{fmt(r.fechaInicio)}</td>
                      <td>{fmt(r.fechaFin)}</td>
                      <td style={{ textTransform: "capitalize" }}>{r.tipoPeriodo ?? "mensual"}</td>
                      {!soloVerRentas && <td>${r.precioMensual.toLocaleString()}</td>}
                      {!soloVerRentas && <td>{r.flete ? `$${r.flete.toLocaleString()}` : "—"}</td>}
                      {!soloVerRentas && <td>{r.deposito ? `$${r.deposito.toLocaleString()}` : "—"}</td>}
                      <td>
                        {dias !== null ? (
                          <span style={{ color: dias <= 7 ? "var(--red)" : dias <= 30 ? "var(--accent)" : "var(--green)", fontWeight: 600 }}>
                            {dias > 0 ? `${dias} días` : "Vencida"}
                          </span>
                        ) : "—"}
                      </td>
                      <td>
                        <span className={`badge ${ESTATUS_BADGE[r.estatus]}`}>{r.estatus}</span>
                        {(r.renovaciones?.length ?? 0) > 0 && (
                          <button onClick={() => setModalHistorial(r)} title="Ver historial de renovaciones"
                            style={{ marginLeft: 6, fontSize: "0.68rem", fontWeight: 700, color: "var(--blue)", background: "rgba(59,130,246,0.1)", border: "none", borderRadius: 4, padding: "2px 6px", cursor: "pointer" }}>
                            🔄 {r.renovaciones!.length}
                          </button>
                        )}
                      </td>
                      {!soloVerRentas && (
                        <td>
                          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                            {canEditRenta && (
                              <button className="btn btn-secondary btn-sm" onClick={() => abrirModalEditar(r)}>✏️</button>
                            )}
                            {r.estatus !== "terminada" && (
                              <button className="btn btn-secondary btn-sm" style={{ color: "var(--blue)", borderColor: "rgba(59,130,246,0.3)" }}
                                onClick={() => abrirModalRenovar(r)}>
                                🔄 Renovar
                              </button>
                            )}
                            {r.estatus === "activa" && (
                              <button className="btn btn-danger btn-sm" onClick={() => cerrar(r)}>Cerrar</button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        )}
      </div>

      {/* ── Modal reporte de flota ── */}
      {modalReporte && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModalReporte(false); }}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <button className="modal-close" onClick={() => setModalReporte(false)}>✕</button>
            <h2 className="modal-title">📊 Reporte de flota rentada</h2>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: 14 }}>
              Genera un reporte con todos los equipos actualmente rentados, agrupados por tipo de energía (eléctrico, gas, diésel), con cliente y precio.
            </p>
            <div style={{ padding: "10px 14px", background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: "var(--radius-sm)", fontSize: "0.8rem", color: "var(--text-muted)" }}>
              Incluye únicamente rentas con estatus <strong style={{ color: "var(--text)" }}>activa</strong>.
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalReporte(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={generarReporteFlota}>📄 Ver reporte</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal nueva renta ── */}
      {modal && canCreateRenta && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModal(false); }}>
          <div className="modal">
            <button className="modal-close" onClick={() => setModal(false)}>✕</button>
            <h2 className="modal-title">Nueva renta</h2>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Cliente *</label>
                <Combobox value={form.cliente} onChange={v => setForm((p: any) => ({ ...p, cliente: v }))} placeholder="Escribe para buscar cliente..." options={clientes.map(c => ({ value: c._id, label: c.nombre }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Montacargas *</label>
                <Combobox value={form.montacargas} onChange={v => handleMontaChange(v)} placeholder="Escribe para buscar equipo..." options={montas.map(m => ({ value: m._id, label: `${m.numeroEconomico} — ${m.marca} ${m.modelo}` }))} />
              </div>
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">Asesor</label>
                <Combobox value={form.asesor} onChange={v => setForm((p: any) => ({ ...p, asesor: v }))} placeholder="Sin asesor" clearable options={asesores.map(a => ({ value: a._id, label: a.nombre }))} />
              </div>
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">Tipo de periodo *</label>
                <div style={{ display: "flex", gap: 10 }}>
                  {(["semanal", "mensual", "anual"] as const).map(tipo => (
                    <button key={tipo} type="button" onClick={() => handlePeriodoChange(tipo)}
                      style={{ flex: 1, padding: "10px", borderRadius: 8, border: "2px solid", borderColor: form.tipoPeriodo === tipo ? "var(--accent)" : "var(--border)", background: form.tipoPeriodo === tipo ? "rgba(255,180,0,0.12)" : "var(--input-bg)", color: form.tipoPeriodo === tipo ? "var(--accent)" : "var(--text-muted)", fontWeight: form.tipoPeriodo === tipo ? 700 : 400, cursor: "pointer", transition: "all 0.15s" }}>
                      {PERIODO_LABEL[tipo]}
                    </button>
                  ))}
                </div>
              </div>
              {montaSeleccionada && (
                <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                  <div style={{ background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: "var(--radius-sm)", padding: "10px 14px", display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: "0.72rem", color: "var(--accent)", fontWeight: 700, textTransform: "uppercase" }}>⚡ Precios del equipo</span>
                    {[
                      { label: "Semanal", val: montaSeleccionada.costoSemana, key: "semanal" },
                      { label: "Mensual", val: montaSeleccionada.costoMes,    key: "mensual" },
                      { label: "Anual",   val: montaSeleccionada.costoAnual,  key: "anual"   },
                    ].map(p => (
                      <div key={p.key} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <span style={{ fontSize: "0.68rem", color: "var(--text-muted)", textTransform: "uppercase" }}>{p.label}</span>
                        <span style={{ fontWeight: 700, fontSize: "0.9rem", color: form.tipoPeriodo === p.key ? "var(--accent)" : "var(--text)" }}>
                          {p.val ? `$${p.val.toLocaleString()}` : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Fecha inicio *</label>
                <input className="form-input" type="date" value={form.fechaInicio} onChange={e => setForm((p: any) => ({ ...p, fechaInicio: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Fecha fin</label>
                <input className="form-input" type="date" value={form.fechaFin} onChange={e => setForm((p: any) => ({ ...p, fechaFin: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">{precioLabel} *</label>
                <input className="form-input" type="number" value={form.precioMensual} onChange={e => setForm((p: any) => ({ ...p, precioMensual: +e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Flete</label>
                <input className="form-input" type="number" value={form.flete} onChange={e => setForm((p: any) => ({ ...p, flete: +e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Depósito</label>
                <input className="form-input" type="number" value={form.deposito} onChange={e => setForm((p: any) => ({ ...p, deposito: +e.target.value }))} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Guardando..." : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal editar renta ── */}
      {modalEditar && canEditRenta && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModalEditar(null); }}>
          <div className="modal">
            <button className="modal-close" onClick={() => setModalEditar(null)}>✕</button>
            <h2 className="modal-title">✏️ Editar renta</h2>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: 14 }}>Solo gerencia y developer pueden editar una renta directamente.</p>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Cliente *</label>
                <Combobox value={formEditar.cliente} onChange={v => setFormEditar((p: any) => ({ ...p, cliente: v }))} placeholder="Escribe para buscar cliente..." options={clientes.map(c => ({ value: c._id, label: c.nombre }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Montacargas *</label>
                <Combobox value={formEditar.montacargas} onChange={v => { setFormEditar((p: any) => ({ ...p, montacargas: v })); aplicarPrecioAutomatico(v, formEditar.tipoPeriodo, setFormEditar); }} placeholder="Escribe para buscar equipo..." options={montasParaEditar.map(m => ({ value: m._id, label: `${m.numeroEconomico} — ${m.marca} ${m.modelo}` }))} />
              </div>
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">Asesor</label>
                <Combobox value={formEditar.asesor} onChange={v => setFormEditar((p: any) => ({ ...p, asesor: v }))} placeholder="Sin asesor" clearable options={asesores.map(a => ({ value: a._id, label: a.nombre }))} />
              </div>
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">Tipo de periodo *</label>
                <div style={{ display: "flex", gap: 10 }}>
                  {(["semanal", "mensual", "anual"] as const).map(tipo => (
                    <button key={tipo} type="button"
                      onClick={() => { setFormEditar((p: any) => ({ ...p, tipoPeriodo: tipo })); if (formEditar.montacargas) aplicarPrecioAutomatico(formEditar.montacargas, tipo, setFormEditar); }}
                      style={{ flex: 1, padding: "10px", borderRadius: 8, border: "2px solid", borderColor: formEditar.tipoPeriodo === tipo ? "var(--accent)" : "var(--border)", background: formEditar.tipoPeriodo === tipo ? "rgba(255,180,0,0.12)" : "var(--input-bg)", color: formEditar.tipoPeriodo === tipo ? "var(--accent)" : "var(--text-muted)", fontWeight: formEditar.tipoPeriodo === tipo ? 700 : 400, cursor: "pointer", transition: "all 0.15s" }}>
                      {PERIODO_LABEL[tipo]}
                    </button>
                  ))}
                </div>
              </div>
              {montaSeleccionadaEditar && (
                <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                  <div style={{ background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: "var(--radius-sm)", padding: "10px 14px", display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: "0.72rem", color: "var(--accent)", fontWeight: 700, textTransform: "uppercase" }}>⚡ Precios del equipo</span>
                    {[
                      { label: "Semanal", val: montaSeleccionadaEditar.costoSemana, key: "semanal" },
                      { label: "Mensual", val: montaSeleccionadaEditar.costoMes,    key: "mensual" },
                      { label: "Anual",   val: montaSeleccionadaEditar.costoAnual,  key: "anual"   },
                    ].map(p => (
                      <div key={p.key} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <span style={{ fontSize: "0.68rem", color: "var(--text-muted)", textTransform: "uppercase" }}>{p.label}</span>
                        <span style={{ fontWeight: 700, fontSize: "0.9rem", color: formEditar.tipoPeriodo === p.key ? "var(--accent)" : "var(--text)" }}>
                          {p.val ? `$${p.val.toLocaleString()}` : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="form-group">
                <label className="form-label">Fecha inicio *</label>
                <input className="form-input" type="date" value={formEditar.fechaInicio} onChange={e => setFormEditar((p: any) => ({ ...p, fechaInicio: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Fecha fin</label>
                <input className="form-input" type="date" value={formEditar.fechaFin} onChange={e => setFormEditar((p: any) => ({ ...p, fechaFin: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">{precioLabelEditar} *</label>
                <input className="form-input" type="number" value={formEditar.precioMensual} onChange={e => setFormEditar((p: any) => ({ ...p, precioMensual: +e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Flete</label>
                <input className="form-input" type="number" value={formEditar.flete} onChange={e => setFormEditar((p: any) => ({ ...p, flete: +e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Depósito</label>
                <input className="form-input" type="number" value={formEditar.deposito} onChange={e => setFormEditar((p: any) => ({ ...p, deposito: +e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">Estatus</label>
                <Combobox value={formEditar.estatus} onChange={v => setFormEditar((p: any) => ({ ...p, estatus: v || "activa" }))} options={[{ value: "activa", label: "Activa" }, { value: "vencida", label: "Vencida" }, { value: "terminada", label: "Terminada" }]} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalEditar(null)}>Cancelar</button>
              <button className="btn btn-primary" onClick={guardarEdicion} disabled={savingEditar}>{savingEditar ? "Guardando..." : "Guardar cambios"}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal renovar renta ── */}
      {modalRenovar && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModalRenovar(null); }}>
          <div className="modal" style={{ maxWidth: 440 }}>
            <button className="modal-close" onClick={() => setModalRenovar(null)}>✕</button>
            <h2 className="modal-title">🔄 Renovar renta</h2>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: 4 }}>
              {modalRenovar.cliente?.nombre} — {modalRenovar.montacargas?.numeroEconomico}
            </p>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: 14 }}>
              Fecha fin actual: <strong style={{ color: "var(--text)" }}>{fmt(modalRenovar.fechaFin)}</strong> —{" "}
              Precio actual: <strong style={{ color: "var(--text)" }}>${modalRenovar.precioMensual.toLocaleString()}</strong>
            </p>
            <div className="form-grid">
              <div className="form-group span-2">
                <label className="form-label">Nueva fecha de fin *</label>
                <input className="form-input" type="date" value={formRenovar.fechaFinNueva} onChange={e => setFormRenovar(p => ({ ...p, fechaFinNueva: e.target.value }))} />
              </div>
              <div className="form-group span-2">
                <label className="form-label">Nuevo precio ({modalRenovar.tipoPeriodo ?? "mensual"}) *</label>
                <input className="form-input" type="number" value={formRenovar.precioMensualNuevo} onChange={e => setFormRenovar(p => ({ ...p, precioMensualNuevo: +e.target.value }))} />
              </div>
              <div className="form-group span-2">
                <label className="form-label">Notas (opcional)</label>
                <textarea className="form-textarea" rows={2} value={formRenovar.notas} onChange={e => setFormRenovar(p => ({ ...p, notas: e.target.value }))} placeholder="Ej. Renovación anual acordada por correo" />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalRenovar(null)}>Cancelar</button>
              <button className="btn btn-primary" onClick={renovar} disabled={savingRenovar || !formRenovar.fechaFinNueva || !formRenovar.precioMensualNuevo} style={{ background: "var(--blue)", color: "#fff" }}>
                {savingRenovar ? "Renovando..." : "✅ Confirmar renovación"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal historial de renovaciones ── */}
      {modalHistorial && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setModalHistorial(null); }}>
          <div className="modal" style={{ maxWidth: 480 }}>
            <button className="modal-close" onClick={() => setModalHistorial(null)}>✕</button>
            <h2 className="modal-title">Historial de renovaciones</h2>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginBottom: 14 }}>
              {modalHistorial.cliente?.nombre} — {modalHistorial.montacargas?.numeroEconomico}
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[...(modalHistorial.renovaciones ?? [])].reverse().map(rv => (
                <div key={rv._id} style={{ background: "var(--surface2)", borderRadius: "var(--radius-sm)", padding: "10px 14px", border: "1px solid var(--border)" }}>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: 6 }}>
                    Renovado el {fmtHora(rv.fechaRenovacion)}
                  </p>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem" }}>
                    <span>Fecha fin: {fmt(rv.fechaFinAnterior)} → <strong>{fmt(rv.fechaFinNueva)}</strong></span>
                  </div>
                  {!soloVerRentas && (
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.85rem", marginTop: 2 }}>
                      <span>Precio: ${rv.precioMensualAnterior.toLocaleString()} → <strong>${rv.precioMensualNuevo.toLocaleString()}</strong></span>
                    </div>
                  )}
                  {rv.notas && <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: 6 }}>📝 {rv.notas}</p>}
                </div>
              ))}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalHistorial(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}