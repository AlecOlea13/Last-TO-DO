import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

type DatosEncuesta = {
  tipo?: "servicio" | "general";
  periodo?: string;
  folioServicio: string;
  fechaServicio: string;
  problema?: string;
  cliente: string;
  tecnico?: string;
};

type Respuestas = {
  p1_atencion: number;
  p2_tiempoAcordado: "si" | "no" | "parcialmente" | "";
  p3_satisfaccion: number;
  p4_comunicacion: "si" | "no" | "parcialmente" | "";
  p5_general: number;
  comentarios: string;
  recomendaria: boolean | null;
};

const emptyRespuestas: Respuestas = {
  p1_atencion: 0, p2_tiempoAcordado: "", p3_satisfaccion: 0, p4_comunicacion: "", p5_general: 0, comentarios: "", recomendaria: null,
};

const API = "https://pipsa-back.vercel.app/api";
const LOGO_HORIZONTAL = "https://res.cloudinary.com/dijxgoytw/image/upload/v1790787547/control-pipsa-logo_czyd1h.png";
const APP_ICON        = "https://res.cloudinary.com/dijxgoytw/image/upload/v1790787547/control-pipsa-app-icon-1024_vvttdw.png";

// Paleta (tema claro, con la marca Pipsa: negro + amarillo)
const C = {
  bg: "#f3f4f8", card: "#ffffff", ink: "#12141c", muted: "#6b7285", line: "#e6e8ef",
  yellow: "#f0b800", yellowSoft: "#fff6d6", green: "#16a34a", greenSoft: "#e8f8ee",
  amber: "#d97706", amberSoft: "#fff3e0", red: "#dc2626", redSoft: "#fdecec", dark: "#0f1117",
};
const ETIQ_ESTRELLAS = ["", "Muy mala", "Mala", "Regular", "Buena", "Excelente"];

function Estrellas({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const activo = hover || value;
  return (
    <div>
      <div style={{ display: "flex", gap: 6, justifyContent: "center" }}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" aria-label={`${n} de 5`}
            onClick={() => onChange(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)}
            style={{
              background: "none", border: "none", cursor: "pointer", padding: "2px 3px", lineHeight: 1,
              fontSize: "clamp(2.4rem, 11vw, 3.1rem)",
              color: n <= activo ? C.yellow : "#d9dce6",
              filter: n <= activo ? "drop-shadow(0 2px 4px rgba(240,184,0,0.45))" : "none",
              transform: n <= activo ? "scale(1.1)" : "scale(1)", transition: "all .15s",
            }}>★</button>
        ))}
      </div>
      <p style={{ margin: "8px 0 0", textAlign: "center", minHeight: 22, fontSize: "0.95rem", fontWeight: 700, color: activo ? C.ink : "transparent" }}>
        {ETIQ_ESTRELLAS[activo] || "·"}
      </p>
    </div>
  );
}

function OpcionesTriple({ value, onChange }: { value: string; onChange: (v: "si" | "no" | "parcialmente") => void }) {
  const opciones: { v: "si" | "no" | "parcialmente"; icon: string; label: string; color: string; bg: string }[] = [
    { v: "si",           icon: "✓", label: "Sí",           color: C.green, bg: C.greenSoft },
    { v: "parcialmente", icon: "~", label: "Parcialmente", color: C.amber, bg: C.amberSoft },
    { v: "no",           icon: "✕", label: "No",           color: C.red,   bg: C.redSoft },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {opciones.map(o => {
        const on = value === o.v;
        return (
          <button key={o.v} type="button" onClick={() => onChange(o.v)}
            style={{
              display: "flex", alignItems: "center", gap: 14, padding: "14px 16px", borderRadius: 14, cursor: "pointer", textAlign: "left",
              border: `2px solid ${on ? o.color : C.line}`, background: on ? o.bg : "#fff", color: C.ink,
              fontSize: "1rem", fontWeight: 600, transition: "all .15s", boxShadow: on ? `0 4px 14px ${o.color}22` : "none",
            }}>
            <span style={{ width: 34, height: 34, borderRadius: "50%", flexShrink: 0, display: "grid", placeItems: "center", fontWeight: 800,
              background: on ? o.color : "#f0f1f6", color: on ? "#fff" : C.muted }}>{o.icon}</span>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Logo con respaldo: horizontal → icono → texto (nunca queda vacío). */
function Logo() {
  const [n, setN] = useState(0);
  if (n >= 2) return <span style={{ color: C.yellow, fontWeight: 900, fontSize: "1.3rem", letterSpacing: ".04em" }}>PIPSA <span style={{ color: "#fff", fontWeight: 600, fontSize: ".8rem" }}>MONTACARGAS</span></span>;
  return <img src={n === 0 ? LOGO_HORIZONTAL : APP_ICON} alt="Pipsa Montacargas" onError={() => setN(v => v + 1)}
    style={{ height: 40, maxWidth: "62%", objectFit: "contain", borderRadius: n === 1 ? 8 : 0 }} />;
}

function Cabecera({ sub }: { sub?: string }) {
  return (
  <div style={{ background: C.dark, padding: "20px 24px", borderBottom: `4px solid ${C.yellow}`, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
    <Logo />
    <span style={{ color: C.yellow, fontSize: "0.78rem", fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase", textAlign: "right" }}>{sub ?? "Encuesta de satisfacción"}</span>
  </div>
  );
}
function Pie() { return <p style={{ margin: "18px 0 0", fontSize: "0.74rem", color: C.muted, textAlign: "center" }}>Pipsa Montacargas · Tu respuesta es confidencial</p>; }


export default function EncuestaPublica() {
  const { token } = useParams<{ token: string }>();

  const [estado, setEstado] = useState<"cargando" | "formulario" | "enviando" | "gracias" | "error">("cargando");
  const [datos, setDatos] = useState<DatosEncuesta | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [respuestas, setRespuestas] = useState<Respuestas>(emptyRespuestas);
  const [paso, setPaso] = useState(0);

  useEffect(() => {
    fetch(`${API}/encuestas/responder/${token}`)
      .then(async r => {
        const data = await r.json();
        if (!r.ok) { setErrorMsg(data.message ?? "Error al cargar"); setEstado("error"); return; }
        setDatos(data); setEstado("formulario");
      })
      .catch(() => { setErrorMsg("No se pudo conectar al servidor"); setEstado("error"); });
  }, [token]);

  function set<K extends keyof Respuestas>(key: K, val: Respuestas[K]) { setRespuestas(p => ({ ...p, [key]: val })); }
  /** Guarda la respuesta y pasa sola a la siguiente pregunta (más ágil en el celular). */
  function elegir<K extends keyof Respuestas>(key: K, val: Respuestas[K]) {
    set(key, val);
    const actual = paso;
    setTimeout(() => setPaso(p => (p === actual && p < preguntas.length - 1 ? p + 1 : p)), 380);
  }

  async function enviar() {
    setEstado("enviando");
    try {
      const r = await fetch(`${API}/encuestas/responder/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(respuestas) });
      const data = await r.json();
      if (!r.ok) { setErrorMsg(data.message ?? "Error al enviar"); setEstado("error"); return; }
      setEstado("gracias");
    } catch { setErrorMsg("No se pudo conectar al servidor"); setEstado("error"); }
  }

  const completa = respuestas.p1_atencion > 0 && respuestas.p2_tiempoAcordado !== "" && respuestas.p3_satisfaccion > 0 &&
    respuestas.p4_comunicacion !== "" && respuestas.p5_general > 0 && respuestas.recomendaria !== null;

  const general = datos?.tipo === "general";

  const preguntas = [
    { id: "p1", icon: "🤝", ok: respuestas.p1_atencion > 0,
      label: general ? "¿Cómo calificarías la atención y el trato de nuestro personal?" : "¿Cómo calificarías la atención de nuestro técnico?",
      render: () => <Estrellas value={respuestas.p1_atencion} onChange={v => elegir("p1_atencion", v)} /> },
    { id: "p2", icon: "⏱️", ok: respuestas.p2_tiempoAcordado !== "",
      label: general ? "¿Nuestros servicios se realizan en el tiempo acordado?" : "¿El servicio se realizó en el tiempo acordado?",
      render: () => <OpcionesTriple value={respuestas.p2_tiempoAcordado} onChange={v => elegir("p2_tiempoAcordado", v)} /> },
    { id: "p3", icon: "🔧", ok: respuestas.p3_satisfaccion > 0,
      label: general ? "¿Qué tan satisfecho estás con la calidad de nuestros servicios y equipos?" : "¿Quedaste satisfecho con la solución al problema de tu equipo?",
      render: () => <Estrellas value={respuestas.p3_satisfaccion} onChange={v => elegir("p3_satisfaccion", v)} /> },
    { id: "p4", icon: "💬", ok: respuestas.p4_comunicacion !== "",
      label: general ? "¿Te explicamos con claridad el trabajo que realizamos?" : "¿El técnico te explicó claramente el trabajo realizado?",
      render: () => <OpcionesTriple value={respuestas.p4_comunicacion} onChange={v => elegir("p4_comunicacion", v)} /> },
    { id: "p5", icon: "⭐", ok: respuestas.p5_general > 0,
      label: general ? "¿Cómo calificarías a Pipsa Montacargas en general?" : "¿Cómo calificarías el servicio en general?",
      render: () => <Estrellas value={respuestas.p5_general} onChange={v => elegir("p5_general", v)} /> },
    { id: "comentarios", icon: "✍️", ok: true, label: "¿Algo más que quieras contarnos? (opcional)",
      render: () => (
        <textarea value={respuestas.comentarios} onChange={e => set("comentarios", e.target.value)} maxLength={1000} rows={5}
          placeholder="Cuéntanos qué podemos mejorar o qué te gustó…"
          style={{ width: "100%", background: "#fafbfd", border: `2px solid ${C.line}`, borderRadius: 14, padding: "14px 16px", color: C.ink,
            fontSize: "1rem", fontFamily: "inherit", resize: "vertical", outline: "none", boxSizing: "border-box" }}
          onFocus={e => (e.currentTarget.style.borderColor = C.yellow)} onBlur={e => (e.currentTarget.style.borderColor = C.line)} />
      ) },
    { id: "recomendaria", icon: "👍", ok: respuestas.recomendaria !== null, label: "¿Recomendarías Pipsa Montacargas a otras empresas?",
      render: () => (
        <div style={{ display: "flex", gap: 12 }}>
          {[{ v: true, icon: "👍", label: "Sí, los recomendaría", color: C.green, bg: C.greenSoft }, { v: false, icon: "👎", label: "No por el momento", color: C.red, bg: C.redSoft }].map(o => {
            const on = respuestas.recomendaria === o.v;
            return (
              <button key={String(o.v)} type="button" onClick={() => set("recomendaria", o.v)}
                style={{ flex: 1, padding: "18px 10px", borderRadius: 14, cursor: "pointer", border: `2px solid ${on ? o.color : C.line}`,
                  background: on ? o.bg : "#fff", color: C.ink, fontWeight: 700, fontSize: "0.92rem", transition: "all .15s",
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 8, boxShadow: on ? `0 4px 14px ${o.color}22` : "none" }}>
                <span style={{ fontSize: "2rem" }}>{o.icon}</span>{o.label}
              </button>
            );
          })}
        </div>
      ) },
  ];

  const css = `
    @keyframes ep-spin{to{transform:rotate(360deg)}}
    @keyframes ep-in{from{opacity:0;transform:translateX(18px)}to{opacity:1;transform:none}}
    @keyframes ep-pop{0%{transform:scale(.5);opacity:0}70%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
    .ep-btn:active{transform:scale(.98)}
  `;
  const page: React.CSSProperties = {
    minHeight: "100vh", background: `radial-gradient(1200px 500px at 50% -120px, #ffe9a3 0%, ${C.bg} 60%)`, color: C.ink,
    fontFamily: "'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif", display: "flex", flexDirection: "column", alignItems: "center", padding: "24px 16px 48px",
  };
  const card: React.CSSProperties = { width: "100%", maxWidth: 560, background: C.card, borderRadius: 22, overflow: "hidden", boxShadow: "0 18px 50px rgba(18,20,28,.14)" };

  if (estado === "cargando") return (
    <div style={{ ...page, justifyContent: "center" }}><style>{css}</style>
      <div style={{ width: 42, height: 42, border: `4px solid ${C.line}`, borderTop: `4px solid ${C.yellow}`, borderRadius: "50%", animation: "ep-spin .8s linear infinite" }} />
    </div>
  );

  if (estado === "error") return (
    <div style={{ ...page, justifyContent: "center" }}><style>{css}</style>
      <div style={card}><Cabecera />
        <div style={{ padding: "36px 28px", textAlign: "center" }}>
          <div style={{ fontSize: "3rem", marginBottom: 10 }}>😕</div>
          <h2 style={{ margin: "0 0 8px", fontSize: "1.25rem" }}>No se pudo abrir la encuesta</h2>
          <p style={{ margin: 0, color: C.muted, lineHeight: 1.5 }}>{errorMsg}</p>
        </div></div><Pie />
    </div>
  );

  if (estado === "gracias") return (
    <div style={{ ...page, justifyContent: "center" }}><style>{css}</style>
      <div style={card}><Cabecera />
        <div style={{ padding: "40px 28px 34px", textAlign: "center" }}>
          <div style={{ width: 84, height: 84, margin: "0 auto 18px", borderRadius: "50%", background: C.greenSoft, display: "grid", placeItems: "center", fontSize: "2.6rem", color: C.green, animation: "ep-pop .5s ease-out" }}>✓</div>
          <h2 style={{ margin: "0 0 10px", fontSize: "1.45rem" }}>¡Gracias por tu respuesta!</h2>
          <p style={{ margin: 0, color: C.muted, lineHeight: 1.6 }}>Tu opinión nos ayuda a mejorar.<br />En Pipsa Montacargas, tu satisfacción es nuestra prioridad.</p>
          <p style={{ margin: "22px 0 0", fontSize: "0.85rem", color: C.muted }}>Si tienes alguna urgencia, llámanos directamente.</p>
        </div></div><Pie />
    </div>
  );

  const actual = preguntas[paso];
  const ultima = paso === preguntas.length - 1;

  return (
    <div style={page}><style>{css}</style>
      <div style={card}>
        <Cabecera />

        {/* Saludo y datos */}
        {datos && (
          <div style={{ background: C.yellowSoft, padding: "16px 24px", borderBottom: `1px solid ${C.line}` }}>
            <p style={{ margin: 0, fontWeight: 700, fontSize: "1rem" }}>Hola{datos.cliente ? `, ${datos.cliente}` : ""} 👋</p>
            <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "#5c5230", lineHeight: 1.45 }}>
              {general ? "Queremos conocer tu opinión sobre nuestro servicio. Son solo 7 preguntas y toma 2 minutos." : "Gracias por confiar en nosotros. Cuéntanos qué tal te fue con este servicio; toma 2 minutos."}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {general ? (datos.periodo && <span style={chip}>📅 {datos.periodo}</span>) : (<>
                {datos.folioServicio && <span style={chip}>Folio <strong>{datos.folioServicio}</strong></span>}
                {datos.tecnico && <span style={chip}>👷 {datos.tecnico}</span>}
              </>)}
            </div>
            {!general && datos.problema && <p style={{ margin: "10px 0 0", fontSize: "0.82rem", color: "#5c5230" }}>{datos.problema}</p>}
          </div>
        )}

        {/* Progreso */}
        <div style={{ display: "flex", gap: 5, padding: "18px 24px 0" }}>
          {preguntas.map((_, i) => <div key={i} style={{ flex: 1, height: 5, borderRadius: 3, background: i <= paso ? C.yellow : C.line, transition: "background .3s" }} />)}
        </div>

        {/* Pregunta */}
        <div key={paso} style={{ padding: "22px 24px 6px", animation: "ep-in .28s ease-out" }}>
          <p style={{ margin: "0 0 12px", fontSize: "0.74rem", color: C.muted, textTransform: "uppercase", letterSpacing: ".08em", fontWeight: 700 }}>Pregunta {paso + 1} de {preguntas.length}</p>
          <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 20 }}>
            <span style={{ width: 42, height: 42, borderRadius: 12, background: C.yellowSoft, display: "grid", placeItems: "center", fontSize: "1.3rem", flexShrink: 0 }}>{actual.icon}</span>
            <p style={{ margin: 0, fontSize: "1.12rem", fontWeight: 700, lineHeight: 1.4 }}>{actual.label}</p>
          </div>
          {actual.render()}
        </div>

        {/* Navegación */}
        <div style={{ padding: "18px 24px 26px", display: "flex", gap: 10 }}>
          {paso > 0 && (
            <button type="button" className="ep-btn" onClick={() => setPaso(p => p - 1)}
              style={{ flex: "0 0 auto", padding: "14px 20px", borderRadius: 12, border: `2px solid ${C.line}`, background: "#fff", color: C.muted, fontSize: "0.95rem", fontWeight: 700, cursor: "pointer" }}>← Atrás</button>
          )}
          {!ultima ? (
            <button type="button" className="ep-btn" disabled={!actual.ok} onClick={() => actual.ok && setPaso(p => p + 1)}
              style={{ flex: 1, padding: "14px", borderRadius: 12, border: "none", background: actual.ok ? C.yellow : "#eceef4", color: actual.ok ? C.dark : "#a3a8b8",
                fontSize: "1rem", fontWeight: 800, cursor: actual.ok ? "pointer" : "not-allowed", transition: "all .2s" }}>
              {actual.id === "comentarios" ? "Continuar →" : "Siguiente →"}
            </button>
          ) : (
            <button type="button" className="ep-btn" disabled={!completa || estado === "enviando"} onClick={enviar}
              style={{ flex: 1, padding: "14px", borderRadius: 12, border: "none", background: completa ? C.green : "#eceef4", color: completa ? "#fff" : "#a3a8b8",
                fontSize: "1rem", fontWeight: 800, cursor: completa ? "pointer" : "not-allowed", transition: "all .2s" }}>
              {estado === "enviando" ? "Enviando…" : "Enviar encuesta ✓"}
            </button>
          )}
        </div>
      </div>
      <Pie />
    </div>
  );
}

const chip: React.CSSProperties = { background: "#fff", border: "1px solid #ecdca0", borderRadius: 999, padding: "4px 12px", fontSize: "0.8rem", color: "#3d3512" };