import { useEffect, useState } from 'react'
import { BarChart3, RefreshCw } from 'lucide-react'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'

type Reporte = {
  total: number
  subtotal: number
  tickets: number
  gananciaEstimada: number
  productosTop: Array<{ nombre: string; cantidad: number; total: number }>
  metodosPago: Array<{ metodoPago: string; total: number; tickets: number }>
}

function toDateInput(date: Date) {
  // Usa timezone local del navegador (Argentina UTC-3), no UTC
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60 * 1000)
  return local.toISOString().slice(0, 10)
}

const COLORES = ['#0b645d', '#0f766e', '#14b8a6', '#5eead4', '#99f6e4']

export function ReportesPage() {
  const today = new Date()
  const [desde, setDesde] = useState(toDateInput(today))
  const [hasta, setHasta] = useState(toDateInput(today))
  const [reporte, setReporte] = useState<Reporte | null>(null)
  const [loading, setLoading] = useState(false)
  const [mensaje, setMensaje] = useState('')

  async function cargar() {
    if (desde > hasta) {
      setMensaje('La fecha desde no puede ser mayor que hasta.')
      return
    }
    setLoading(true)
    setMensaje('')
    try {
      const params = new URLSearchParams({ desde: `${desde}T00:00:00`, hasta: `${hasta}T23:59:59` })
      const { data } = await api.get<Reporte>(`/reportes/resumen?${params}`)
      setReporte(data)
      const hora = new Date().toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })
      setMensaje(data.tickets > 0 ? `Reporte actualizado a las ${hora}.` : `Reporte actualizado a las ${hora}. No hay ventas en ese periodo.`)
    } catch {
      setMensaje('No pude cargar el reporte. Revisa la conexion y volve a intentar.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { cargar() }, [])

  return (
    <div className="space-y-5 pb-20">
      <Card className="flex flex-wrap items-end gap-4 p-5">
        <label className="grid gap-1 text-sm font-semibold">
          Desde
          <input className="input h-10 text-sm" type="date" value={desde} onChange={(e) => setDesde(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          Hasta
          <input className="input h-10 text-sm" type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </label>
        <Button icon={<RefreshCw size={16} />} onClick={cargar} disabled={loading}>
          {loading ? 'Cargando...' : 'Ver reporte'}
        </Button>
        {mensaje && <p className="basis-full rounded-md bg-stone-50 px-3 py-2 text-sm text-stone-600 dark:bg-stone-800 dark:text-stone-200">{mensaje}</p>}
      </Card>

      <section className="grid gap-4 md:grid-cols-3">
        <Metric label="Ventas del periodo" value={money(reporte?.total ?? 0)} />
        <Metric label="Tickets emitidos" value={String(reporte?.tickets ?? 0)} />
        <Metric label="Ganancia estimada" value={money(reporte?.gananciaEstimada ?? 0)} />
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 size={18} className="text-brand-700" />
            <h2 className="font-bold">Productos mas vendidos</h2>
          </div>
          {reporte?.productosTop.length ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={reporte.productosTop} layout="vertical" margin={{ left: 8, right: 24 }}>
                  <XAxis type="number" tickFormatter={(v) => money(v)} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="nombre" width={120} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => money(Number(v))} />
                  <Bar dataKey="total" radius={4}>
                    {reporte.productosTop.map((_, index) => (
                      <Cell key={index} fill={COLORES[index % COLORES.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-sm text-stone-500">Todavia no hay ventas en el periodo.</p>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 font-bold">Metodos de pago</h2>
          <div className="divide-y divide-stone-100">
            {(reporte?.metodosPago ?? []).map((item) => (
              <div key={item.metodoPago} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-semibold">{item.metodoPago}</p>
                  <p className="text-sm text-stone-500">{item.tickets} tickets</p>
                </div>
                <strong>{money(item.total)}</strong>
              </div>
            ))}
            {!reporte?.metodosPago.length && <p className="text-sm text-stone-500">Sin datos.</p>}
          </div>
        </Card>
      </div>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-stone-500">{label}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
    </Card>
  )
}

function money(value: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value)
}
