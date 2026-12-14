// src/pages/Asistencia.tsx
// Etapa 1: importar checadas de iVMS-4200 (con vista previa) y consultarlas por empleado y fechas.
// Registro y control interno de asistencia — no es un sistema certificado.
import { Fragment, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Segmentado, Combobox } from "../components/GlassUI";
import { leerCsvIvms } from "../utils/ivms";
import AsistenciaHorarios from "./AsistenciaHorarios";
import type { FilaIvms } from "../utils/ivms";

type Persona = { idPersona: string; nombreEnArchivo: string; filas: number; nuevas: number; usuario: { _id: string; nombre: string } | null };
type Preview = {
  total: number; validas: number; invalidas: { fila: number; motivo: string }[]; totalInvalidas: number;
  nuevas: number; duplicadas: number; desde: string; hasta: string; personas: Persona[]; sinEmpleado: number;
  estados: Record<string, number>; archivoYaImportado: { archivo: string; fecha: string } | null;
};
type Lote = { _id: string; archivo: string; createdAt: string; insertadas: number; duplicadas: number; invalidas: number; desde: string; hasta: string; importadoPor?: { nombre: string } };
type Empleado = { _id: string; nombre: string; rol: string; idChecador?: string; activo: boolean };
type FilaResumen = {
  idPersona: string; empleado: string | null; nombreEnArchivo: string; fecha: string;
  jornada: { tipo: string; entrada: string | null; salida: string | null; horario: string | null };
  estado: "completo" | "en_curso" | "sin_salida" | "sin_entrada" | "irregular"; motivo: string; porRevisar: boolean;
  primeraEntrada: string | null; ultimaSalida: string | null; permanenciaMin: number | null;
  totalChecadas: number; repetidas: number; checadas: { hora: string; tipo: string; repetida: boolean }[];
};
type Totales = { dias: number; completo: number; en_curso: number; sin_salida: number; sin_entrada: number; irregular: number; porRevisar: number };
const ESTADO_UI: Record<string, { label: string; cls: string }> = {
  completo:    { label: "Completo",       cls: "g-pill--green" },
  en_curso:    { label: "En curso",       cls: "g-pill--blue" },
  sin_salida:  { label: "Sin salida",     cls: "g-pill--amber" },
  sin_entrada: { label: "Sin entrada",    cls: "g-pill--amber" },
  irregular:   { label: "Irregular",      cls: "g-pill--amber" },
};
const hhmm = (h: string | null) => (h ? h.slice(0, 5) : "—");
const fmtMin = (m: number | null) => (m == null ? "—" : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`);
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const diaSemana = (f: string) => DIAS[new Date(f + "T12:00:00").getDay()];

type Checada = { _id: string; idPersona: string; empleado: string | null; nombreEnArchivo: string; fechaLocal: string; horaLocal: string; estado: string; tipo: "entrada" | "salida" | "otro"; puntoVerificacion: string };

const TAM_LOTE = 500;
const fmtFecha = (f: string) => (f && /^\d{4}-\d{2}-\d{2}$/.test(f) ? `${f.slice(8)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : f || "—");
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const haceDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const msg = (e: any, def: string) => e?.response?.data?.message ?? e?.message ?? def;

export default function Asistencia() {
  const [tab, setTab] = useState<"importar" | "resumen" | "horarios" | "checadas">("importar");

  // ── Importar ──
  const fileRef = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState("");
  const [lectura, setLectura] = useState<{ filas: FilaIvms[]; sha256: string } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [cargandoPrev, setCargandoPrev] = useState(false);
  const [errImp, setErrImp] = useState("");
  const [progreso, setProgreso] = useState<{ hecho: number; total: number } | null>(null);
  const [resultado, setResultado] = useState<{ insertadas: number; duplicadas: number; invalidas: number } | null>(null);
  const [lotes, setLotes] = useState<Lote[]>([]);

  // ── Consulta ──
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [empSel, setEmpSel] = useState("");               // id de usuario, "" = todos, "__sin" = sin empleado asignado
  const [desde, setDesde] = useState(haceDias(14));
  const [hasta, setHasta] = useState(hoyISO());
  const [checadas, setChecadas] = useState<Checada[]>([]);
  const [aviso, setAviso] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [consultado, setConsultado] = useState(false);

  // ── Resumen diario ──
  const [filasRes, setFilasRes] = useState<FilaResumen[]>([]);
  const [totRes, setTotRes] = useState<Totales | null>(null);
  const [soloRevisar, setSoloRevisar] = useState(true);
  const [avisoRes, setAvisoRes] = useState("");
  const [cargandoRes, setCargandoRes] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [resConsultado, setResConsultado] = useState(false);

  async function cargarResumen() {
    setCargandoRes(true); setAvisoRes(""); setResConsultado(true); setAbierta(null);
    try {
      const params: any = { desde, hasta };
      if (empSel === "__sin") params.sinAsignar = "1"; else if (empSel) params.usuarioId = empSel;
      const { data } = await api.get("/asistencia/resumen", { params });
      setFilasRes(data.filas ?? []); setTotRes(data.totales?.dias != null ? data.totales : null);
      setAvisoRes(data.aviso ?? "");
    } catch (e) { setFilasRes([]); setTotRes(null); setAvisoRes(msg(e, "No se pudo generar el resumen.")); }
    finally { setCargandoRes(false); }
  }

  async function cargarLotes() { try { setLotes((await api.get("/asistencia/lotes")).data); } catch {} }
  useEffect(() => {
    cargarLotes();
    api.get("/asistencia/empleados").then(r => setEmpleados(r.data)).catch(() => {});
  }, []);

  function reiniciar() {
    setArchivo(""); setLectura(null); setPreview(null); setErrImp(""); setProgreso(null); setResultado(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function elegirArchivo(f: File) {
    reiniciar(); setArchivo(f.name); setCargandoPrev(true);
    try {
      const lec = await leerCsvIvms(await f.arrayBuffer(), f.name);
      if (lec.errores.length) { setErrImp(lec.errores.join(" ")); return; }
      setLectura({ filas: lec.filas, sha256: lec.sha256 });
      const { data } = await api.post("/asistencia/importar/preview", {
        sha256: lec.sha256,
        filas: lec.filas.map(({ id, nombre, hora, estado, punto }) => ({ id, nombre, hora, estado, punto })),
      });
      setPreview(data);
    } catch (e) { setErrImp(msg(e, "No se pudo leer el archivo.")); }
    finally { setCargandoPrev(false); }
  }

  async function confirmar() {
    if (!lectura || !preview) return;
    setErrImp(""); setResultado(null);
    const filas = lectura.filas;
    setProgreso({ hecho: 0, total: filas.length });
    try {
      const { data: lote } = await api.post("/asistencia/importar/lote", {
        archivo, sha256: lectura.sha256, totalFilas: filas.length, desde: preview.desde, hasta: preview.hasta,
      });
      const tot = { insertadas: 0, duplicadas: 0, invalidas: 0 };
      for (let i = 0; i < filas.length; i += TAM_LOTE) {
        const { data } = await api.post(`/asistencia/importar/lote/${lote._id}/filas`, { filas: filas.slice(i, i + TAM_LOTE) });
        tot.insertadas += data.insertadas; tot.duplicadas += data.duplicadas; tot.invalidas += data.invalidas;
        setProgreso({ hecho: Math.min(i + TAM_LOTE, filas.length), total: filas.length });
      }
      await api.post(`/asistencia/importar/lote/${lote._id}/cerrar`);
      setResultado(tot); setPreview(null); setLectura(null); cargarLotes();
    } catch (e) {
      setErrImp(msg(e, "Error al importar.") + " Puedes volver a intentarlo: lo que ya se guardó no se duplica.");
    } finally { setProgreso(null); }
  }

  async function buscar() {
    setBuscando(true); setAviso(""); setConsultado(true);
    try {
      const params: any = { desde, hasta };
      if (empSel === "__sin") params.sinAsignar = "1"; else if (empSel) params.usuarioId = empSel;
      const { data } = await api.get("/asistencia/checadas", { params });
      setChecadas(data.checadas ?? []);
      setAviso(data.aviso ?? (data.truncado ? "Hay más de 3,000 checadas en este rango: se muestran las primeras 3,000. Acota las fechas." : ""));
    } catch (e) { setChecadas([]); setAviso(msg(e, "No se pudo consultar.")); }
    finally { setBuscando(false); }
  }

  const stat = (n: number | string, l: string, c?: string) => (
    <div style={{ flex: "1 1 120px", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--border)", background: "var(--surface2)" }}>
      <div style={{ fontSize: "1.5rem", fontWeight: 800, color: c }}>{n}</div>
      <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: ".06em", color: "var(--text-muted)" }}>{l}</div>
    </div>
  );
  const pillTipo = (t: string) => <span className={`g-pill ${t === "entrada" ? "g-pill--green" : t === "salida" ? "g-pill--blue" : "g-pill--amber"}`}>{t}</span>;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Asistencia</h1>
          <p className="page-subtitle">Registro interno de checadas · los registros originales no se modifican</p>
        </div>
        <Segmentado value={tab} onChange={v => setTab(v as any)} opciones={[{ v: "importar", label: "Importar" }, { v: "resumen", label: "Resumen" }, { v: "horarios", label: "Horarios" }, { v: "checadas", label: "Checadas" }]} />
      </div>

      <div className="page-content">
        {tab === "importar" && (
          <>
            <div className="table-card" style={{ padding: 20 }}>
              <p className="table-card-title" style={{ marginBottom: 6 }}>Importar archivo de iVMS-4200</p>
              <p style={{ margin: "0 0 14px", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                Sube el <strong>“Informe de los registros originales”</strong> (.csv). Verás una vista previa antes de guardar. Puedes importar el mismo archivo o periodos que se traslapen: las checadas repetidas no se duplican.
              </p>
              <input ref={fileRef} type="file" accept=".csv,text/csv" style={{ display: "none" }}
                onChange={e => { const f = e.target.files?.[0]; if (f) elegirArchivo(f); }} />
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <button className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={cargandoPrev || !!progreso}>📎 Elegir archivo CSV</button>
                {archivo && <span style={{ fontSize: "0.85rem" }}>{archivo}</span>}
                {(preview || resultado || errImp) && !progreso && <button className="btn btn-secondary btn-sm" onClick={reiniciar}>Limpiar</button>}
              </div>
              {cargandoPrev && <p style={{ marginTop: 12, color: "var(--text-muted)" }}>Leyendo archivo…</p>}
              {errImp && <p className="alert" style={{ marginTop: 12 }}>{errImp}</p>}
            </div>

            {preview && (
              <div className="table-card" style={{ padding: 20, marginTop: 16 }}>
                <p className="table-card-title" style={{ marginBottom: 10 }}>Vista previa — {fmtFecha(preview.desde)} al {fmtFecha(preview.hasta)}</p>
                {preview.archivoYaImportado && (
                  <p className="alert" style={{ marginBottom: 12, background: "rgba(245,158,11,.12)", borderColor: "rgba(245,158,11,.4)", color: "var(--accent)" }}>
                    Este mismo archivo ya se importó el {new Date(preview.archivoYaImportado.fecha).toLocaleDateString("es-MX")}. Si lo confirmas, no se duplicará nada.
                  </p>
                )}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
                  {stat(preview.total, "Filas en el archivo")}
                  {stat(preview.nuevas, "Nuevas (se guardarán)", "var(--green)")}
                  {stat(preview.duplicadas, "Ya existentes (se omiten)")}
                  {stat(preview.totalInvalidas, "Inválidas", preview.totalInvalidas ? "var(--red)" : undefined)}
                </div>

                {preview.totalInvalidas > 0 && (
                  <p style={{ fontSize: "0.82rem", color: "var(--red)", marginBottom: 12 }}>
                    Filas que no se importarán: {preview.invalidas.slice(0, 5).map(i => `fila ${i.fila} (${i.motivo})`).join("; ")}{preview.totalInvalidas > 5 ? "…" : ""}
                  </p>
                )}

                <table>
                  <thead><tr><th>ID en checador</th><th>Nombre en el archivo</th><th style={{ textAlign: "right" }}>Checadas</th><th style={{ textAlign: "right" }}>Nuevas</th><th>Empleado en el sistema</th></tr></thead>
                  <tbody>
                    {preview.personas.map(p => (
                      <tr key={p.idPersona}>
                        <td style={{ fontFamily: "monospace" }}>{p.idPersona}</td>
                        <td>{p.nombreEnArchivo || "—"}</td>
                        <td style={{ textAlign: "right" }}>{p.filas}</td>
                        <td style={{ textAlign: "right" }}>{p.nuevas}</td>
                        <td>{p.usuario ? <span className="g-pill g-pill--green">✓ {p.usuario.nombre}</span> : <span className="g-pill g-pill--amber">Sin asignar</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {preview.sinEmpleado > 0 && (
                  <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: 10 }}>
                    {preview.sinEmpleado} ID(s) sin empleado: sus checadas <strong>se guardan igual</strong>. Asigna el “ID del checador” en <strong>Usuarios</strong> y quedarán relacionadas automáticamente, sin volver a importar.
                  </p>
                )}

                <div style={{ display: "flex", gap: 10, marginTop: 16, alignItems: "center", flexWrap: "wrap" }}>
                  <button className="btn btn-primary" onClick={confirmar} disabled={!!progreso || preview.validas === 0}>
                    {progreso ? `Guardando… ${progreso.hecho}/${progreso.total}` : `Confirmar importación (${preview.nuevas} nuevas)`}
                  </button>
                  <button className="btn btn-secondary" onClick={reiniciar} disabled={!!progreso}>Cancelar</button>
                </div>
              </div>
            )}

            {resultado && (
              <div className="table-card" style={{ padding: 20, marginTop: 16 }}>
                <p className="table-card-title" style={{ marginBottom: 10 }}>✅ Importación terminada</p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {stat(resultado.insertadas, "Checadas guardadas", "var(--green)")}
                  {stat(resultado.duplicadas, "Ya existían (omitidas)")}
                  {stat(resultado.invalidas, "Inválidas", resultado.invalidas ? "var(--red)" : undefined)}
                </div>
              </div>
            )}

            <div className="table-card" style={{ marginTop: 16 }}>
              <div className="table-card-header"><p className="table-card-title">Importaciones anteriores</p></div>
              {lotes.length === 0 ? <div className="empty-state"><p>Aún no hay importaciones.</p></div> : (
                <table>
                  <thead><tr><th>Fecha</th><th>Archivo</th><th>Periodo</th><th style={{ textAlign: "right" }}>Guardadas</th><th style={{ textAlign: "right" }}>Omitidas</th><th>Por</th></tr></thead>
                  <tbody>{lotes.map(l => (
                    <tr key={l._id}>
                      <td>{new Date(l.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" })}</td>
                      <td>{l.archivo || "—"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtFecha(l.desde)} – {fmtFecha(l.hasta)}</td>
                      <td style={{ textAlign: "right" }}>{l.insertadas}</td>
                      <td style={{ textAlign: "right" }}>{l.duplicadas}</td>
                      <td>{l.importadoPor?.nombre ?? "—"}</td>
                    </tr>))}</tbody>
                </table>
              )}
            </div>
          </>
        )}

        {tab === "resumen" && (
          <>
            <div className="table-card" style={{ padding: 20 }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
                <div style={{ flex: "2 1 260px", minWidth: 220 }}>
                  <label className="form-label">Empleado</label>
                  <Combobox value={empSel} onChange={v => setEmpSel(v)} clearable placeholder="Todos los empleados"
                    options={[
                      { value: "__sin", label: "⚠ Sin empleado asignado", sub: "IDs del checador que aún no están en Usuarios" },
                      ...empleados.map(e => ({ value: e._id, label: e.nombre, sub: e.idChecador ? `ID ${e.idChecador}` : "sin ID de checador" })),
                    ]} />
                </div>
                <div><label className="form-label">Desde</label><input type="date" className="form-input" value={desde} onChange={e => setDesde(e.target.value)} /></div>
                <div><label className="form-label">Hasta</label><input type="date" className="form-input" value={hasta} onChange={e => setHasta(e.target.value)} /></div>
                <button className="btn btn-primary" onClick={cargarResumen} disabled={cargandoRes || !desde || !hasta}>{cargandoRes ? "Generando…" : "Generar resumen"}</button>
              </div>
              <p style={{ margin: "12px 0 0", fontSize: "0.78rem", color: "var(--text-muted)" }}>
                “Por revisar” <strong>no es una falta</strong>: solo indica que falta una checada (puede ser un olvido). El sistema no inventa checadas ni descuenta nada. Los días sin ninguna checada no se listan.
              </p>
            </div>

            {avisoRes && <p className="alert" style={{ marginTop: 12 }}>{avisoRes}</p>}

            {totRes && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
                {stat(totRes.dias, "Días con checadas")}
                {stat(totRes.completo, "Completos", "var(--green)")}
                {stat(totRes.porRevisar, "Por revisar", totRes.porRevisar ? "var(--accent)" : undefined)}
                {stat(totRes.en_curso, "En curso (hoy)")}
              </div>
            )}

            {resConsultado && !avisoRes && (
              <div className="table-card" style={{ marginTop: 16 }}>
                <div className="table-card-header">
                  <p className="table-card-title">{filasRes.length} día{filasRes.length !== 1 ? "s" : ""}</p>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.82rem" }}>
                    <input type="checkbox" checked={soloRevisar} onChange={e => setSoloRevisar(e.target.checked)} /> Solo por revisar
                  </label>
                </div>
                {(() => {
                  const vis = soloRevisar ? filasRes.filter(f => f.porRevisar) : filasRes;
                  if (vis.length === 0) return <div className="empty-state"><span className="empty-icon">✅</span><p>{soloRevisar ? "Nada por revisar en este rango." : "Sin checadas en este rango."}</p></div>;
                  return (
                    <table>
                      <thead><tr><th>Empleado</th><th>Fecha</th><th>Horario</th><th>Entrada</th><th>Salida</th><th>Permanencia</th><th>Estado</th><th>Detalle</th></tr></thead>
                      <tbody>
                        {vis.map(f => {
                          const k = `${f.idPersona}|${f.fecha}`; const ui = ESTADO_UI[f.estado];
                          return (
                            <Fragment key={k}>
                              <tr style={{ cursor: "pointer" }} onClick={() => setAbierta(abierta === k ? null : k)}>
                                <td>{f.empleado ?? <span style={{ color: "var(--text-muted)" }}>{f.nombreEnArchivo || f.idPersona} (sin asignar)</span>}</td>
                                <td style={{ whiteSpace: "nowrap" }}>{diaSemana(f.fecha)} {fmtFecha(f.fecha)}</td>
                                <td style={{ fontSize: "0.8rem", whiteSpace: "nowrap" }}>
                                  {f.jornada?.tipo === "laborable" ? `${f.jornada.entrada}–${f.jornada.salida}`
                                    : f.jornada?.tipo === "descanso" ? <span className="g-pill g-pill--violet">Descanso</span>
                                    : f.jornada?.tipo === "no_laborable" ? <span style={{ color: "var(--text-muted)" }}>No laborable</span>
                                    : <span style={{ color: "var(--text-muted)" }}>Sin horario</span>}
                                </td>
                                <td style={{ fontFamily: "monospace" }}>{hhmm(f.primeraEntrada)}</td>
                                <td style={{ fontFamily: "monospace" }}>{hhmm(f.ultimaSalida)}</td>
                                <td>{fmtMin(f.permanenciaMin)}</td>
                                <td><span className={`g-pill ${ui.cls}`}>{ui.label}</span></td>
                                <td style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{f.motivo || "—"}</td>
                              </tr>
                              {abierta === k && (
                                <tr><td colSpan={8} style={{ background: "var(--surface2)", fontSize: "0.82rem" }}>
                                  <strong>Checadas originales ({f.totalChecadas}{f.repetidas ? `, ${f.repetidas} repetida${f.repetidas > 1 ? "s" : ""}` : ""}):</strong>{" "}
                                  {f.checadas.map((c, i) => (
                                    <span key={i} style={{ marginRight: 12, whiteSpace: "nowrap", opacity: c.repetida ? 0.5 : 1 }}>
                                      {c.hora} {c.tipo}{c.repetida ? " (repetida)" : ""}
                                    </span>
                                  ))}
                                </td></tr>
                              )}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  );
                })()}
              </div>
            )}
          </>
        )}

        {tab === "horarios" && <AsistenciaHorarios />}

        {tab === "checadas" && (
          <>
            <div className="table-card" style={{ padding: 20 }}>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
                <div style={{ flex: "2 1 260px", minWidth: 220 }}>
                  <label className="form-label">Empleado</label>
                  <Combobox value={empSel} onChange={v => setEmpSel(v)} clearable placeholder="Todos los empleados"
                    options={[
                      { value: "__sin", label: "⚠ Sin empleado asignado", sub: "IDs del checador que aún no están en Usuarios" },
                      ...empleados.map(e => ({ value: e._id, label: e.nombre, sub: e.idChecador ? `ID ${e.idChecador}` : "sin ID de checador" })),
                    ]} />
                </div>
                <div><label className="form-label">Desde</label><input type="date" className="form-input" value={desde} onChange={e => setDesde(e.target.value)} /></div>
                <div><label className="form-label">Hasta</label><input type="date" className="form-input" value={hasta} onChange={e => setHasta(e.target.value)} /></div>
                <button className="btn btn-primary" onClick={buscar} disabled={buscando || !desde || !hasta}>{buscando ? "Buscando…" : "Buscar"}</button>
              </div>
            </div>

            {aviso && <p className="alert" style={{ marginTop: 12 }}>{aviso}</p>}

            <div className="table-card" style={{ marginTop: 16 }}>
              <div className="table-card-header"><p className="table-card-title">{consultado ? `${checadas.length} checada${checadas.length !== 1 ? "s" : ""}` : "Checadas"}</p></div>
              {!consultado ? <div className="empty-state"><p>Elige empleado y fechas, y da clic en Buscar.</p></div>
                : checadas.length === 0 ? <div className="empty-state"><span className="empty-icon">🕒</span><p>Sin checadas en este rango.</p></div> : (
                <table>
                  <thead><tr><th>Fecha</th><th>Hora</th><th>Tipo</th><th>Empleado</th><th>ID</th><th>Punto de verificación</th></tr></thead>
                  <tbody>{checadas.map(c => (
                    <tr key={c._id}>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtFecha(c.fechaLocal)}</td>
                      <td style={{ fontFamily: "monospace" }}>{c.horaLocal}</td>
                      <td title={c.estado}>{pillTipo(c.tipo)}</td>
                      <td>{c.empleado ?? <span style={{ color: "var(--text-muted)" }}>{c.nombreEnArchivo || "Sin asignar"}</span>}</td>
                      <td style={{ fontFamily: "monospace", color: "var(--text-muted)" }}>{c.idPersona}</td>
                      <td style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{c.puntoVerificacion || "—"}</td>
                    </tr>))}</tbody>
                </table>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}