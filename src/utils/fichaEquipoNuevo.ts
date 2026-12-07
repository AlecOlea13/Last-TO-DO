// src/utils/fichaEquipoNuevo.ts
// Cotización en carta (1 hoja) para EQUIPO NUEVO, con catálogo de equipos.
// Para agregar otro equipo nuevo: copia un bloque de EQUIPOS_NUEVOS y cambia los datos.
import { htmlAPdf } from "./estadoCuenta";

const LOGO_URL = "https://res.cloudinary.com/dijxgoytw/image/upload/v1790702340/LOGO_OFI_zwzayb.png";
const RAZON_SOCIAL = "EQUIPOS INDUSTRIALES Y MONTACARGAS DE GUADALAJARA S. DE R.L. DE C.V.";

// Términos comerciales por defecto (editables aquí)
const VIGENCIA_DIAS = 15;
const CONDICIONES_PAGO = "100% con su pedido y O.C.";

export type EquipoNuevo = {
  id: string;
  marca: string;
  modelo: string;
  titulo: string;                 // encabezado de la ficha
  specs: [string, string][];      // [etiqueta, valor] — solo se imprimen los que tengan valor
  precio: number;
  moneda: "USD" | "MXN";
  entregaDias: number;
  imagen?: string;                // URL de foto (opcional). Si la cotización trae imagen, esa tiene prioridad
};

export const EQUIPOS_NUEVOS: EquipoNuevo[] = [
  {
    id: "maxlion-fgl25-c3",
    marca: "Maxlion",
    modelo: "FGL25-C3",
    titulo: "MONTACARGAS MAXLION DUAL (GAS - GASOLINA), MODELO FGL25-C3",
    specs: [
      ["Marca", "Maxlion"],
      ["Capacidad de carga", "2.5 ton (2,500 kg)"],
      ["Motor", "Nissan K25 gas / gasolina"],
      ["Altura de levante", "4.8 mts"],
      ["Uñas (horquillas)", "1.2 mts"],
      ["Desplazador lateral", "Sí, incluido"],
      ["Llantas", "Semisólidas"],
      ["Asiento", "Con suspensión"],
      ["Tanque de gas", "Incluido"],
      ["Equipo de seguridad", "Incluido"],
    ],
    precio: 22600,
    moneda: "USD",
    entregaDias: 90,
    imagen: "https://res.cloudinary.com/dijxgoytw/image/upload/v1796661848/WhatsApp_Image_2026-11-30_at_08.53.11_2_n88ttb.jpg",
  },
];

export const buscarEquipoNuevo = (modelo?: string | null) =>
  modelo ? EQUIPOS_NUEVOS.find(e => e.modelo.toLowerCase() === modelo.trim().toLowerCase()) : undefined;

type CotFicha = {
  folio: string; fecha: string; lugar?: string; moneda?: "MXN" | "USD";
  cliente?: { nombre?: string; contacto?: string } | null;
  clienteOcasional?: { nombre?: string; contacto?: string } | null;
  asesor?: { nombre?: string; puesto?: string; telefono?: string; email?: string } | null;
  items?: { cantidad?: number; precioUnitario?: number; imagen?: string | null }[];
  subtotal?: number;
};

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");
const fechaLarga = (iso: string) => {
  const d = new Date(iso); if (isNaN(+d)) return "";
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Segoe UI',Helvetica,Arial,sans-serif;color:#1e293b;background:#fff;font-size:12.5px;line-height:1.45}
.page{width:794px;min-height:1123px;padding:34px 46px 0;display:flex;flex-direction:column;position:relative;overflow:hidden}
.mark{position:absolute;left:50%;top:44%;width:520px;transform:translate(-50%,-50%);opacity:.05;pointer-events:none}
.top{display:flex;justify-content:flex-start;align-items:center;padding-bottom:14px;border-bottom:3px solid #f59e0b}
.logo{height:70px;width:auto;object-fit:contain}
.brand{font-size:34px;font-weight:900;letter-spacing:.14em;color:#b91c1c;line-height:1}
.brand small{display:block;font-size:10px;letter-spacing:.3em;color:#64748b;font-weight:700;margin-top:5px;text-align:right}
.meta{display:flex;justify-content:space-between;margin-top:18px;font-size:12px}
.meta b{color:#0f172a}
.cot{text-align:right}.cot .f{font-size:15px;font-weight:800;color:#0f172a}
.intro{margin-top:12px;text-align:justify}
.titulo{margin:14px 0 8px;padding:9px 14px;background:#0f172a;color:#fff;font-weight:800;font-size:13px;letter-spacing:.03em;text-align:center;border-radius:8px;border-bottom:3px solid #f59e0b}
.ficha{display:flex;gap:18px;align-items:flex-start}
.specs{flex:1;border-collapse:collapse}
.specs td{padding:4px 8px;border-bottom:1px solid #e2e8f0;vertical-align:top}
.specs td:first-child{font-weight:700;color:#475569;width:42%}
.specs tr:nth-child(even) td{background:#f8fafc}
.foto{width:250px;flex:none;border:1px solid #e2e8f0;border-radius:10px;padding:8px;background:#fff}
.foto img{width:100%;height:auto;max-height:230px;object-fit:contain;display:block;border-radius:6px}
.precio{margin:12px 0 2px;display:flex;justify-content:flex-end}
.precio div{background:#fde047;border:2px solid #ca8a04;border-radius:8px;padding:10px 20px;font-weight:900;font-size:17px;color:#0f172a;letter-spacing:.01em}
.precio small{font-size:11px;font-weight:700}
.sec{margin:12px 0 4px;text-align:center;font-weight:800;letter-spacing:.12em;font-size:12px;color:#0f172a;border-bottom:1px solid #cbd5e1;padding-bottom:5px}
.term{width:100%;border-collapse:collapse}
.term td{padding:3px 8px;vertical-align:top}
.term td:first-child{font-weight:800;width:34%;color:#334155}
.legal{margin-top:14px;text-align:justify;font-size:11.5px;color:#334155}
.firma{margin-top:auto;padding-top:18px;display:flex;justify-content:center}
.firma div{width:280px;text-align:center}
.firma .l{height:46px;border-bottom:1.5px solid #334155;margin-bottom:6px}
.firma b{font-size:13px;color:#0f172a}.firma span{display:block;color:#64748b;font-size:11.5px}
.foot{margin:16px -46px 0;padding:12px 46px;background:#0f172a;color:#cbd5e1;font-size:10.5px;display:flex;justify-content:space-between;gap:20px;border-top:4px solid #f59e0b}
`;

export function htmlFichaEquipoNuevo(c: CotFicha, e: EquipoNuevo, imagenCot?: string) {
  const cli = c.cliente ?? c.clienteOcasional ?? {};
  const contacto = (cli as any).contacto || "";
  const nombreCli = (cli as any).nombre || "";
  const moneda = c.moneda ?? e.moneda;
  const item = c.items?.[0];
  const cant = item?.cantidad ?? 1;
  const unit = item?.precioUnitario ?? e.precio;
  const precio = (c.subtotal && c.subtotal > 0 ? c.subtotal : unit * cant);
  const precioTxt = precio.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const img = imagenCot || item?.imagen || e.imagen || "";
  const specs = e.specs.filter(([, v]) => v && v.trim());
  const nombreAs = c.asesor?.nombre || "";
  const contactoAs = [c.asesor?.telefono && `Tel. ${c.asesor.telefono}`, c.asesor?.email].filter(Boolean).join("  ·  ");
  const monedaTxt = moneda === "USD" ? "dólares americanos" : "pesos mexicanos";

  return `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body><div class="page">
  <img class="mark" src="${LOGO_URL}" crossorigin="anonymous" />
  <div class="top">
    <img class="logo" src="${LOGO_URL}" crossorigin="anonymous" />
  </div>
  <div class="meta">
    <div>${nombreCli ? `<b>AT'N:</b> ${esc(contacto || nombreCli)}<br>${contacto ? esc(nombreCli) : ""}` : ""}</div>
    <div class="cot">${esc(c.lugar || "Tlaquepaque, Jal.")}, ${esc(fechaLarga(c.fecha))}<br><span class="f">COT: ${esc(c.folio)}</span></div>
  </div>
  <p class="intro">${contacto ? `<b>Estimado ${esc(contacto)}:</b><br>` : ""}Agradecemos de antemano el interés en nuestros productos y en atención a su amable solicitud de cotización, deseamos poner a su atenta consideración el siguiente equipo nuevo en venta.</p>
  <div class="titulo">${esc(e.titulo)}</div>
  <div class="ficha">
    <table class="specs">${specs.map(([k, v]) => `<tr><td>${esc(k)}:</td><td>${esc(v)}</td></tr>`).join("")}</table>
    ${img ? `<div class="foto"><img src="${esc(img)}" crossorigin="anonymous" /></div>` : ""}
  </div>
  <div class="precio"><div>PRECIO CONTADO: $ ${precioTxt} <small>${moneda === "USD" ? "Dlls" : "M.N."} + I.V.A.</small></div></div>
  <div class="sec">TÉRMINOS COMERCIALES</div>
  <table class="term">
    <tr><td>PRECIO:</td><td>Están en ${monedaTxt} y se aumentará el 16% de IVA.</td></tr>
    <tr><td>TIEMPO DE ENTREGA:</td><td><b>${e.entregaDias} días</b> a partir de su pedido y anticipo, salvo previa venta.</td></tr>
    <tr><td>CONDICIONES DE PAGO:</td><td>${esc(CONDICIONES_PAGO)}</td></tr>
    <tr><td>VIGENCIA DE COTIZACIÓN:</td><td>${VIGENCIA_DIAS} días a partir de la fecha de este documento.</td></tr>
    <tr><td>LUGAR DE ENTREGA:</td><td>LAB nuestra sucursal ${esc((c.lugar || "Tlaquepaque, Jalisco").replace(/\.+$/, ""))}.</td></tr>
  </table>
  <p class="legal">Nuestros precios no incluyen I.V.A.${moneda === "USD" ? ", están dados en dólares americanos, pueden ser pagados en moneda nacional al tipo de cambio del DOF de la fecha de pago" : ""}; precios sujetos a cambio sin previo aviso.</p>
  <p class="legal">Sin más por el momento y en espera de vernos favorecidos con su pedido, me despido y quedo a sus apreciables órdenes para cualquier duda o aclaración al respecto.</p>
  <div class="firma"><div><div class="l"></div><p style="font-weight:700;color:#334155;font-size:11px;letter-spacing:.1em;margin-bottom:2px">ATENTAMENTE</p>${nombreAs ? `<b>${esc(nombreAs)}</b>` : "<b>&nbsp;</b>"}<span>${esc(c.asesor?.puesto || "Asesor comercial")}</span>${contactoAs ? `<span>${esc(contactoAs)}</span>` : ""}</div></div>
  <div class="foot"><span>${esc(RAZON_SOCIAL)}</span><span>${esc(c.lugar || "Tlaquepaque, Jalisco")}</span></div>
  </div></body></html>`;
}

export function descargarFichaEquipoNuevo(c: CotFicha, e: EquipoNuevo, imagenCot?: string) {
  return htmlAPdf(htmlFichaEquipoNuevo(c, e, imagenCot), `Cotizacion-${slug(c.folio)}-${slug(e.marca + " " + e.modelo)}.pdf`, 794, "portrait", true);
}