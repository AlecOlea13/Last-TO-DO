// src/pages/Encuestas.tsx
// Encuestas de satisfacción: generales (por cliente, cada cierto tiempo) y por servicio.
// Administración: crea encuestas, copia el link o lo envía por correo, ve resultados y anota acciones derivadas.
// Usuarios con permiso "auditoria" (p. ej. Dicka): solo lectura — ven el formato, las encuestas y sus resultados.
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Combobox } from "../components/GlassUI";

// ← Edita aquí si cambian
const RESPONSABLE = "Tania González";
const PERIODICIDAD = "Mínimo una vez al año";

type Cli = { _id: string; nombre: string; email?: string };
type Enc = {
  _id: string; tipo?: "servicio" | "general"; estatus: "pendiente" | "respondida" | "expirada"; periodo?: string; nota?: string; token?: string;
  cliente?: { nombre: string; email?: string; telefono?: string } | null; servicio?: { folio?: string; problema?: string } | null; tecnicoAsignado?: { nombre: string } | null;
  emailEnviado?: string; fechaEnvio?: string; fechaRespuesta?: string; createdAt: string;
  p1_atencion?: number; p2_tiempoAcordado?: string; p3_satisfaccion?: number; p4_comunicacion?: string; p5_general?: number;
  comentarios?: string; recomendaria?: boolean; accionesDerivadas?: string; accionesEn?: string;
};
type Resumen = { total: number; respondidas: number; pendientes: number; tasaRespuesta: number; tasaRecomendacion: number; promedios: { atencion: number; satisfaccion: number; general: number } | null };

const PREG_GENERAL = [
  "¿Cómo calificarías la atención y el trato de nuestro personal? (1 a 5 estrellas)",
  "¿Nuestros servicios se realizan en el tiempo acordado? (Sí / Parcialmente / No)",
  "¿Qué tan satisfecho estás con la calidad de nuestros servicios y equipos? (1 a 5 estrellas)",
  "¿Te explicamos con claridad el trabajo que realizamos? (Sí / Parcialmente / No)",
  "¿Cómo calificarías a Pipsa Montacargas en general? (1 a 5 estrellas)",
  "Comentarios adicionales (opcional)",
  "¿Recomendarías Pipsa Montacargas a otras empresas? (Sí / No)",
];
const PREG_SERVICIO = [
  "¿Cómo calificarías la atención de nuestro técnico? (1 a 5 estrellas)",
  "¿El servicio se realizó en el tiempo acordado? (Sí / Parcialmente / No)",
  "¿Quedaste satisfecho con la solución al problema de tu equipo? (1 a 5 estrellas)",
  "¿El técnico te explicó claramente el trabajo realizado? (Sí / Parcialmente / No)",
  "¿Cómo calificarías el servicio en general? (1 a 5 estrellas)",
  "Comentarios adicionales (opcional)",
  "¿Recomendarías Pipsa Montacargas a otras empresas? (Sí / No)",
];

const msg = (e: any, d: string) => e?.response?.data?.message ?? e?.message ?? d;
const fmt = (f?: string) => (f ? new Date(f).toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—");
const estrellas = (n?: number) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "—");
const OPC: Record<string, string> = { si: "Sí", no: "No", parcialmente: "Parcialmente" };
const esGeneral = (e: Enc) => e.tipo === "general";
const ref = (e: Enc) => (esGeneral(e) ? e.periodo || "General" : e.servicio?.folio || "—");
const ESTATUS_UI: Record<string, { l: string; c: string }> = { pendiente: { l: "Pendiente", c: "g-pill--amber" }, respondida: { l: "Respondida", c: "g-pill--green" }, expirada: { l: "Expirada", c: "g-pill--static" } };

function csv(rows: Enc[]) {
  const esc = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const head = ["Tipo", "Cliente", "Folio / Periodo", "Enviada", "Respondida", "Estatus", "Atención", "¿Tiempo acordado?", "Satisfacción", "¿Explicó el trabajo?", "General", "¿Recomienda?", "Comentarios", "Acciones derivadas"];
  const lines = [head.join(",")].concat(rows.map(e => [
    esGeneral(e) ? "General" : "Por servicio", e.cliente?.nombre, ref(e), fmt(e.fechaEnvio), fmt(e.fechaRespuesta), ESTATUS_UI[e.estatus]?.l,
    e.p1_atencion, OPC[e.p2_tiempoAcordado ?? ""] ?? "", e.p3_satisfaccion, OPC[e.p4_comunicacion ?? ""] ?? "", e.p5_general,
    e.recomendaria == null ? "" : e.recomendaria ? "Sí" : "No", e.comentarios, e.accionesDerivadas,
  ].map(esc).join(",")));
  const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = `encuestas_${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function Encuestas() {
  const soloLectura = localStorage.getItem("rol") === "cliente";
  const [lista, setLista] = useState<Enc[]>([]);
  const [res, setRes] = useState<Resumen | null>(null);
  const [tipo, setTipo] = useState("");
  const [estatus, setEstatus] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [verFormato, setVerFormato] = useState(false);
  const [detalle, setDetalle] = useState<Enc | null>(null);
  const [acciones, setAcciones] = useState(""); const [guardandoAcc, setGuardandoAcc] = useState(false); const [avisoAcc, setAvisoAcc] = useState("");

  // Nueva encuesta
  const [nueva, setNueva] = useState(false);
  const [clientes, setClientes] = useState<Cli[]>([]);
  const [clienteId, setClienteId] = useState("");
  const [periodo, setPeriodo] = useState(`Anual ${new Date().getFullYear()}`);
  const [nota, setNota] = useState("");
  const [correo, setCorreo] = useState("");
  const [creando, setCreando] = useState(false);
  const [errNueva, setErrNueva] = useState("");
  const [creada, setCreada] = useState<{ link: string; correoEnviado: boolean; emailEnviado?: string | null; reutilizada?: boolean; aviso?: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [aviso, setAviso] = useState("");

  async function cargar() {
    setCargando(true); setError("");
    try {
      const params: any = {}; if (tipo) params.tipo = tipo; if (estatus) params.estatus = estatus;
      const [l, r] = await Promise.all([api.get("/encuestas", { params }), api.get("/encuestas/resumen")]);
      setLista(l.data ?? []); setRes(r.data ?? null);
    } catch (e) { setError(msg(e, "No se pudieron cargar las encuestas.")); }
    finally { setCargando(false); }
  }
  useEffect(() => { cargar(); }, [tipo, estatus]);

  async function abrirNueva() {
    setNueva(true); setCreada(null); setErrNueva(""); setClienteId(""); setCorreo(""); setNota(""); setCopiado(false);
    if (!clientes.length) { try { setClientes((await api.get("/clientes")).data ?? []); } catch {} }
  }
  const cliSel = useMemo(() => clientes.find(c => c._id === clienteId), [clientes, clienteId]);
  useEffect(() => { setCorreo(cliSel?.email ?? ""); }, [cliSel]);

  async function crear(enviar: boolean) {
    setErrNueva("");
    if (!clienteId) return setErrNueva("Elige al cliente.");
    if (enviar && !correo.trim()) return setErrNueva("Escribe el correo al que se enviará.");
    setCreando(true);
    try {
      const { data } = await api.post("/encuestas/general", { clienteId, periodo: periodo.trim(), nota: nota.trim(), emailDestino: correo.trim() || undefined, enviar });
      setCreada(data); cargar();
    } catch (e) { setErrNueva(msg(e, "No se pudo crear la encuesta.")); }
    finally { setCreando(false); }
  }
  async function copiar(link: string) {
    try { await navigator.clipboard.writeText(link); setCopiado(true); setTimeout(() => setCopiado(false), 2000); }
    catch { window.prompt("Copia el link:", link); }
  }
  async function reenviar(e: Enc) {
    const para = window.prompt("¿A qué correo se envía?", e.cliente?.email ?? e.emailEnviado ?? "");
    if (!para) return;
    try { await api.post(`/encuestas/${e._id}/enviar-correo`, { emailDestino: para }); setAviso(`Encuesta enviada a ${para}.`); cargar(); }
    catch (er) { setAviso(msg(er, "No se pudo enviar.")); }
  }
  async function abrir(e: Enc) {
    setDetalle(e); setAcciones(e.accionesDerivadas ?? ""); setAvisoAcc("");
    try { const { data } = await api.get(`/encuestas/${e._id}`); setDetalle(data); setAcciones(data.accionesDerivadas ?? ""); } catch {}
  }
  async function guardarAcc() {
    if (!detalle) return; setGuardandoAcc(true); setAvisoAcc("");
    try { await api.put(`/encuestas/${detalle._id}/acciones`, { accionesDerivadas: acciones }); setAvisoAcc("Guardado."); cargar(); }
    catch (e) { setAvisoAcc(msg(e, "No se pudo guardar.")); } finally { setGuardandoAcc(false); }
  }

  const stat = (v: string | number, l: string, c?: string) => (
    <div className="stat-card" style={{ minWidth: 140, flex: "1 1 140px" }}>
      <p className="stat-card-value" style={c ? { color: c } : undefined}>{v}</p><p className="stat-card-label">{l}</p>
    </div>
  );

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">Encuestas de satisfacción</h1>
          <p className="page-subtitle">{soloLectura ? "Vista de solo lectura" : "Genera un link por cliente y mándalo tú o por correo"}</p>
        </div>
        {!soloLectura && <button className="btn btn-primary" onClick={abrirNueva}>+ Nueva encuesta</button>}
      </div>

      <div className="page-content">
        {/* Formato, responsable y periodicidad (lo que pide la auditoría) */}
        <div className="table-card" style={{ padding: 18, marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 28, flexWrap: "wrap", fontSize: "0.86rem" }}>
              <div><span style={{ color: "var(--text-muted)", fontSize: "0.72rem", textTransform: "uppercase" }}>Responsable de aplicación</span><br /><strong>{RESPONSABLE}</strong></div>
              <div><span style={{ color: "var(--text-muted)", fontSize: "0.72rem", textTransform: "uppercase" }}>Periodicidad</span><br /><strong>{PERIODICIDAD}</strong></div>
            </div>
            <button className="btn btn-ghost" onClick={() => setVerFormato(v => !v)}>{verFormato ? "Ocultar formato" : "Ver formato de la encuesta"}</button>
          </div>
          {verFormato && (
            <div style={{ display: "flex", gap: 32, flexWrap: "wrap", marginTop: 16, fontSize: "0.84rem" }}>
              {([["Encuesta general (por cliente, periódica)", PREG_GENERAL], ["Encuesta por servicio (al cerrar un servicio)", PREG_SERVICIO]] as const).map(([t, ps]) => (
                <div key={t} style={{ flex: "1 1 320px" }}>
                  <p style={{ margin: "0 0 8px", fontWeight: 700 }}>{t}</p>
                  <ol style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>{ps.map((p, i) => <li key={i}>{p}</li>)}</ol>
                </div>
              ))}
            </div>
          )}
        </div>

        {res && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
            {stat(res.total, "Encuestas")}
            {stat(res.respondidas, "Respondidas", "var(--green)")}
            {stat(res.pendientes, "Pendientes", res.pendientes ? "var(--accent)" : undefined)}
            {stat(`${res.tasaRespuesta}%`, "Tasa de respuesta")}
            {stat(res.promedios ? `${res.promedios.general}/5` : "—", "Calificación general")}
            {stat(`${res.tasaRecomendacion}%`, "Recomendarían")}
          </div>
        )}

        {aviso && <p className="alert" style={{ marginBottom: 12 }}>{aviso}</p>}
        {error && <p className="alert" style={{ marginBottom: 12 }}>{error}</p>}

        <div className="table-card">
          <div className="table-card-header">
            <p className="table-card-title">{lista.length} encuesta{lista.length !== 1 ? "s" : ""}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select className="form-input" value={tipo} onChange={e => setTipo(e.target.value)}><option value="">Todos los tipos</option><option value="general">Generales</option><option value="servicio">Por servicio</option></select>
              <select className="form-input" value={estatus} onChange={e => setEstatus(e.target.value)}><option value="">Todos los estatus</option><option value="respondida">Respondidas</option><option value="pendiente">Pendientes</option></select>
              <button className="btn btn-ghost" disabled={!lista.length} onClick={() => csv(lista)}>⬇ Excel</button>
            </div>
          </div>
          {cargando ? <div className="empty-state"><p>Cargando…</p></div> : lista.length === 0 ? (
            <div className="empty-state"><span className="empty-icon">⭐</span><p>No hay encuestas con estos filtros.</p></div>
          ) : (
            <table>
              <thead><tr><th>Tipo</th><th>Cliente</th><th>Folio / Periodo</th><th>Enviada</th><th>Respondida</th><th>Estatus</th><th>General</th><th></th></tr></thead>
              <tbody>
                {lista.map(e => (
                  <tr key={e._id}>
                    <td>{esGeneral(e) ? <span className="g-pill g-pill--violet">General</span> : <span className="g-pill g-pill--blue">Servicio</span>}</td>
                    <td>{e.cliente?.nombre ?? "—"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{ref(e)}</td>
                    <td>{fmt(e.fechaEnvio)}</td>
                    <td>{fmt(e.fechaRespuesta)}</td>
                    <td><span className={`g-pill ${ESTATUS_UI[e.estatus]?.c}`}>{ESTATUS_UI[e.estatus]?.l}</span></td>
                    <td style={{ color: "#f0b800", whiteSpace: "nowrap" }}>{estrellas(e.p5_general)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {e.estatus === "respondida" && <button className="btn btn-secondary btn-sm" onClick={() => abrir(e)}>Ver</button>}
                      {!soloLectura && e.estatus === "pendiente" && esGeneral(e) && e.token && (<>
                        <button className="btn btn-ghost btn-sm" onClick={() => copiar(`${window.location.origin}/encuesta/${e.token}`)}>Copiar link</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => reenviar(e)}>Enviar por correo</button>
                      </>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Nueva encuesta ── */}
      {nueva && (
        <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) setNueva(false); }}>
          <div className="modal" style={{ maxWidth: 520 }}>
            <button className="modal-close" onClick={() => setNueva(false)}>✕</button>
            <h2 className="modal-title">Nueva encuesta de satisfacción</h2>
            {!creada ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div><label className="form-label">Cliente</label>
                  <Combobox value={clienteId} onChange={v => setClienteId(v)} clearable placeholder="Elige al cliente"
                    options={clientes.map(c => ({ value: c._id, label: c.nombre, sub: c.email || "sin correo" }))} /></div>
                <div><label className="form-label">Periodo</label><input className="form-input" value={periodo} maxLength={60} onChange={e => setPeriodo(e.target.value)} placeholder="Ej. Anual 2026" /></div>
                <div><label className="form-label">Correo para enviarla (opcional si solo quieres el link)</label>
                  <input className="form-input" type="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="correo@empresa.com" /></div>
                <div><label className="form-label">Nota interna (opcional)</label><input className="form-input" value={nota} maxLength={300} onChange={e => setNota(e.target.value)} /></div>
                {errNueva && <p className="alert" style={{ margin: 0 }}>{errNueva}</p>}
                <div className="modal-footer">
                  <button className="btn btn-ghost" disabled={creando} onClick={() => crear(false)}>Solo generar link</button>
                  <button className="btn btn-primary" disabled={creando} onClick={() => crear(true)}>{creando ? "Procesando…" : "Generar y enviar por correo"}</button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <p style={{ margin: 0 }}>{creada.correoEnviado ? `✅ Enviada a ${creada.emailEnviado}.` : "✅ Link generado."}{creada.reutilizada ? " (Ya existía una pendiente para este cliente y periodo; es el mismo link.)" : ""}</p>
                {creada.aviso && <p className="alert" style={{ margin: 0 }}>{creada.aviso}</p>}
                <input className="form-input" readOnly value={creada.link} onFocus={e => e.currentTarget.select()} />
                <div className="modal-footer">
                  <button className="btn btn-primary" onClick={() => copiar(creada.link)}>{copiado ? "¡Copiado!" : "Copiar link"}</button>
                  <button className="btn btn-ghost" onClick={() => setNueva(false)}>Cerrar</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Detalle ── */}
      {detalle && (
        <div className="modal-overlay" onMouseDown={ev => { if (ev.target === ev.currentTarget) setDetalle(null); }}>
          <div className="modal" style={{ maxWidth: 560 }}>
            <button className="modal-close" onClick={() => setDetalle(null)}>✕</button>
            <h2 className="modal-title">Encuesta — {ref(detalle)}</h2>
            <p style={{ margin: "0 0 12px", color: "var(--text-muted)", fontSize: "0.85rem" }}>
              {detalle.cliente?.nombre} · {esGeneral(detalle) ? "Encuesta general" : "Por servicio"} · Respondida el {fmt(detalle.fechaRespuesta)}
            </p>
            {(esGeneral(detalle) ? PREG_GENERAL : PREG_SERVICIO).slice(0, 5).map((p, i) => {
              const v = [detalle.p1_atencion, detalle.p2_tiempoAcordado, detalle.p3_satisfaccion, detalle.p4_comunicacion, detalle.p5_general][i];
              return (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid var(--border)", fontSize: "0.85rem" }}>
                  <span>{i + 1}. {p.replace(/ \(.*\)$/, "")}</span>
                  <strong style={{ color: typeof v === "number" ? "#f0b800" : undefined, whiteSpace: "nowrap" }}>{typeof v === "number" ? estrellas(v) : OPC[String(v)] ?? "—"}</strong>
                </div>
              );
            })}
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", fontSize: "0.85rem" }}><span>¿Recomendaría?</span><strong>{detalle.recomendaria ? "👍 Sí" : "👎 No"}</strong></div>
            <div style={{ background: "var(--surface2)", borderRadius: 8, padding: 10, fontSize: "0.85rem", marginBottom: 12 }}>
              <span style={{ color: "var(--text-muted)", fontSize: "0.72rem", textTransform: "uppercase" }}>Comentarios</span><br />{detalle.comentarios ? `“${detalle.comentarios}”` : "Sin comentarios"}
            </div>
            <label className="form-label">Acciones derivadas de los comentarios</label>
            {soloLectura ? <p style={{ margin: 0, fontSize: "0.85rem" }}>{detalle.accionesDerivadas || "Sin acciones registradas"}</p> : (<>
              <textarea className="form-input" rows={3} maxLength={1000} value={acciones} onChange={e => setAcciones(e.target.value)} placeholder="Qué se hizo a partir de esta respuesta (o “Sin comentarios relevantes”)" />
              <div className="modal-footer" style={{ alignItems: "center" }}>
                {avisoAcc && <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{avisoAcc}</span>}
                <button className="btn btn-primary" disabled={guardandoAcc} onClick={guardarAcc}>{guardandoAcc ? "Guardando…" : "Guardar"}</button>
              </div>
            </>)}
          </div>
        </div>
      )}
    </>
  );
}