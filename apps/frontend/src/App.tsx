import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/layout/Layout'
import { AsistentePage } from './modules/asistente/AsistentePage'
import { LoginPage } from './modules/auth/LoginPage'
import { CajaPage } from './modules/caja/CajaPage'
import { ConfiguracionPage } from './modules/configuracion/ConfiguracionPage'
import { Dashboard } from './modules/dashboard/Dashboard'
import { GastosPage } from './modules/gastos/GastosPage'
import { ProductosPage } from './modules/productos/ProductosPage'
import { ProveedoresPage } from './modules/proveedores/ProveedoresPage'
import { ReportesPage } from './modules/reportes/ReportesPage'
import { StockPage } from './modules/stock/StockPage'
import { UsuariosPage } from './modules/usuarios/UsuariosPage'
import { VencimientosPage } from './modules/vencimientos/VencimientosPage'
import { VentasPage } from './modules/ventas/VentasPage'
import { useAuthStore } from './stores/authStore'

export default function App() {
  const token = useAuthStore((state) => state.token)

  if (!token) return <LoginPage />

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/asistente" element={<AsistentePage />} />
        <Route path="/ventas" element={<VentasPage />} />
        <Route path="/productos" element={<ProductosPage />} />
        <Route path="/stock" element={<StockPage />} />
        <Route path="/caja" element={<CajaPage />} />
        <Route path="/reportes" element={<ReportesPage />} />
        <Route path="/gastos" element={<GastosPage />} />
        <Route path="/vencimientos" element={<VencimientosPage />} />
        <Route path="/proveedores" element={<ProveedoresPage />} />
        <Route path="/usuarios" element={<UsuariosPage />} />
        <Route path="/configuracion" element={<ConfiguracionPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
