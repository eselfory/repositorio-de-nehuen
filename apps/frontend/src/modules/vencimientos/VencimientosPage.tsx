import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarX2, CheckCircle } from 'lucide-react'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'
import type { Producto } from '../../types'

type ProductoConFecha = Producto & { fechaVencimiento: string }

function diasParaVencer(fechaStr: string) {
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const fecha = new Date(fechaStr)
  return Math.ceil((fecha.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24))
}

function urgencia(dias: number): { color: string; label: string } {
  if (dias < 0) return { color: 'bg-rose-600', label: 'VENCIDO' }
  if (dias <= 3) return { color: 'bg-rose-500', label: `${dias}d` }
  if (dias <= 7) return { color: 'bg-amber-500', label: `${dias}d` }
  return { color: 'bg-emerald-600', label: `${dias}d` }
}

export function VencimientosPage() {
  const [proximos, setProximos] = useState<ProductoConFecha[]>([])
  const [vencidos, setVencidos] = useState<Producto[]>([])

  useEffect(() => {
    const hoy = new Date()
    const en30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)

    Promise.all([
      api.get<ProductoConFecha[]>('/stock/vencimientos'),
      api.get<Producto[]>('/productos', { params: { vencidos: 'true' } })
    ]).then(([proximosRes, vencidosRes]) => {
      const filtradosProximos = proximosRes.data.filter((p) => {
        const d = new Date(p.fechaVencimiento)
        return d >= hoy && d <= en30
      })
      setProximos(filtradosProximos)
      setVencidos(vencidosRes.data.filter((p: any) => p.fechaVencimiento && new Date(p.fechaVencimiento) < hoy))
    }).catch(() => undefined)
  }, [])

  return (
    <div className="space-y-5 pb-20">
      {vencidos.length > 0 && (
        <Card className="overflow-hidden border-rose-200">
          <div className="flex items-center gap-3 border-b border-rose-100 bg-rose-50 p-5">
            <CalendarX2 size={20} className="text-rose-600" />
            <div>
              <h2 className="font-bold text-rose-800">Productos vencidos ({vencidos.length})</h2>
              <p className="text-sm text-rose-600">Retiralos de la góndola inmediatamente.</p>
            </div>
          </div>
          <div className="divide-y divide-rose-50">
            {vencidos.map((p: any) => (
              <div key={p.id} className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{p.nombre}</p>
                  <p className="text-sm text-stone-500">Stock: {p.stockActual} unidades</p>
                </div>
                <div className="text-right">
                  <span className="rounded-md bg-rose-100 px-2 py-1 text-xs font-bold text-rose-800">VENCIDO</span>
                  <p className="mt-1 text-xs text-stone-500">{p.fechaVencimiento ? new Date(p.fechaVencimiento).toLocaleDateString('es-AR') : ''}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center gap-3 border-b border-stone-200 p-5">
          <AlertTriangle size={20} className="text-amber-600" />
          <div>
            <h2 className="font-bold">Próximos a vencer — 30 días</h2>
            <p className="text-sm text-stone-500">{proximos.length} producto{proximos.length !== 1 ? 's' : ''} en los próximos 30 días.</p>
          </div>
        </div>
        {proximos.length > 0 ? (
          <div className="divide-y divide-stone-100">
            {proximos.map((p) => {
              const dias = diasParaVencer(p.fechaVencimiento)
              const { color, label } = urgencia(dias)
              return (
                <div key={p.id} className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-3">
                    <div className={`grid h-10 w-10 place-items-center rounded-md text-sm font-bold text-white ${color}`}>
                      {label}
                    </div>
                    <div>
                      <p className="font-semibold">{p.nombre}</p>
                      <p className="text-sm text-stone-500">
                        {p.stockActual} en stock · vence {new Date(p.fechaVencimiento).toLocaleDateString('es-AR')}
                      </p>
                    </div>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-xs font-semibold ${dias <= 3 ? 'bg-rose-50 text-rose-700' : dias <= 7 ? 'bg-amber-50 text-amber-700' : 'bg-stone-50 text-stone-600'}`}>
                    {dias === 1 ? 'Mañana' : `En ${dias} días`}
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 p-10 text-center">
            <CheckCircle size={40} className="text-emerald-500" />
            <p className="font-semibold text-stone-700">No hay productos próximos a vencer</p>
            <p className="text-sm text-stone-500">En los próximos 30 días todo está en orden.</p>
          </div>
        )}
      </Card>
    </div>
  )
}
