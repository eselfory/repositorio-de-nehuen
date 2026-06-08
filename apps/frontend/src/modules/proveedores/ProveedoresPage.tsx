import { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'

type Proveedor = {
  id: string
  nombre: string
  telefono?: string
  email?: string
  direccion?: string
  _count?: { productos: number }
}

export function ProveedoresPage() {
  const [proveedores, setProveedores] = useState<Proveedor[]>([])
  const [form, setForm] = useState({ nombre: '', telefono: '', email: '', direccion: '', notas: '' })

  async function load() {
    const { data } = await api.get<Proveedor[]>('/proveedores')
    setProveedores(data)
  }

  useEffect(() => { load().catch(() => undefined) }, [])

  async function crear() {
    await api.post('/proveedores', form)
    setForm({ nombre: '', telefono: '', email: '', direccion: '', notas: '' })
    await load()
  }

  async function eliminar(id: string) {
    await api.delete(`/proveedores/${id}`)
    await load()
  }

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[360px_1fr]">
      <Card className="p-5">
        <h2 className="text-xl font-bold">Proveedores</h2>
        <div className="mt-5 space-y-3">
          <input className="h-11 w-full rounded-md border border-stone-300 px-3" placeholder="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          <input className="h-11 w-full rounded-md border border-stone-300 px-3" placeholder="Telefono" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
          <input className="h-11 w-full rounded-md border border-stone-300 px-3" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="h-11 w-full rounded-md border border-stone-300 px-3" placeholder="Direccion" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} />
          <Button className="w-full" icon={<Plus size={17} />} disabled={!form.nombre.trim()} onClick={crear}>Guardar proveedor</Button>
        </div>
      </Card>
      <Card className="overflow-hidden">
        <div className="border-b border-stone-200 p-5"><h3 className="font-bold">Listado</h3></div>
        <div className="divide-y divide-stone-100">
          {proveedores.map((proveedor) => (
            <div key={proveedor.id} className="flex items-center justify-between gap-3 p-5">
              <div>
                <p className="font-bold">{proveedor.nombre}</p>
                <p className="text-sm text-stone-500">{proveedor.telefono || '-'} · {proveedor.email || '-'}</p>
              </div>
              <button className="grid h-9 w-9 place-items-center rounded-md text-rose-600 hover:bg-rose-50" onClick={() => eliminar(proveedor.id)} title="Eliminar">
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
