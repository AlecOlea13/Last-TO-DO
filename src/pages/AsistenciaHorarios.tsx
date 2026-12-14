// src/pages/AsistenciaHorarios.tsx  — pestaña "Horarios" del módulo Asistencia
// Horarios con fecha de vigencia + descansos de sábado (rotación). Es solo referencia de qué se espera cada día:
// no calcula retardos, descuentos ni nómina.
import { useEffect, useMemo, useState } from "react";
import { api } from "../api";

type Dia = { dia: number; laborable: boolean; entrada: string; salida: string };
type Horario = { _id: string; nombre: string; vigenteDesde: string; vigenteHasta: string; usuarios: { _id: string; nombre: string }[]; dias: Dia[]; notas?: string };
type Empleado = { _id: string; nombre: string; rol: string; activo: boolean };
type Descanso = { _id: string; fecha: string; usuario: { _id: string; nombre: string } | null };

const NOMBRES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ORDEN = [1, 2, 3, 4, 5, 6, 0]; // se muestra de lunes a domingo
const msg = (e: any, d: string) => e?.response?.data?.message ?? e?.message ?? d;
const fmtFecha = (f: string) => (f ? `${f.slice(8)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : "—");
const hoyISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const diasBase = (): Dia[] => [0, 1, 2, 3, 4, 5, 6].map(d =>
  d >= 1 && d <= 5 ? { dia: d, laborable: true, entrada: "08:30", salida: "17:30" }
  : d === 6 ? { dia: 6, laborable: true, entrada: "09:00", salida: "13:00" }
  : { dia: d, laborable: false, entrada: "", salida: "" });

function resumenDias(dias: Dia[]) {
  const lab = ORDEN.map(d => dias.find(x => x.dia === d)).filter((x): x is Dia => !!x && x.laborable);
  if (!lab.length) return "—";
  const grupos: { dias: number[]; h: string }[] = [];
  for (const d of lab) {
    const h = `${d.entrada}–${d.salida}`;
    const g = grupos.find(x => x.h === h);
    g ? g.dias.push(d.dia) : grupos.push({ dias: [d.dia], h });
  }
  return grupos.map(g => `${g.dias.map(d => NOMBRES[d].slice(0, 3)).join(", ")} ${g.h}`).join(" · ");
}

export default function AsistenciaHorarios() {
  const [horarios, setHorarios] = useState<Horario[]>([]);
  const [empleados, setEmpleados] = useState<Empleado[]>([]);
  const [descansos, setDescansos] = useState<Descanso[]>([]);
  const [error, setError] = useState("");

  // modal horario
  const [hForm, setHForm] = useState<any>(null);       // null = cerrado
  const [guardando, setGuardando] = useState(false);
  // modal rotación
  const [rot, setRot] = useState<any>(null);

  async function cargar() {
    try {
      const [h, e, d] = await Promise.all([
        api.get("/asistencia/horarios"), api.get("/asistencia/empleados"),
        api.get("/asistencia/descansos", { params: { desde: hoyISO() } }),
      ]);
      setHorarios(h.data); setEmpleados(e.data.filter((x: Empleado) => x.activo !== false)); setDescansos(d.data);
    } catch (e) { setError(msg(e, "No se pudo cargar.")); }
  }
  useEffect(() => { cargar(); }, []);

  // ── Horarios ──
  function nuevoHorario() { setError(""); setHForm({ nombre: "Horario general", vigenteDesde: hoyISO(), vigenteHasta: "", todos: true, usuarios: [] as string[], dias: diasBase(), notas: "" }); }
  function editarHorario(h: Horario) {
    setError("");
    setHForm({ _id: h._id, nombre: h.nombre, vigenteDesde: h.vigenteDesde, vigenteHasta: h.vigenteHasta, todos: !h.usuarios.length, usuarios: h.usuarios.map(u => u._id), notas: h.notas ?? "",
      dias: [0, 1, 2, 3, 4, 5, 6].map(d => h.dias.find(x => x.dia === d) ?? { dia: d, laborable: false, entrada: "", salida: "" }) });
  }
  const setDia = (d: number, patch: Partial<Dia>) => setHForm((p: any) => ({ ...p, dias: p.dias.map((x: Dia) => x.dia === d ? { ...x, ...patch } : x) }));

  async function guardarHorario() {
    setGuardando(true); setError("");
    try {
      const body = { nombre: hForm.nombre, vigenteDesde: hForm.vigenteDesde, vigenteHasta: hForm.vigenteHasta, usuarios: hForm.todos ? [] : hForm.usuarios, dias: hForm.dias, notas: hForm.notas };
      if (!hForm.todos && !hForm.usuarios.length) throw new Error("Elige al menos un empleado o marca \"Todos\".");
      hForm._id ? await api.put(`/asistencia/horarios/${hForm._id}`, body) : await api.post("/asistencia/horarios", body);
      setHForm(null); cargar();
    } catch (e) { setError(msg(e, "No se pudo guardar.")); }
    finally { setGuardando(false); }
  }
  async function eliminarHorario(h: Horario) {
    if (!confirm(`¿Quitar el horario "${h.nombre}"? Los resúmenes futuros dejarán de usarlo.`)) return;
    try { await api.delete(`/asistencia/horarios/${h._id}`); cargar(); } catch (e) { alert(msg(e, "Error")); }
  }

  // ── Rotación de sábados ──
  function abrirRotacion() {
    setError("");
    const prox = new Date(); prox.setDate(prox.getDate() + ((6 - prox.getDay() + 7) % 7 || 7));
    const f = `${prox.getFullYear()}-${String(prox.getMonth() + 1).padStart(2, "0")}-${String(prox.getDate()).padStart(2, "0")}`;
    setRot({ primerSabado: f, hasta: "", asignacion: {} as Record<string, "0" | "1" | "">, resultado: "" });
  }
  async function generarRotacion() {
    setGuardando(true); setError("");
    try {
      const g0 = Object.entries(rot.asignacion).filter(([, v]) => v === "0").map(([k]) => k);
      const g1 = Object.entries(rot.asignacion).filter(([, v]) => v === "1").map(([k]) => k);
      const { data } = await api.post("/asistencia/descansos/rotacion", { grupos: [g0, g1], primerSabado: rot.primerSabado, hasta: rot.hasta });
      setRot((p: any) => ({ ...p, resultado: `Listo: ${data.sabados} sábados · ${data.creados} descansos creados${data.yaExistian ? ` · ${data.yaExistian} ya existían` : ""}.` }));
      cargar();
    } catch (e) { setError(msg(e, "No se pudo generar.")); }
    finally { setGuardando(false); }
  }
  async function quitarDescanso(d: Descanso) {
    try { await api.delete(`/asistencia/descansos/${d._id}`); setDescansos(p => p.filter(x => x._id !== d._id)); } catch (e) { alert(msg(e, "Error")); }
  }

  const porFecha = useMemo(() => {
    const m = new Map<string, Descanso[]>();
    for (const d of descansos) { if (!m.has(d.fecha)) m.set(d.fecha, []); m.get(d.fecha)!.push(d); }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [descansos]);

  const nGrupo = (g: "0" | "1") => rot ? Object.values(rot.asignacion).filter(v => v === g).length : 0;

  return (
    <>
      {error && !hForm && !rot && <p className="alert" style={{ marginBottom: 12 }}>{error}</p>}

      <div className="table-card">
        <div className="table-card-header">
          <p className="table-card-title">Horarios</p>
          <button className="btn btn-primary btn-sm" onClick={nuevoHorario}>+ Nuevo horario</button>
        </div>
        {horarios.length === 0 ? <div className="empty-state"><span className="empty-icon">🗓️</span><p>Aún no hay horarios. Crea el horario general para que el resumen sepa cuándo termina la jornada.</p></div> : (
          <table>
            <thead><tr><th>Nombre</th><th>Vigencia</th><th>Aplica a</th><th>Jornada</th><th></th></tr></thead>
            <tbody>{horarios.map(h => (
              <tr key={h._id}>
                <td style={{ fontWeight: 600 }}>{h.nombre}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fmtFecha(h.vigenteDesde)} → {h.vigenteHasta ? fmtFecha(h.vigenteHasta) : "sin fin"}</td>
                <td>{h.usuarios.length ? h.usuarios.map(u => u.nombre).join(", ") : "Todos"}</td>
                <td style={{ fontSize: "0.82rem" }}>{resumenDias(h.dias)}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => editarHorario(h)}>Editar</button>{" "}
                  <button className="btn btn-secondary btn-sm" onClick={() => eliminarHorario(h)}>Quitar</button>
                </td>
              </tr>))}</tbody>
          </table>
        )}
      </div>

      <div className="table-card" style={{ marginTop: 16 }}>
        <div className="table-card-header">
          <p className="table-card-title">Descansos de sábado (rotación)</p>
          <button className="btn btn-primary btn-sm" onClick={abrirRotacion}>⚙️ Generar rotación</button>
        </div>
        {porFecha.length === 0 ? <div className="empty-state"><p>No hay descansos próximos registrados.</p></div> : (
          <table>
            <thead><tr><th>Sábado</th><th>Descansan</th></tr></thead>
            <tbody>{porFecha.map(([f, lista]) => (
              <tr key={f}>
                <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>{fmtFecha(f)}</td>
                <td>{lista.map(d => (
                  <span key={d._id} className="g-pill g-pill--static" style={{ marginRight: 6, display: "inline-flex", gap: 6 }}>
                    {d.usuario?.nombre ?? "—"}
                    <button onClick={() => quitarDescanso(d)} title="Quitar este descanso" style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", padding: 0 }}>✕</button>
                  </span>))}</td>
              </tr>))}</tbody>
          </table>
        )}
      </div>

      {/* ── Modal horario ── */}
      {hForm && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setHForm(null); }}>
          <div className="modal" style={{ maxWidth: 640 }}>
            <button className="modal-close" onClick={() => setHForm(null)}>✕</button>
            <h2 className="modal-title">{hForm._id ? "Editar horario" : "Nuevo horario"}</h2>
            <div className="form-grid">
              <div className="form-group" style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">Nombre</label>
                <input className="form-input" value={hForm.nombre} onChange={e => setHForm((p: any) => ({ ...p, nombre: e.target.value }))} />
              </div>
              <div className="form-group"><label className="form-label">Vigente desde</label>
                <input type="date" className="form-input" value={hForm.vigenteDesde} onChange={e => setHForm((p: any) => ({ ...p, vigenteDesde: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Hasta (opcional)</label>
                <input type="date" className="form-input" value={hForm.vigenteHasta} onChange={e => setHForm((p: any) => ({ ...p, vigenteHasta: e.target.value }))} /></div>
            </div>
            <label className="form-label" style={{ marginTop: 8 }}>Días y horas</label>
            <table style={{ marginBottom: 12 }}>
              <tbody>{ORDEN.map(d => { const x: Dia = hForm.dias.find((y: Dia) => y.dia === d); return (
                <tr key={d}>
                  <td style={{ width: 110 }}><label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="checkbox" checked={x.laborable} onChange={e => setDia(d, e.target.checked ? { laborable: true, entrada: x.entrada || "08:30", salida: x.salida || "17:30" } : { laborable: false })} />{NOMBRES[d]}</label></td>
                  <td>{x.laborable ? (<span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                    <input type="time" className="form-input" style={{ width: 120 }} value={x.entrada} onChange={e => setDia(d, { entrada: e.target.value })} /> a
                    <input type="time" className="form-input" style={{ width: 120 }} value={x.salida} onChange={e => setDia(d, { salida: e.target.value })} /></span>)
                    : <span style={{ color: "var(--text-muted)" }}>No laborable</span>}</td>
                </tr>); })}</tbody>
            </table>
            <label className="form-label">Aplica a</label>
            <label style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
              <input type="checkbox" checked={hForm.todos} onChange={e => setHForm((p: any) => ({ ...p, todos: e.target.checked }))} /> Todos los empleados
            </label>
            {!hForm.todos && (
              <div style={{ maxHeight: 160, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8, padding: 8, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 4 }}>
                {empleados.map(e => (
                  <label key={e._id} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.85rem" }}>
                    <input type="checkbox" checked={hForm.usuarios.includes(e._id)} onChange={ev => setHForm((p: any) => ({ ...p, usuarios: ev.target.checked ? [...p.usuarios, e._id] : p.usuarios.filter((u: string) => u !== e._id) }))} />{e.nombre}
                  </label>))}
              </div>
            )}
            <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: 8 }}>
              Si hay un horario para empleados específicos, gana al general. Entre varios vigentes, se usa el de fecha de inicio más reciente. Para un cambio de horario a futuro, crea uno nuevo con su fecha de inicio.
            </p>
            {error && <p className="alert" style={{ marginTop: 8 }}>{error}</p>}
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setHForm(null)}>Cancelar</button>
              <button className="btn btn-primary" onClick={guardarHorario} disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal rotación ── */}
      {rot && (
        <div className="modal-overlay" onMouseDown={e => { if (e.target === e.currentTarget) setRot(null); }}>
          <div className="modal" style={{ maxWidth: 620 }}>
            <button className="modal-close" onClick={() => setRot(null)}>✕</button>
            <h2 className="modal-title">Rotación de sábados</h2>
            <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", marginBottom: 10 }}>
              Pon a cada empleado en el <strong>Grupo A</strong> o <strong>Grupo B</strong>. El grupo A descansa el primer sábado, el B el siguiente, y así alternando. Quien no rota trabaja todos los sábados.
            </p>
            <div style={{ maxHeight: 240, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
              <table><tbody>{empleados.map(e => (
                <tr key={e._id}>
                  <td>{e.nombre}</td>
                  <td style={{ width: 160 }}>
                    <select className="form-input" value={rot.asignacion[e._id] ?? ""} onChange={ev => setRot((p: any) => ({ ...p, asignacion: { ...p.asignacion, [e._id]: ev.target.value } }))}>
                      <option value="">No rota</option><option value="0">Grupo A</option><option value="1">Grupo B</option>
                    </select></td>
                </tr>))}</tbody></table>
            </div>
            <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", margin: "6px 0 10px" }}>Grupo A: {nGrupo("0")} · Grupo B: {nGrupo("1")}</p>
            <div className="form-grid">
              <div className="form-group"><label className="form-label">Primer sábado (descansa el grupo A)</label>
                <input type="date" className="form-input" value={rot.primerSabado} onChange={e => setRot((p: any) => ({ ...p, primerSabado: e.target.value }))} /></div>
              <div className="form-group"><label className="form-label">Generar hasta</label>
                <input type="date" className="form-input" value={rot.hasta} onChange={e => setRot((p: any) => ({ ...p, hasta: e.target.value }))} /></div>
            </div>
            {error && <p className="alert" style={{ marginTop: 8 }}>{error}</p>}
            {rot.resultado && <p style={{ color: "var(--green)", marginTop: 8 }}>{rot.resultado}</p>}
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setRot(null)}>Cerrar</button>
              <button className="btn btn-primary" onClick={generarRotacion} disabled={guardando || !nGrupo("0") || !nGrupo("1") || !rot.hasta}>{guardando ? "Generando…" : "Generar"}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}