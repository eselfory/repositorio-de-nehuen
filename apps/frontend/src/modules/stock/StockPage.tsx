import { useEffect, useState } from 'react'
import { PackagePlus, SlidersHorizontal } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'
import type { Producto } from '../../types'

type Movimiento = {
  id: string
  tipo: string
  cantidad: number
  stockAntes: number
  stockDespues: number
  motivo?: string
  createdAt: string
  producto: Producto
}

export function StockPage() {
  const [productos, setProductos] = useState<Producto[]>([])
  const [movimientos, setMovimientos] = useState<Movimiento[]>([])
  const [productoId, setProductoId] = useState('')
  const [cantidad, setCantidad] = useState('')
  const [stockNuevo, setStockNuevo] = useState('')
  const [motivo, setMotivo] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)

  async function load() {
    const [productosRes, movimientosRes] = await Promise.all([
      api.get<Producto[]>('/productos'),
      api.get<Movimiento[]>('/stock')
    ])
    setProductos(productosRes.data)
    setMovimientos(movimientosRes.data)
    setProductoId((current) => current || productosRes.data[0]?.id || '')
  }

  useEffect(() => {
    load().catch(() => undefined)
  }, [])

  async function ingreso() {
    const cantidadNumber = Number(cantidad)
    if (!productoId || !Number.isInteger(cantidadNumber) || cantidadNumber <= 0) {
      setStatus('Ingresa una cantidad valida.')
      return
    }

    setLoading(true)
    setStatus('')
    try {
      await api.post('/stock/ingreso', { productoId, cantidad: cantidadNumber, motivo: motivo || 'Ingreso manual' })
      setCantidad('')
      setMotivo('')
      setStatus('Mercaderia ingresada.')
      await load()
    } catch (error: any) {
      setStatus(error.response?.data?.message ?? 'No pude ingresar mercaderia.')
    } finally {
      setLoading(false)
    }
  }

  async function ajuste() {
    const stockNuevoNumber = Number(stockNuevo)
    if (!productoId || stockNuevo === '' || !Number.isInteger(stockNuevoNumber) || stockNuevoNumber < 0) {
      setStatus('Ingresa el stock nuevo.')
      return
    }

    setLoading(true)
    setStatus('')
    try {
      await api.post('/stock/ajuste', { productoId, stockNuevo: stockNuevoNumber, motivo: motivo || 'Ajuste manual' })
      setStockNuevo('')
      setMotivo('')
      setStatus('Stock ajustado.')
      await load()
    } catch (error: any) {
      setStatus(error.response?.data?.message ?? 'No pude ajustar el stock.')
    } finally {
      setLoading(false)
    }
  }

  const productoSeleccionado = productos.find((producto) => producto.id === productoId)

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[360px_1fr]">
      <Card className="p-5">
        <h2 className="text-xl font-bold">Stock</h2>
        <p className="mt-1 text-sm text-stone-500">Ingresos, ajustes y movimientos</p>
        <label htmlFor="stock-producto" className="mt-5 block text-sm font-semibold">Producto</label>
        <select id="stock-producto" className="mt-1 h-11 w-full rounded-md border border-stone-300 px-3" value={productoId} onChange={(e) => setProductoId(e.target.value)}>
          {productos.map((producto) => <option key={producto.id} value={producto.id}>{producto.nombre}</option>)}
        </select>
        {productoSeleccionado && (
          <p className="mt-2 rounded-md bg-stone-50 px-3 py-2 text-sm text-stone-600">
            Stock actual: <strong className="text-ink">{productoSeleccionado.stockActual}</strong>
          </p>
        )}
        <label htmlFor="stock-cantidad" className="mt-4 block text-sm font-semibold">Cantidad ingreso</label>
        <input id="stock-cantidad" className="mt-1 h-11 w-full rounded-md border border-stone-300 px-3" type="number" min={1} placeholder="Ej: 12" value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
        <label htmlFor="stock-nuevo" className="mt-4 block text-sm font-semibold">Stock nuevo</label>
        <input id="stock-nuevo" className="mt-1 h-11 w-full rounded-md border border-stone-300 px-3" type="number" min={0} placeholder={productoSeleccionado ? `Actual: ${productoSeleccionado.stockActual}` : 'Ej: 20'} value={stockNuevo} onChange={(e) => setStockNuevo(e.target.value)} />
        <label htmlFor="stock-motivo" className="mt-4 block text-sm font-semibold">Motivo</label>
        <input id="stock-motivo" className="mt-1 h-11 w-full rounded-md border border-stone-300 px-3" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        {status && <p className="mt-3 rounded-md bg-stone-50 px-3 py-2 text-sm font-medium text-brand-700">{status}</p>}
        <div className="mt-5 grid gap-2">
          <Button type="button" icon={<PackagePlus size={17} />} onClick={ingreso} disabled={!productoId || loading}>Ingresar mercaderia</Button>
          <Button type="button" variant="secondary" icon={<SlidersHorizontal size={17} />} onClick={ajuste} disabled={!productoId || loading}>Ajustar stock</Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-stone-200 p-5">
          <h3 className="font-bold">Movimientos recientes</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-stone-50 text-stone-500">
              <tr><th className="px-5 py-3">Producto</th><th>Tipo</th><th>Cantidad</th><th>Antes</th><th>Despues</th><th>Motivo</th></tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {movimientos.map((mov) => (
                <tr key={mov.id}>
                  <td className="px-5 py-3 font-semibold">{mov.producto.nombre}</td>
                  <td>{mov.tipo}</td>
                  <td>{mov.cantidad}</td>
                  <td>{mov.stockAntes}</td>
                  <td>{mov.stockDespues}</td>
                  <td>{mov.motivo || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
