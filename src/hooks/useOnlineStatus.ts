// src/hooks/useOnlineStatus.ts
import { useEffect, useState, useCallback, useRef } from "react";
import { sincronizarCola, contarPendientes } from "../utils/syncQueue";

const CADA_MS = 45_000; // reintento mientras haya pendientes

export function useOnlineStatus() {
  const [online, setOnline]         = useState(navigator.onLine);
  const [pendientes, setPendientes] = useState(0);
  const [sincronizando, setSincronizando] = useState(false);
  const [ultimaSync, setUltimaSync] = useState<Date | null>(null);
  const enCurso = useRef(false);        // evita dos sincronizaciones a la vez
  const pendRef = useRef(0);

  const actualizarPendientes = useCallback(async () => {
    const n = await contarPendientes();
    pendRef.current = n;
    setPendientes(n);
  }, []);

  const sincronizar = useCallback(async () => {
    if (!navigator.onLine || enCurso.current) return;
    enCurso.current = true;
    setSincronizando(true);
    try {
      const { ok, errores } = await sincronizarCola((restantes) => {
        pendRef.current = restantes;
        setPendientes(restantes);
      });
      if (ok > 0) {
        setUltimaSync(new Date());
        console.log(`✅ Sincronizados ${ok} acciones offline`);
      }
      if (errores > 0) console.warn(`⚠️ ${errores} acciones fallaron al sincronizar`);
      await actualizarPendientes();
    } catch (e) {
      console.warn("Error al sincronizar", e);
    } finally {
      enCurso.current = false;
      setSincronizando(false);
    }
  }, [actualizarPendientes]);

  useEffect(() => {
    // El evento "online" casi nunca se dispara con señal débil (el teléfono ya se considera en línea),
    // por eso además se sincroniza al abrir, al volver a la app y cada 45 s mientras haya pendientes.
    function handleOnline()  { setOnline(true); sincronizar(); }
    function handleOffline() { setOnline(false); }
    function handleVisible() {
      if (document.visibilityState === "visible") { setOnline(navigator.onLine); sincronizar(); }
    }

    window.addEventListener("online",  handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisible);

    actualizarPendientes().then(() => { if (pendRef.current > 0) sincronizar(); });

    const t = setInterval(() => { if (pendRef.current > 0) sincronizar(); }, CADA_MS);

    return () => {
      window.removeEventListener("online",  handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisible);
      clearInterval(t);
    };
  }, [sincronizar, actualizarPendientes]);

  return { online, pendientes, sincronizando, ultimaSync, sincronizar, actualizarPendientes };
}