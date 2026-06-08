import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Minus, Package, ReceiptText, Wallet } from 'lucide-react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'
import type { Producto, Venta } from '../../types'

type DashboardData = {
  ventasDelDia: number
  cantidadVentas: number
  ticketPromedio: number
  gananciaEstimada: number
  gastosDelDia: number
  variacionVsAyer: number | null
  stockBajo: Producto[]
  ultimasVentas: Venta[]
  alertas: string[]
  serieVentas: Array<{ hora: string; ventas: number }>
}

const HORAS_DIA = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
const SERIE_VACIA = HORAS_DIA.map((h) => ({ hora: `${String(h).padStart(2, '0')}:00`, ventas: 0 }))

const fallback: DashboardData = {
  ventasDelDia: 0,
  cantidadVentas: 0,
  ticketPromedio: 0,
  gananciaEstimada: 0,
  gastosDelDia: 0,
  variacionVsAyer: null,
  stockBajo: [],
  ultimasVentas: [],
  alertas: [],
  serieVentas: SERIE_VACIA
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData>(fallback)

  useEffect(() => {
    api.get<DashboardData>('/dashboard').then((res) => setData(res.data)).catch(() => setData(fallback))
  }, [])

  return (
    <div className="space-y-6 pb-20 lg:pb-0">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          title="Ventas del dia"
          value={money(data.ventasDelDia)}
          icon={<ReceiptText size={21} />}
          badge={data.variacionVsAyer !== null ? {
            value: data.variacionVsAyer,
            label: 'vs ayer'
          } : undefined}
        />
        <Metric title="Ganancia estimada" value={money(data.gananciaEstimada)} icon={<ArrowUpRight size={21} />} />
        <Metric title="Tickets del dia" value={String(data.cantidadVentas)} icon={<Wallet size={21} />} />
        <Metric title="Ticket promedio" value={data.ticketPromedio ? money(data.ticketPromedio) : '-'} icon={<Package size={21} />} />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">Ritmo de ventas</h2>
            <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">Hoy</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.serieVentas}>
                <XAxis dataKey="hora" axisLine={false} tickLine={false} />
                <Tooltip formatter={(value) => money(Number(value))} />
                <Area type="monotone" dataKey="ventas" stroke="#0f766e" fill="#99f6e4" strokeWidth={3} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold">Alertas importantes</h2>
          <div className="space-y-3">
            {data.alertas.map((alerta, index) => (
              <div key={index} className="flex gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 shrink-0" size={17} />
                {alerta}
              </div>
            ))}
          </div>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold">Stock bajo</h2>
          <div className="divide-y divide-stone-100">
            {data.stockBajo.map((producto) => (
              <div key={producto.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <div className="grid h-9 w-9 place-items-center rounded-md bg-stone-100">
                    <Package size={17} />
                  </div>
                  <div>
                    <p className="font-semibold">{producto.nombre}</p>
                    <p className="text-sm text-stone-500">Minimo: {producto.stockMinimo}</p>
                  </div>
                </div>
                <span className="rounded-md bg-rose-50 px-2 py-1 text-sm font-bold text-rose-700">{producto.stockActual}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="mb-4 text-lg font-bold">Ultimas ventas</h2>
          {data.ultimasVentas.length === 0 ? (
            <div className="rounded-md bg-stone-50 p-5 text-sm text-stone-500">Todavia no hay ventas cargadas en la base.</div>
          ) : (
            <div className="divide-y divide-stone-100">
              {data.ultimasVentas.map((venta) => (
                <div key={venta.id} className="flex items-center justify-between py-3">
                  <span className="font-semibold">Ticket #{venta.numero}</span>
                  <span>{money(Number(venta.total))}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  )
}

function Metric({ title, value, icon, badge }: { title: string; value: string; icon: React.ReactNode; badge?: { value: number; label: string } }) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="grid h-10 w-10 place-items-center rounded-md bg-brand-600 text-white">{icon}</div>
        {badge !== undefined && (
          <span className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${badge.value > 0 ? 'bg-emerald-50 text-emerald-700' : badge.value < 0 ? 'bg-rose-50 text-rose-700' : 'bg-stone-100 text-stone-500'}`}>
            {badge.value > 0 ? <ArrowUpRight size={12} /> : badge.value < 0 ? <ArrowDownRight size={12} /> : <Minus size={12} />}
            {badge.value > 0 ? '+' : ''}{badge.value}% {badge.label}
          </span>
        )}
      </div>
      <p className="text-sm text-stone-500">{title}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
    </Card>
  )
}

function money(value: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value)
}
