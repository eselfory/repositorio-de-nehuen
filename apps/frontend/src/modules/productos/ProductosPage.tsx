import { useEffect, useMemo, useRef, useState } from 'react'
import { Barcode, Edit2, Plus, Search, Trash2, X } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { MoneyInput } from '../../components/ui/MoneyInput'
import { useToast } from '../../components/ui/Toast'
import { api } from '../../services/api'
import type { Categoria, Producto } from '../../types'

type ProductForm = {
  nombre: string
  codigoBarras: string
  categoriaId: string
  precioCompra: string
  precioVenta: string
  stockActual: string
  stockMinimo: string
  fechaVencimiento: string
}

const baseForm = (categoriaId = ''): ProductForm => ({
  nombre: '',
  codigoBarras: '',
  categoriaId,
  precioCompra: '',
  precioVenta: '',
  stockActual: '0',
  stockMinimo: '5',
  fechaVencimiento: ''
})

export function ProductosPage() {
  const toast = useToast()
  const [productos, setProductos] = useState<Producto[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ProductForm>(baseForm())
  const [loading, setLoading] = useState(false)
  const barcodeRef = useRef<HTMLInputElement | null>(null)

  async function load() {
    const [productosRes, categoriasRes] = await Promise.all([
      api.get<Producto[]>('/productos'),
      api.get<Categoria[]>('/productos/categorias')
    ])
    setProductos(productosRes.data)
    setCategorias(categoriasRes.data)
    setForm((current) => ({
      ...current,
      categoriaId: current.categoriaId || categoriasRes.data[0]?.id || ''
    }))
  }

  useEffect(() => {
    load().catch(() => toast.error('No pude cargar los productos.'))
  }, [])

  const filtrados = useMemo(
    () => productos.filter((p) => p.nombre.toLowerCase().includes(query.toLowerCase()) || (p.codigoBarras ?? '').includes(query)),
    [productos, query]
  )

  function openNew() {
    setEditingId(null)
    setForm(baseForm(categorias[0]?.id || ''))
    setFormOpen(true)
  }

  function openEdit(producto: Producto) {
    setEditingId(producto.id)
    setForm({
      nombre: producto.nombre,
      codigoBarras: producto.codigoBarras ?? '',
      categoriaId: producto.categoria?.id || categorias[0]?.id || '',
      precioCompra: String(producto.precioCompra),
      precioVenta: String(producto.precioVenta),
      stockActual: String(producto.stockActual),
      stockMinimo: String(producto.stockMinimo),
      fechaVencimiento: producto.fechaVencimiento
        ? new Date(producto.fechaVencimiento).toISOString().slice(0, 10)
        : ''
    })
    setFormOpen(true)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()

    if (!form.categoriaId) {
      toast.warning('Primero carga una categoria.')
      return
    }

    const payload = {
      nombre: form.nombre.trim(),
      codigoBarras: form.codigoBarras.trim(),
      categoriaId: form.categoriaId,
      precioCompra: Number(form.precioCompra),
      precioVenta: Number(form.precioVenta),
      stockActual: Number(form.stockActual || 0),
      stockMinimo: Number(form.stockMinimo || 0),
      fechaVencimiento: form.fechaVencimiento || undefined
    }

    if (!payload.nombre || payload.precioCompra <= 0 || payload.precioVenta <= 0 || payload.stockActual < 0 || payload.stockMinimo < 0) {
      toast.warning('Revisa nombre, precios y stock.')
      return
    }

    setLoading(true)
    try {
      if (editingId) {
        await api.put(`/productos/${editingId}`, payload)
        toast.success('Producto actualizado.')
      } else {
        await api.post('/productos', payload)
        toast.success('Producto creado.')
      }
      setFormOpen(false)
      await load()
    } catch (error: any) {
      toast.error(error.response?.data?.message ?? 'No pude guardar el producto.')
    } finally {
      setLoading(false)
    }
  }

  async function remove(producto: Producto) {
    if (!window.confirm(`Eliminar ${producto.nombre}?`)) return
    setLoading(true)
    try {
      await api.delete(`/productos/${producto.id}`)
      toast.success('Producto eliminado.')
      await load()
    } catch (error: any) {
      toast.error(error.response?.data?.message ?? 'No pude eliminar el producto.')
    } finally {
      setLoading(false)
    }
  }

  function scannerBarcodeReady(value: string) {
    const codigo = value.trim()
    if (!codigo) {
      toast.warning('Escanea el codigo con el cursor en el campo.')
      return
    }
    setForm((current) => ({ ...current, codigoBarras: codigo }))
    toast.success(`Codigo leido: ${codigo}`)
  }

  return (
    <div className={`grid gap-5 pb-20 ${formOpen ? 'xl:grid-cols-[1fr_380px]' : ''}`}>
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-stone-200 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-bold">Productos</h2>
            <p className="text-sm text-stone-500">Lista, precios y stock actual</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative">
              <Search className="absolute left-3 top-3 text-stone-400" size={18} />
              <input
                className="h-11 w-full rounded-md border border-stone-300 pl-10 pr-3 outline-brand-600 md:w-72"
                placeholder="Buscar producto"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <Button type="button" icon={<Plus size={18} />} onClick={openNew}>
              Nuevo
            </Button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-stone-50 text-stone-500">
              <tr>
                <th className="px-5 py-3">Producto</th>
                <th className="px-5 py-3">Codigo</th>
                <th className="px-5 py-3">Compra</th>
                <th className="px-5 py-3">Venta</th>
                <th className="px-5 py-3">Margen</th>
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtrados.map((producto) => {
                const compra = Number(producto.precioCompra)
                const venta = Number(producto.precioVenta)
                const margen = venta > 0 ? Math.round(((venta - compra) / venta) * 100) : 0
                return (
                  <tr key={producto.id}>
                    <td className="px-5 py-4 font-semibold">{producto.nombre}</td>
                    <td className="px-5 py-4 text-stone-500">{producto.codigoBarras ?? '-'}</td>
                    <td className="px-5 py-4">{money(compra)}</td>
                    <td className="px-5 py-4">{money(venta)}</td>
                    <td className="px-5 py-4 text-emerald-700">{margen}%</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-md px-2 py-1 font-bold ${producto.stockActual <= producto.stockMinimo ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                        {producto.stockActual}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" className="h-10 w-10 px-0" icon={<Edit2 size={16} />} onClick={() => openEdit(producto)} aria-label={`Editar ${producto.nombre}`} title="Editar" />
                        <Button type="button" variant="danger" className="h-10 w-10 px-0" icon={<Trash2 size={16} />} onClick={() => remove(producto)} disabled={loading} aria-label={`Eliminar ${producto.nombre}`} title="Eliminar" />
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!filtrados.length && (
                <tr>
                  <td className="px-5 py-8 text-center text-stone-500" colSpan={7}>
                    No hay productos para mostrar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {formOpen && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">{editingId ? 'Editar producto' : 'Nuevo producto'}</h3>
              <p className="text-sm text-stone-500">Datos basicos para vender y controlar stock</p>
            </div>
            <Button type="button" variant="ghost" className="h-10 w-10 px-0" icon={<X size={18} />} onClick={() => setFormOpen(false)} aria-label="Cerrar formulario" />
          </div>

          <form className="grid gap-3" onSubmit={save}>
            <Field label="Nombre">
              <input className="input" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej: Papas fritas Kento" />
            </Field>
            <div className="grid gap-1 text-sm font-semibold">
              <label htmlFor="producto-codigo-barras">Codigo de barras</label>
              <div className="flex gap-2">
                <input
                  id="producto-codigo-barras"
                  ref={barcodeRef}
                  className="input"
                  value={form.codigoBarras}
                  onChange={(e) => setForm({ ...form, codigoBarras: e.target.value.trim() })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      scannerBarcodeReady(e.currentTarget.value)
                    }
                  }}
                  inputMode="numeric"
                  placeholder="Escanea o escribi el codigo"
                />
                <Button
                  type="button"
                  variant="secondary"
                  className="h-11 px-3"
                  icon={<Barcode size={17} />}
                  onClick={() => {
                    barcodeRef.current?.focus()
                    toast.info('Escanea el codigo de barras ahora.')
                  }}
                >
                  Escanear
                </Button>
              </div>
            </div>
            <Field label="Categoria">
              <select className="input" value={form.categoriaId} onChange={(e) => setForm({ ...form, categoriaId: e.target.value })}>
                {categorias.map((categoria) => (
                  <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Compra">
                <MoneyInput value={form.precioCompra} onChange={(raw) => setForm({ ...form, precioCompra: raw })} placeholder="Ej: 1.200" />
              </Field>
              <Field label="Venta">
                <MoneyInput value={form.precioVenta} onChange={(raw) => setForm({ ...form, precioVenta: raw })} placeholder="Ej: 2.000" />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Stock">
                <input className="input" type="number" min="0" step="1" value={form.stockActual} onChange={(e) => setForm({ ...form, stockActual: e.target.value })} />
              </Field>
              <Field label="Minimo">
                <input className="input" type="number" min="0" step="1" value={form.stockMinimo} onChange={(e) => setForm({ ...form, stockMinimo: e.target.value })} />
              </Field>
            </div>
            <Field label="Fecha de vencimiento (opcional)">
              <input
                className="input"
                type="date"
                value={form.fechaVencimiento}
                onChange={(e) => setForm({ ...form, fechaVencimiento: e.target.value })}
              />
              {form.fechaVencimiento && (() => {
                const dias = Math.ceil((new Date(form.fechaVencimiento).getTime() - Date.now()) / 86400000)
                return (
                  <p className={`mt-1 text-xs font-medium ${dias < 0 ? 'text-rose-600' : dias <= 7 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {dias < 0 ? `Vencido hace ${Math.abs(dias)} días` : dias === 0 ? 'Vence hoy' : `Vence en ${dias} días`}
                  </p>
                )
              })()}
            </Field>
            <Button type="submit" icon={<Plus size={17} />} disabled={loading}>
              {editingId ? 'Guardar cambios' : 'Crear producto'}
            </Button>
          </form>
        </Card>
      )}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-semibold">
      {label}
      {children}
    </label>
  )
}

function money(value: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value)
}
