// src/components/FelicitacionFiestas.tsx
// Felicitación de fiestas para clientes: aparece UNA vez por inicio de sesión
// y solo durante la temporada (del 1 de dic al 6 de ene). Se puede cerrar.
import { useEffect, useState } from "react";

const esTemporada = () => {
  const d = new Date(), m = d.getMonth(), dia = d.getDate();
  return m === 11 || (m === 0 && dia <= 6);
};

export default function FelicitacionFiestas({ nombre }: { nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const clave = "felicitacion_fiestas_" + (localStorage.getItem("token") ?? "").slice(-12);

  useEffect(() => {
    if (!esTemporada()) return;
    try { if (sessionStorage.getItem(clave)) return; } catch {}
    const t = setTimeout(() => setAbierto(true), 600);
    return () => clearTimeout(t);
  }, []);

  function cerrar() {
    setAbierto(false);
    try { sessionStorage.setItem(clave, "1"); } catch {}
  }

  if (!abierto) return null;
  const primer = (nombre || "").split(" ")[0];
  return (
    <div className="ff-overlay" onClick={e => e.target === e.currentTarget && cerrar()}>
      <style>{`
        .ff-overlay{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(5,8,18,.62);backdrop-filter:blur(6px);animation:ffIn .35s ease}
        .ff-card{position:relative;max-width:460px;width:100%;text-align:center;padding:34px 30px 26px;border-radius:24px;color:#f8fafc;
          background:linear-gradient(160deg,rgba(185,28,28,.55),rgba(15,23,42,.92) 55%,rgba(21,128,61,.45));
          border:1px solid rgba(255,255,255,.22);box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.25);animation:ffPop .5s cubic-bezier(.2,1.2,.3,1)}
        .ff-star{font-size:44px;line-height:1;filter:drop-shadow(0 0 14px rgba(251,191,36,.8));animation:ffGlow 2.4s ease-in-out infinite}
        .ff-card h2{margin:12px 0 8px;font-size:1.65rem;font-weight:800;letter-spacing:.01em}
        .ff-card p{margin:0 0 6px;font-size:.98rem;line-height:1.55;color:rgba(248,250,252,.88)}
        .ff-firma{margin-top:14px!important;font-weight:700;color:#fbbf24!important}
        .ff-btn{margin-top:20px;padding:11px 28px;border:0;border-radius:999px;cursor:pointer;font-weight:800;font-size:.95rem;color:#1f2937;background:linear-gradient(180deg,#fde68a,#f59e0b);box-shadow:0 8px 22px rgba(245,158,11,.4)}
        .ff-btn:hover{filter:brightness(1.07)}
        @keyframes ffIn{from{opacity:0}to{opacity:1}}
        @keyframes ffPop{from{opacity:0;transform:translateY(18px) scale(.94)}to{opacity:1;transform:none}}
        @keyframes ffGlow{50%{transform:scale(1.08)}}
        @media (prefers-reduced-motion:reduce){.ff-overlay,.ff-card,.ff-star{animation:none}}
      `}</style>
      <div className="ff-card" role="dialog" aria-label="Felicitación de fiestas">
        <div className="ff-star">🎄</div>
        <h2>¡Felices fiestas{primer ? `, ${primer}` : ""}!</h2>
        <p>Gracias por confiar en nosotros durante este año. Te deseamos una Navidad llena de paz y un próximo año lleno de éxitos.</p>
        <p className="ff-firma">Tu equipo de PIPSA Montacargas</p>
        <button className="ff-btn" onClick={cerrar}>¡Gracias, igualmente!</button>
      </div>
    </div>
  );
}