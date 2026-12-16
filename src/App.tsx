import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";
import { useCallback } from "react";
import Login           from "./pages/Login";
import Dashboard       from "./pages/Dashboard";
import Profile         from "./pages/Profile";
import Clientes        from "./pages/Clientes";
import Asistencia      from "./pages/Asistencia";
// import MiAsistencia    from "./pages/MiAsistencia";
import Encuestas       from "./pages/Encuestas";
import Montacargas     from "./pages/Montacargas";
import EquiposCliente  from "./pages/EquiposCliente";      // ← NUEVO
import Rentas          from "./pages/Rentas";
import Servicios       from "./pages/Servicios";
import Pendientes      from "./pages/Pendientes";
import Facturacion     from "./pages/Facturacion";
import Cotizaciones    from "./pages/Cotizaciones";
import Asesores        from "./pages/Asesores";
import Usuarios        from "./pages/Usuarios";
import Almacen         from "./pages/Almacen";
import Gastos          from "./pages/Gastos";
import CxC             from "./pages/CxC";
import Proveedores     from "./pages/Proveedores";
import Auditoria       from "./pages/Auditoria";
import ReportesCliente from "./pages/ReportesCliente";
import Portales        from "./pages/Portales";
import Flota           from "./pages/Flota";
import ProtectedRoute  from "./routes/ProtectedRoute";
import IAWidget        from "./components/IAWidget";
import Cartera         from "./pages/Cartera";
import EncuestaPublica from "./pages/EncuestaPublica";
import ReporteVentas   from "./pages/ReporteVentas";          // ← NUEVO
import { useInactivityLogout } from "./hooks/useInactivityHook";

// ── Componente interno para poder usar useNavigate dentro de BrowserRouter ──
function AppRoutes() {
  const navigate = useNavigate();

  const handleLogout = useCallback(() => {
    localStorage.clear();
    navigate("/");
  }, [navigate]);

  useInactivityLogout(handleLogout);

  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/encuesta/:token" element={<EncuestaPublica />} />

      <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>}>

        <Route path="montacargas" element={<Montacargas />} />
        <Route path="servicios"   element={<Servicios />} />
        {/* NUEVO — equipos propiedad del cliente. También: Dashboard.tsx allNav, app.js /api/equipos-cliente */}
        <Route path="equipos-cliente" element={
          <ProtectedRoute roles={["developer","gerencia","oficina","tecnico"]}><EquiposCliente /></ProtectedRoute>
        } />
        <Route path="almacen"     element={<Almacen />} />

        <Route path="clientes" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><Clientes /></ProtectedRoute>
        } />
        <Route path="asistencia" element={
          <ProtectedRoute roles={["developer","gerencia"]}><Asistencia /></ProtectedRoute>} />
        {/* <Route path="mi-asistencia" element={
          <ProtectedRoute roles={["oficina","tecnico","almacen","supervisor_almacen"]}><MiAsistencia /></ProtectedRoute>} />
        Encuestas: administración, y clientes con permiso "auditoria" (solo lectura; el servidor lo valida) */}
        <Route path="encuestas" element={
          <ProtectedRoute roles={["developer","gerencia","oficina","cliente"]}><Encuestas /></ProtectedRoute>} />
        <Route path="pendientes" element={
          <ProtectedRoute><Pendientes /></ProtectedRoute>
        } />
        <Route path="rentas" element={
          <ProtectedRoute roles={["developer","gerencia","oficina","supervisor_almacen"]}><Rentas /></ProtectedRoute>
        } />
        <Route path="cotizaciones" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><Cotizaciones /></ProtectedRoute>
        } />
        <Route path="facturacion" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><Facturacion /></ProtectedRoute>
        } />
        <Route path="gastos" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><Gastos /></ProtectedRoute>
        } />
        <Route path="asesores" element={
          <ProtectedRoute roles={["developer"]}><Asesores /></ProtectedRoute>
        } />
        <Route path="usuarios" element={
          <ProtectedRoute roles={["developer"]}><Usuarios /></ProtectedRoute>
        } />
        <Route path="cxc" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><CxC /></ProtectedRoute>
        } />
        <Route path="proveedores" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><Proveedores /></ProtectedRoute>
        } />
        <Route path="auditoria" element={
          <ProtectedRoute roles={["developer","gerencia","cliente"]}><Auditoria /></ProtectedRoute>
        } />
        <Route path="reportes-cliente" element={
          <ProtectedRoute roles={["developer","gerencia","cliente"]}><ReportesCliente /></ProtectedRoute>
        } />
        <Route path="portales" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><Portales /></ProtectedRoute>
        } />
        <Route path="flota" element={
          <ProtectedRoute permiso="flota"><Flota /></ProtectedRoute>
        } />
        <Route path="cartera" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><Cartera /></ProtectedRoute>
        } />
        {/* NUEVO — Reporte de ventas. Ver también: Dashboard.tsx allNav, app.js /api/reportes */}
        <Route path="reporte-ventas" element={
          <ProtectedRoute roles={["developer","gerencia","oficina"]}><ReporteVentas /></ProtectedRoute>
        } />
      </Route>

      <Route path="/dashboard/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
      <IAWidget />
    </BrowserRouter>
  );
}

export default App;