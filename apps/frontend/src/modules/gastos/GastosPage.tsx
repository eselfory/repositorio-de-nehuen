import { useEffect, useState } from 'react'
import { Plus, ReceiptText, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { MoneyInput } from '../../components/ui/MoneyInput'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../services/api'

type Gasto = {
  id: string
  descripcion: string
  monto: number
  categoria: string
  createdAt: string
  usuario?: { nombre: string }
}

type GastosData = {
  gastos: Gasto[]
  total: number
  cantidad: number
  categorias: string[]
}

const CATEGORIA_COLORS: Record<string, string> = {
  MERCADERIA: 'bg-blue-100 text-blue-800',
  SERVICIOS: 'bg-purple-100 text-purple-800',
  SUELDOS: 'bg-emerald-100 text-emerald-800',
  ALQUILER: 'bg-orange-100 text-orange-800',
  IMPUESTOS: 'bg-red-100 text-red-800',
  ENVIOS: 'bg-cyan-100 text-cyan-800',
  OTROS: 'bg-stone-100 text-stone-700'
}

export function GastosPage() {
  const toast = useToast()
  const [data, setData] = useState<GastosData | null>(null)
  const [form, setForm] = useState({ descripcion: '', monto: '', categoria: 'OTROS' })
  const [loading, setLoading] = useState(false)

  async function load() {
    const res = await api.get<GastosData>('/gastos')
    setData(res.data)
    if (res.data.categorias.length && form.categoria === 'OTROS') {
      setForm((f) => ({ ...f, categoria: res.data.categorias[0] ?? 'OTROS' }))
    }
  }

  useEffect(() => {
    load().catch(() => toast.error('No pude cargar los gastos.'))
  }, [])

  async function guardar(event: React.FormEvent) {
    event.preventDefault()
    const monto = Number(form.monto)
    if (!form.descripcion.trim() || !monto || monto <= 0) {
      toast.warning('Ingresa una descripcion y un monto valido.')
      return
    }
    setLoading(true)
    try {
      await api.post('/gastos', {
        descripcion: form.descripcion.trim(),
        monto,
        categoria: form.categoria
      })
      toast.success('Gasto registrado.')
      setForm({ descripcion: '', monto: '', categoria: form.categoria })
      await load()
    } catch {
      toast.error('No pude registrar el gasto.')
    } finally {
      setLoading(false)
    }
  }

  async function eliminar(gasto: Gasto) {
    if (!window.confirm(`Eliminar gasto "${gasto.descripcion}"?`)) return
    try {
      await api.delete(`/gastos/${gasto.id}`)
      toast.success('Gasto eliminado.')
      await load()
    } catch {
      toast.error('No pude eliminar el gasto.')
    }
  }

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[360px_1fr]">
      <Card className="p-5">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-rose-600 text-white">
            <ReceiptText size={20} />
          </div>
          <div>
            <h2 className="text-xl font-bold">Gastos</h2>
            <p className="text-sm text-stone-500">Egresos del turno</p>
          </div>
        </div>

        <form onSubmit={guardar} className="space-y-3">
          <label className="grid gap-1 text-sm font-semibold">
            Descripcion
            <input
              className="input"
              placeholder="Ej: Electricidad, delivery, ..."
              value={form.descripcion}
              onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Monto
            <MoneyInput
              placeholder="0"
              value={form.monto}
              onChange={(raw) => setForm({ ...form, monto: raw })}
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Categoria
            <select
              className="input"
              value={form.categoria}
              onChange={(e) => setForm({ ...form, categoria: e.target.value })}
            >
              {(data?.categorias ?? ['OTROS']).map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </label>
          <Button type="submit" className="w-full" icon={<Plus size={17} />} disabled={loading}>
            Registrar gasto
          </Button>
        </form>

        {data && (
          <div className="mt-5 rounded-md bg-rose-50 p-4">
            <p className="text-sm text-rose-700">Total gastos hoy</p>
            <p className="text-2xl font-bold text-rose-800">{money(data.total)}</p>
            <p className="text-xs text-rose-600">{data.cantidad} registro{data.cantidad !== 1 ? 's' : ''}</p>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-stone-200 p-5">
          <h3 className="font-bold">Gastos de hoy</h3>
        </div>
        <div className="divide-y divide-stone-100">
          {(data?.gastos ?? []).map((gasto) => (
            <div key={gasto.id} className="flex items-center justify-between gap-3 p-4">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="font-semibold">{gasto.descripcion}</p>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${CATEGORIA_COLORS[gasto.categoria] ?? CATEGORIA_COLORS['OTROS']}`}>
                    {gasto.categoria}
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-stone-500">
                  {new Date(gasto.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                  {gasto.usuario ? ` · ${gasto.usuario.nombre}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-lg font-bold text-rose-700">{money(Number(gasto.monto))}</span>
                <button
                  onClick={() => eliminar(gasto)}
                  className="grid h-8 w-8 place-items-center rounded-md text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Eliminar"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
          {!data?.gastos.length && (
            <div className="p-8 text-center text-sm text-stone-500">
              No hay gastos registrados hoy.
            </div>
          )}
        </div>
      </Card>
    </div>
  )
}

function money(value: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value)
}
