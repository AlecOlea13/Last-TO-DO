// src/pages/ReportesCliente.tsx
// Reportes, quejas y reclamaciones de clientes.
//  · Cliente: registra y da seguimiento a los suyos.
//  · Developer/Gerencia: atiende (responsable, acción, respuesta, cierre), ve bitácora y registra la revisión mensual.
//  · Usuario con permiso "auditoria" (Dicka): solo lectura de todo.
import { useEffect, useMemo, useState, useRef } from "react";
import { api } from "../api";

const CLOUDINARY_URL = "https://api.cloudinary.com/v1_1/dijxgoytw/image/upload";
const UPLOAD_PRESET  = "pipsa productos";

type Monta = { _id: string; numeroEconomico: string; marca: string; modelo?: string };
type Hist = { fecha: string; usuario?: { nombre: string } | null; evento: string; nota?: string };
type Reporte = {
  _id: string; folio: string; tipo?: "reporte" | "queja" | "reclamacion";
  cliente?: { nombre: string }; creadoPor?: { nombre: string };
  montacargas?: { _id: string; numeroEconomico: string; marca: string; modelo?: string };
  descripcion: string; foto?: string; estatus: "abierto" | "en_proceso" | "cerrado"; notaInterna?: string;
  responsable?: { _id: string; nombre: string } | null; accionTomada?: string; respuestaCliente?: string;
  fechaAtencion?: string | null; fechaCierre?: string | null; historial?: Hist[]; dias?: number; createdAt: string;
};
type Resumen = { total: number; abiertas: number; enProceso: number; cerradas: number; promedioCierreDias: number | null; abiertasMas15d: number; porTipo: { reporte: number; queja: number; reclamacion: number } };
type Revision = { _id: string; mes: string; createdAt: string; revisadoPor?: { nombre: string }; observaciones?: string; abiertas: number; enProceso: number; cerradasEnMes: number; nuevasEnMes: number; abiertasMas15d: number; promedioCierreDias: number | null };

const ESTATUS_BADGE: Record<string, string> = { abierto: "badge-red", en_proceso: "badge-amber", cerrado: "badge-gray" };
const ESTATUS_LABEL: Record<string, string> = { abierto: "Abierto", en_proceso: "En proceso", cerrado: "Cerrado" };
const TIPO_LABEL: Record<string, string> = { reporte: "Reporte", queja: "Queja", reclamacion: "Reclamación" };
const msgErr = (e: any, d: string) => e?.response?.data?.message ?? e?.message ?? d;
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const fmtHora = (d: string) => new Date(d).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const tipoDe = (r: Reporte) => r.tipo ?? "reporte";

function descargarCsv(rows: Reporte[]) {
  const esc = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Folio", "Tipo", "Fecha", "Cliente", "Equipo", "Descripción", "Responsable", "Estatus", "Primera atención", "Acción tomada", "Respuesta al cliente", "Fecha de cierre", "Días"];
  const lines = [head.join(",")].concat(rows.map(r => [
    r.folio, TIPO_LABEL[tipoDe(r)], fmt(r.createdAt), r.cliente?.nombre, r.montacargas ? `#${r.montacargas.numeroEconomico} ${r.montacargas.marca}` : "",
    r.descripcion, r.responsable?.nombre, ESTATUS_LABEL[r.estatus], fmt(r.fechaAtencion), r.accionTomada, r.respuestaCliente, fmt(r.fechaCierre), r.dias,
  ].map(esc).join(",")));
  const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = `quejas_y_reportes_${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function ReportesCliente() {
  const rol = localStorage.getItem("rol") ?? "";
  const permisos: string[] = (() => { try { return JSON.parse(localStorage.getItem("permisos") ?? "[]"); } catch { return []; } })();
  const auditor = rol === "cliente" && permisos.includes("auditoria");       // solo lectura
  const esCliente = rol === "cliente" && !auditor;
  const puedeGestionar = ["developer", "gerencia"].includes(rol);
  const verIndicadores = puedeGestionar || auditor;

  const [reportes, setReportes] = useState<Reporte[]>([]);
  const [montas, setMontas] = useState<Monta[]>([]);
  const [resp, setResp] = useState<{ _id: string; nombre: string }[]>([]);
  const [res, setRes] = useState<Resumen | null>(null);
  const [revs, setRevs] = useState<Revision[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [detalle, setDetalle] = useState<Reporte | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const fotoRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [filtroTipo, setFiltroTipo] = useState(""); const [filtroEst, setFiltroEst] = useState("");
  const [verRevisiones, setVerRevisiones] = useState(false);
  const [obsRev, setObsRev] = useState(""); const [avisoRev, setAvisoRev] = useState("");

  const [form, setForm] = useState({ tipo: "reporte", montacargasId: "", descripcion: "", foto: "" });
  const [edit, setEdit] = useState({ estatus: "abierto", responsable: "", accionTomada: "", respuestaCliente: "", notaInterna: "" });

  useEffect(() => { load(); }, []);

  async function load() {
    try {
      const { data } = await api.get("/reportes-cliente");
      setReportes(data);
      if (esCliente) setMontas((await api.get("/reportes-cliente/mis-montacargas")).data);
      if (puedeGestionar) setResp((await api.get("/reportes-cliente/responsables")).data);
      if (verIndicadores) {
        const [r, v] = await Promise.all([api.get("/reportes-cliente/resumen"), api.get("/reportes-cliente/revisiones")]);
        setRes(r.data); setRevs(v.data);
      }
    } catch {}
    finally { setLoading(false); }
  }

  async function crearReporte() {
    if (!form.descripcion.trim()) return;
    setSaving(true);
    try {
      await api.post("/reportes-cliente", { tipo: form.tipo, descripcion: form.descripcion.trim(), montacargasId: form.montacargasId || undefined, foto: form.foto || undefined });
      setModal(false); setForm({ tipo: "reporte", montacargasId: "", descripcion: "", foto: "" }); await load();
    } catch (e: any) { alert(msgErr(e, "Error al crear")); }
    finally { setSaving(false); }
  }

  function abrir(r: Reporte) {
    setDetalle(r); setError("");
    setEdit({ estatus: r.estatus, responsable: r.responsable?._id ?? "", accionTomada: r.accionTomada ?? "", respuestaCliente: r.respuestaCliente ?? "", notaInterna: r.notaInterna ?? "" });
  }

  async function guardar() {
    if (!detalle) return;
    setSaving(true); setError("");
    try {
      await api.put(`/reportes-cliente/${detalle._id}`, edit);
      setDetalle(null); await load();
    } catch (e) { setError(msgErr(e, "Error al actualizar")); }
    finally { setSaving(false); }
  }

  async function registrarRevision() {
    setAvisoRev("");
    try { await api.post("/reportes-cliente/revisiones", { observaciones: obsRev }); setObsRev(""); setAvisoRev("Revisión del mes registrada."); await load(); }
    catch (e) { setAvisoRev(msgErr(e, "No se pudo registrar.")); }
  }

  async function subirFoto(file: File) {
    setUploadingFoto(true);
    try {
      const fd = new FormData(); fd.append("file", file); fd.append("upload_preset", UPLOAD_PRESET);
      const r = await fetch(CLOUDINARY_URL, { method: "POST", body: fd }); const data = await r.json();
      setForm(p => ({ ...p, foto: data.secure_url }));
    } catch { alert("Error al subir foto"); }
    finally { setUploadingFoto(false); }
  }

  const visibles = useMemo(() => reportes.filter(r => (!filtroTipo || tipoDe(r) === filtroTipo) && (!filtroEst || r.estatus === filtroEst)), [reportes, filtroTipo, filtroEst]);
  const formal = detalle ? tipoDe(detalle) !== "reporte" : false;
  const nombreCliente = localStorage.getItem("nombre") ?? "Cliente";
  const stat = (v: string | number, l: string, c?: string) => (
    <div className="stat-card" style={{ minWidth: 130, flex: "1 1 130px" }}><p className="stat-card-value" style={c ? { color: c } : undefined}>{v}</p><p className="stat-card-label">{l}</p></div>
  );

  if (loading) return <div className="loading-state"><div className="spinner" /></div>;

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{esCliente ? `Reportes y quejas de ${nombreCliente.split(" ")[0]}` : "Quejas, reclamaciones y reportes"}</h1>
          <p className="page-subtitle">{auditor ? "Vista de solo lectura · " : ""}{reportes.length} registrado{reportes.length !== 1 ? "s" : ""}</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {!esCliente && <button className="btn btn-secondary" disabled={!visibles.length} onClick={() => descargarCsv(visibles)}>⬇ Excel</button>}
          {esCliente && <button className="btn btn-primary" onClick={() => { setForm({ tipo: "reporte", montacargasId: "", descripcion: "", foto: "" }); setModal(true); }}>+ Nuevo</button>}
        </div>
      </div>

      <div className="page-content">
        {verIndicadores && res && (
          <>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
              {stat(res.abiertas, "Abiertos", res.abiertas ? "var(--red)" : undefined)}
              {stat(res.enProceso, "En proceso", res.enProceso ? "var(--accent)" : undefined)}
              {stat(res.cerradas, "Cerrados", "var(--green)")}
              {stat(res.promedioCierreDias == null ? "—" : `${res.promedioCierreDias} d`, "Tiempo prom. de cierre")}
              {stat(res.abiertasMas15d, "Abiertos > 15 días", res.abiertasMas15d ? "var(--red)" : undefined)}
            </div>
            <div className="table-card" style={{ padding: 16, marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div><strong>Revisión mensual</strong><br /><span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                  {revs[0] ? `Última: ${revs[0].mes} por ${revs[0].revisadoPor?.nombre ?? "—"}` : "Aún no hay revisiones registradas"}</span></div>
                <button className="btn btn-ghost" onClick={() => setVerRevisiones(v => !v)}>{verRevisiones ? "Ocultar" : "Ver historial"}</button>
              </div>
              {puedeGestionar && (
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  <input className="form-input" style={{ flex: "1 1 260px" }} maxLength={1000} placeholder="Observaciones de la revisión (opcional)" value={obsRev} onChange={e => setObsRev(e.target.value)} />
                  <button className="btn btn-primary" onClick={registrarRevision}>Registrar revisión de este mes</button>
                </div>
              )}
              {avisoRev && <p style={{ margin: "8px 0 0", fontSize: "0.82rem", color: "var(--text-muted)" }}>{avisoRev}</p>}
              {verRevisiones && (revs.length === 0 ? <p style={{ margin: "12px 0 0", fontSize: "0.85rem" }}>Sin revisiones.</p> : (
                <table style={{ marginTop: 12 }}>
                  <thead><tr><th>Mes</th><th>Registró</th><th>Abiertos</th><th>En proceso</th><th>Nuevos</th><th>Cerrados</th><th>&gt; 15 d</th><th>Prom. cierre</th><th>Observaciones</th></tr></thead>
                  <tbody>{revs.map(v => (
                    <tr key={v._id}><td>{v.mes}</td><td>{v.revisadoPor?.nombre ?? "—"}<br /><span style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{fmt(v.createdAt)}</span></td>
                      <td>{v.abiertas}</td><td>{v.enProceso}</td><td>{v.nuevasEnMes}</td><td>{v.cerradasEnMes}</td><td>{v.abiertasMas15d}</td>
                      <td>{v.promedioCierreDias == null ? "—" : `${v.promedioCierreDias} d`}</td><td style={{ fontSize: "0.8rem" }}>{v.observaciones || "—"}</td></tr>))}
                  </tbody>
                </table>
              ))}
            </div>
          </>
        )}

        {reportes.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">📝</span>
            <p>{esCliente ? "Aún no has registrado nada." : "Sin registros."}</p>
            {esCliente && <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => setModal(true)}>Crear el primero</button>}
          </div>
        ) : (
          <div className="table-card">
            <div className="table-card-header">
              <p className="table-card-title">{visibles.length} de {reportes.length}</p>
              <div style={{ display: "flex", gap: 8 }}>
                <select className="form-select" value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}><option value="">Todos los tipos</option><option value="reporte">Reportes</option><option value="queja">Quejas</option><option value="reclamacion">Reclamaciones</option></select>
                <select className="form-select" value={filtroEst} onChange={e => setFiltroEst(e.target.value)}><option value="">Todos los estatus</option><option value="abierto">Abiertos</option><option value="en_proceso">En proceso</option><option value="cerrado">Cerrados</option></select>
              </div>
            </div>
            <table>
              <thead><tr><th>Folio</th><th>Tipo</th><th>Fecha</th>{!esCliente && <th>Cliente</th>}<th>Descripción</th>{!esCliente && <th>Responsable</th>}<th>Estatus</th>{!esCliente && <th>Días</th>}<th></th></tr></thead>
              <tbody>
                {visibles.map(r => (
                  <tr key={r._id}>
                    <td style={{ fontFamily: "var(--font-head)", fontWeight: 700 }}>{r.folio}</td>
                    <td style={{ fontSize: "0.82rem" }}>{TIPO_LABEL[tipoDe(r)]}</td>
                    <td style={{ color: "var(--text-muted)", fontSize: "0.82rem" }}>{fmt(r.createdAt)}</td>
                    {!esCliente && <td>{r.cliente?.nombre ?? "—"}</td>}
                    <td style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.descripcion}</td>
                    {!esCliente && <td style={{ fontSize: "0.82rem" }}>{r.responsable?.nombre ?? "—"}</td>}
                    <td><span className={`badge ${ESTATUS_BADGE[r.estatus]}`}>{ESTATUS_LABEL[r.estatus]}</span></td>
                    {!esCliente && <td style={{ fontSize: "0.82rem", color: r.estatus !== "cerrado" && (r.dias ?? 0) > 15 ? "var(--red)" : undefined }}>{r.dias ?? "—"}</td>}
                    <td><button className="btn btn-secondary btn-sm" onClick={() => abrir(r)}>👁️ Ver</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Nuevo ── */}
      {modal && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setModal(false)}>
          <div className="modal" style={{ maxWidth: 480 }}>
            <button className="modal-close" onClick={() => setModal(false)}>✕</button>
            <h2 className="modal-title">📝 Nuevo registro</h2>
            <div className="form-grid">
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">¿Qué quieres registrar?</label>
                <select className="form-select" value={form.tipo} onChange={e => setForm(p => ({ ...p, tipo: e.target.value }))}>
                  <option value="reporte">Reporte de servicio o falla</option><option value="queja">Queja</option><option value="reclamacion">Reclamación</option>
                </select>
              </div>
              {montas.length > 0 && (
                <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                  <label className="form-label">Montacargas (opcional)</label>
                  <select className="form-select" value={form.montacargasId} onChange={e => setForm(p => ({ ...p, montacargasId: e.target.value }))}>
                    <option value="">Sin equipo específico</option>
                    {montas.map(m => <option key={m._id} value={m._id}>#{m.numeroEconomico} — {m.marca} {m.modelo ?? ""}</option>)}
                  </select>
                </div>
              )}
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">Descripción *</label>
                <textarea className="form-textarea" rows={4} value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))} placeholder="Describe qué ocurrió..." />
              </div>
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">Foto (opcional)</label>
                <div onClick={() => fotoRef.current?.click()} style={{ border: "2px dashed var(--border)", borderRadius: "var(--radius-sm)", padding: 16, textAlign: "center", cursor: "pointer", background: "var(--surface2)" }}>
                  {form.foto ? <img src={form.foto} alt="foto" style={{ maxHeight: 140, borderRadius: 6, objectFit: "cover" }} />
                    : uploadingFoto ? <div className="spinner" style={{ width: 24, height: 24, margin: "auto" }} />
                    : <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-muted)" }}>📷 Toca para adjuntar una foto</p>}
                </div>
                <input ref={fotoRef} type="file" accept="image/*" capture="environment" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) subirFoto(f); }} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button className="btn btn-primary" onClick={crearReporte} disabled={saving || !form.descripcion.trim()}>{saving ? "Enviando..." : "Enviar"}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Detalle ── */}
      {detalle && (
        <div className="modal-overlay" onClick={e => e.target === e.currentTarget && setDetalle(null)}>
          <div className="modal" style={{ maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}>
            <button className="modal-close" onClick={() => setDetalle(null)}>✕</button>
            <h2 className="modal-title">📝 {detalle.folio} · {TIPO_LABEL[tipoDe(detalle)]}</h2>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginBottom: 12 }}>
              {detalle.cliente?.nombre ?? "—"} · {fmt(detalle.createdAt)}{detalle.fechaCierre ? ` · Cerrado ${fmt(detalle.fechaCierre)} (${detalle.dias} d)` : ""}
            </p>
            {detalle.montacargas && <div style={{ background: "var(--surface2)", borderRadius: 8, padding: "10px 14px", marginBottom: 12, fontSize: "0.85rem" }}>🏗️ #{detalle.montacargas.numeroEconomico} — {detalle.montacargas.marca} {detalle.montacargas.modelo ?? ""}</div>}
            <div style={{ background: "var(--surface2)", borderRadius: 8, padding: "12px 14px", marginBottom: 12, fontSize: "0.88rem", lineHeight: 1.6 }}>{detalle.descripcion}</div>
            {detalle.foto && <img src={detalle.foto} alt="foto" style={{ width: "100%", maxHeight: 220, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)", marginBottom: 14 }} />}

            {puedeGestionar ? (
              <>
                <div className="form-group"><label className="form-label">Estatus</label>
                  <select className="form-select" value={edit.estatus} onChange={e => setEdit(p => ({ ...p, estatus: e.target.value }))}>
                    <option value="abierto">Abierto</option><option value="en_proceso">En proceso</option><option value="cerrado">Cerrado</option></select></div>
                <div className="form-group"><label className="form-label">Responsable{formal ? " *" : ""}</label>
                  <select className="form-select" value={edit.responsable} onChange={e => setEdit(p => ({ ...p, responsable: e.target.value }))}>
                    <option value="">— Sin asignar —</option>{resp.map(u => <option key={u._id} value={u._id}>{u.nombre}</option>)}</select></div>
                <div className="form-group"><label className="form-label">Acción tomada{formal ? " * (obligatoria para cerrar)" : ""}</label>
                  <textarea className="form-textarea" rows={2} maxLength={1000} value={edit.accionTomada} onChange={e => setEdit(p => ({ ...p, accionTomada: e.target.value }))} placeholder="Qué se hizo para resolverlo" /></div>
                <div className="form-group"><label className="form-label">Respuesta al cliente{formal ? " * (obligatoria para cerrar)" : ""}</label>
                  <textarea className="form-textarea" rows={2} maxLength={1000} value={edit.respuestaCliente} onChange={e => setEdit(p => ({ ...p, respuestaCliente: e.target.value }))} placeholder="Qué se le respondió al cliente" /></div>
                <div className="form-group"><label className="form-label">Nota interna</label>
                  <textarea className="form-textarea" rows={2} value={edit.notaInterna} onChange={e => setEdit(p => ({ ...p, notaInterna: e.target.value }))} /></div>
                {error && <p className="alert">{error}</p>}
              </>
            ) : (
              <>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
                  <span className={`badge ${ESTATUS_BADGE[detalle.estatus]}`}>{ESTATUS_LABEL[detalle.estatus]}</span>
                  {detalle.responsable && !esCliente && <span style={{ fontSize: "0.82rem" }}>Responsable: <strong>{detalle.responsable.nombre}</strong></span>}
                </div>
                {!esCliente && detalle.accionTomada && <div style={{ background: "var(--surface2)", borderRadius: 8, padding: "10px 14px", marginBottom: 10, fontSize: "0.85rem" }}><strong>Acción tomada:</strong> {detalle.accionTomada}</div>}
                {detalle.respuestaCliente && <div style={{ background: "var(--surface2)", borderRadius: 8, padding: "10px 14px", marginBottom: 10, fontSize: "0.85rem" }}><strong>Respuesta:</strong> {detalle.respuestaCliente}</div>}
                {detalle.notaInterna && <div style={{ background: "var(--surface2)", borderRadius: 8, padding: "10px 14px", fontSize: "0.85rem", color: "var(--text-muted)" }}>💬 {detalle.notaInterna}</div>}
              </>
            )}

            {!esCliente && (detalle.historial?.length ?? 0) > 0 && (
              <div style={{ marginTop: 14 }}>
                <p style={{ margin: "0 0 6px", fontSize: "0.72rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: ".06em", fontWeight: 700 }}>Bitácora</p>
                {detalle.historial!.map((h, i) => (
                  <p key={i} style={{ margin: "0 0 4px", fontSize: "0.8rem" }}><span style={{ color: "var(--text-muted)" }}>{fmtHora(h.fecha)}</span> · {h.evento}{h.usuario?.nombre ? ` — ${h.usuario.nombre}` : ""}</p>
                ))}
              </div>
            )}

            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setDetalle(null)}>Cerrar</button>
              {puedeGestionar && <button className="btn btn-primary" onClick={guardar} disabled={saving}>{saving ? "Guardando..." : "Guardar cambios"}</button>}
            </div>
          </div>
        </div>
      )}
    </>
  );
}