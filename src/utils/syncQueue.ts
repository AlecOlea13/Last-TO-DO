// src/utils/syncQueue.ts
import {
  obtenerAcciones, eliminarAccion,
  obtenerFotosPorAccion, eliminarFotosPorAccion,
  type AccionOffline,
} from "./offlineDB";
import { api, esErrorDeRed } from "../api";

const CLOUDINARY_URL = "https://api.cloudinary.com/v1_1/dijxgoytw/image/upload";
const UPLOAD_PRESET  = "pipsa productos";

/** Sube una foto guardada en base64. LANZA error si falla (antes se ignoraba y la foto se perdía). */
async function subirFotoBase64(base64: string, fileName: string): Promise<string> {
  const arr  = base64.split(",");
  const mime = arr[0].match(/:(.*?);/)![1];
  const bstr = atob(arr[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) u8arr[n] = bstr.charCodeAt(n);
  const file = new File([new Blob([u8arr], { type: mime })], fileName, { type: mime });

  const fd = new FormData();
  fd.append("file", file);
  fd.append("upload_preset", UPLOAD_PRESET);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch(CLOUDINARY_URL, { method: "POST", body: fd, signal: ctrl.signal });
    if (!res.ok) throw new Error(`Cloudinary respondió ${res.status}`);
    const data = await res.json();
    if (typeof data.secure_url !== "string") throw new Error("Cloudinary no devolvió la URL");
    return data.secure_url;
  } finally { clearTimeout(t); }
}

async function procesarAccion(accion: AccionOffline): Promise<void> {
  const { tipo, servicioId, payload } = accion;

  if (tipo === "iniciar")  await api.post(`/servicios/${servicioId}/iniciar`, payload);
  else if (tipo === "pausar")   await api.post(`/servicios/${servicioId}/pausar`, payload);
  else if (tipo === "reanudar") await api.post(`/servicios/${servicioId}/reanudar`, payload);
  else if (tipo === "cerrar") {
    const { _pendientes, ...resto } = payload ?? {};
    const payloadFinal: any = { ...resto };

    // Las fotos guardadas en el celular se SUMAN a las que ya tenían URL (antes la última pisaba a las demás).
    const urls: string[] = Array.isArray(payloadFinal.fotoEquipoFinal)
      ? payloadFinal.fotoEquipoFinal.filter((f: any) => typeof f === "string" && !f.startsWith("data:"))
      : [];
    const fotos = await obtenerFotosPorAccion(accion.id);
    for (const foto of fotos) {
      // Si una foto no sube, se corta TODO y la acción queda en la cola para reintentar. Nada se pierde.
      const url = await subirFotoBase64(foto.base64, foto.fileName);
      if (foto.tipo === "equipo")           urls.push(url);
      else if (foto.tipo === "hoja")        payloadFinal.fotoHojaFirmada = url;
      else if (foto.tipo === "refacciones") payloadFinal.fotoRefacciones = url;
    }
    payloadFinal.fotoEquipoFinal = urls;

    await api.post(`/servicios/${servicioId}/cerrar`, payloadFinal);
    await eliminarFotosPorAccion(accion.id);

    // Pendientes capturados sin internet (antes se perdían)
    if (_pendientes?.descripciones?.length) {
      try { await api.post("/pendientes", { servicioId, ..._pendientes }); }
      catch (e) { console.warn("No se pudieron guardar los pendientes del servicio", e); }
    }
  }
}

export async function sincronizarCola(
  onProgreso?: (pendientes: number) => void
): Promise<{ ok: number; errores: number }> {
  const acciones = await obtenerAcciones(); // ya vienen en orden cronológico
  let ok = 0;
  let errores = 0;

  for (const accion of acciones) {
    try {
      await procesarAccion(accion);
      await eliminarAccion(accion.id);
      ok++;
    } catch (err: any) {
      const status = err?.response?.status;

      // Sin señal / timeout / foto que no subió: se detiene aquí y se conserva TODO (incluido el orden).
      // Antes seguía con las demás y podía cerrar un servicio sin haberlo iniciado.
      if (esErrorDeRed(err)) {
        console.warn(`Sin conexión estable, se reintenta luego (${accion.tipo})`);
        errores++;
        break;
      }
      if (status === 401) { errores++; break; } // sesión vencida: se conserva la cola hasta volver a entrar

      // iniciar/pausar/reanudar: 400/404/409 = ya se había aplicado o el servicio ya no existe → se descarta.
      // cerrar: solo 404 se descarta. Un 400 en un cierre es un dato faltante real: NO se borra (para no perder fotos ni firma).
      const descartable =
        status === 404 ||
        ((status === 400 || status === 409) && accion.tipo !== "cerrar");
      if (descartable) {
        console.warn(`Acción ${accion.tipo} descartada (status ${status})`);
        await eliminarAccion(accion.id);
        await eliminarFotosPorAccion(accion.id);
        ok++;
      } else {
        console.error(`Error sincronizando acción ${accion.tipo}:`, err?.response?.data?.message ?? err);
        errores++;
      }
    }
    onProgreso?.(acciones.length - ok - errores);
  }

  return { ok, errores };
}

export async function contarPendientes(): Promise<number> {
  const acciones = await obtenerAcciones();
  return acciones.length;
}