// src/api.ts
import axios from "axios";

export const api = axios.create({
    baseURL: "https://pipsa-back.vercel.app/api",
    timeout: 25000, // sin esto, con mala señal una petición se queda colgada para siempre
});

export function setAuth(token: string | null) {
    if (token) api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
    else delete api.defaults.headers.common["Authorization"];
}

setAuth(localStorage.getItem("token"));

/** true cuando la petición ni siquiera obtuvo respuesta del servidor (sin señal, timeout, etc.). */
export function esErrorDeRed(err: any): boolean {
    return !err?.response;
}

/** Lee la fecha de expiración (exp) del JWT guardado. null si no hay token o no se puede leer. */
function expiracionToken(): number | null {
    const t = localStorage.getItem("token");
    if (!t) return null;
    try {
        const b64 = t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const p = JSON.parse(atob(b64));
        return typeof p.exp === "number" ? p.exp * 1000 : null;
    } catch { return null; }
}

/** Hay token guardado y todavía no expira. Funciona sin internet. */
export function sesionVigente(): boolean {
    const exp = expiracionToken();
    return !!exp && exp > Date.now();
}

let sesionExpiradaMostrada = false;

api.interceptors.response.use(
    (r) => r,
    (err) => {
        // Solo el servidor puede cerrar la sesión (401). Un fallo de red NUNCA la cierra.
        const esLogin = String(err.config?.url ?? "").includes("/auth/login");
        if (err.response?.status === 401 && !esLogin && !sesionExpiradaMostrada) {
            sesionExpiradaMostrada = true;
            localStorage.removeItem("token");
            localStorage.removeItem("rol");
            localStorage.removeItem("nombre");
            setAuth(null);
            alert("⏱️ Tu sesión ha expirado. Por favor inicia sesión nuevamente.");
            window.location.href = "/";
        }
        return Promise.reject(err);
    }
);

// ── Sesión deslizante: cada vez que abren la app (máx. 1 vez al día) se renueva el token por 30 días más.
//    Así un técnico que usa la app seguido nunca tiene que volver a loguearse.
const CLAVE_RENOVADO = "pipsa_token_renovado";
const UN_DIA = 24 * 60 * 60 * 1000;

export async function renovarSesion() {
    try {
        if (!sesionVigente() || !navigator.onLine) return;
        const ultimo = Number(localStorage.getItem(CLAVE_RENOVADO) ?? 0);
        if (Date.now() - ultimo < UN_DIA) return;
        const { data } = await api.post("/auth/refresh");
        if (data?.token) {
            localStorage.setItem("token", data.token);
            localStorage.setItem(CLAVE_RENOVADO, String(Date.now()));
            setAuth(data.token);
        }
    } catch { /* sin señal o error: no pasa nada, se intentará la próxima vez */ }
}

if (typeof window !== "undefined") {
    // Pide al navegador que NO borre los datos de la app cuando el celular se queda sin espacio.
    try { navigator.storage?.persist?.(); } catch {}
    renovarSesion();
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") renovarSesion();
    });
}