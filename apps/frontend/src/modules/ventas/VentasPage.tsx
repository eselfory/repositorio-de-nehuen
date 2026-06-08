import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Barcode, Clock, CreditCard, History, Minus, Plus, ReceiptText, Search, Trash2, Wallet, XCircle } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'
import type { Categoria, Producto, Venta } from '../../types'

type ItemCarrito = Producto & { cantidad: number }
type MetodoPago = 'EFECTIVO' | 'DEBITO' | 'CREDITO' | 'TRANSFERENCIA'

export function VentasPage() {
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [productos, setProductos] = useState<Producto[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [ventas, setVentas] = useState<Venta[]>([])
  const [cajaAbierta, setCajaAbierta] = useState<boolean | null>(null)
  const [items, setItems] = useState<ItemCarrito[]>([])
  const [showCobro, setShowCobro] = useState(false)
  const [showHistorial, setShowHistorial] = useState(false)
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('EFECTIVO')
  const [montoRecibido, setMontoRecibido] = useState('')
  const [loading, setLoading] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)

  const filtrados = useMemo(
    () => productos.filter((p) => {
      const matchQuery = debouncedQuery
        ? `${p.nombre} ${p.codigoBarras ?? ''}`.toLowerCase().includes(debouncedQuery.toLowerCase())
        : true
      const matchCat = categoriaId ? p.categoria?.id === categoriaId : true
      return matchQuery && matchCat
    }),
    [productos, debouncedQuery, categoriaId]
  )

  const total = useMemo(() => items.reduce((sum, item) => sum + Number(item.precioVenta) * item.cantidad, 0), [items])
  const recibido = Number(montoRecibido || 0)
  const vuelto = Math.max(0, recibido - total)
  const efectivoInsuficiente = metodoPago === 'EFECTIVO' && recibido > 0 && recibido < total

  function handleQueryChange(value: string) {
    setQuery(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => setDebouncedQuery(value), 200)
  }

  function handleScannerSubmit(value: string) {
    const codigo = value.trim()
    if (!codigo) return
    const producto = productos.find((p) => p.codigoBarras === codigo)
    if (!producto) {
      setMensaje(`No encontre un producto con codigo ${codigo}.`)
      return
    }
    add(producto)
    setQuery('')
    setDebouncedQuery('')
    setMensaje(`Escaneado: ${producto.nombre}.`)
  }

  async function load() {
    const [productosRes, categoriasRes, ventasRes, cajaRes] = await Promise.all([
      api.get<Producto[]>('/productos'),
      api.get<Categoria[]>('/productos/categorias'),
      api.get<Venta[]>('/ventas/hoy'),
      api.get('/caja/actual')
    ])
    setProductos(productosRes.data)
    setCategorias(categoriasRes.data)
    setVentas(ventasRes.data)
    setCajaAbierta(cajaRes.data !== null)
  }

  useEffect(() => {
    load().catch(() => setMensaje('No pude cargar los datos.'))
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [])

  function add(producto: Producto) {
    setMensaje('')
    if (producto.stockActual <= 0) {
      setMensaje('Producto sin stock.')
      return
    }
    setItems((current) => {
      const exists = current.find((item) => item.id === producto.id)
      if (exists) {
        if (exists.cantidad >= producto.stockActual) return current
        return current.map((item) => (item.id === producto.id ? { ...item, cantidad: item.cantidad + 1 } : item))
      }
      return [...current, { ...producto, cantidad: 1 }]
    })
  }

  function openCobro() {
    if (!items.length) return
    setMetodoPago('EFECTIVO')
    setMontoRecibido(String(total))
    setShowCobro(true)
  }

  async function cobrar() {
    if (!items.length || efectivoInsuficiente) return
    setLoading(true)
    setMensaje('')
    try {
      await api.post('/ventas', {
        metodoPago,
        items: items.map((item) => ({ productoId: item.id, cantidad: item.cantidad }))
      })
      setMensaje(metodoPago === 'EFECTIVO' ? `Venta registrada. Vuelto: ${money(vuelto)}.` : 'Venta registrada.')
      setItems([])
      setShowCobro(false)
      setMontoRecibido('')
      await load()
    } catch {
      setMensaje('No pude registrar la venta. Revisa stock o caja.')
    } finally {
      setLoading(false)
    }
  }

  async function anularVenta(venta: Venta) {
    if (!window.confirm(`Anular ticket #${venta.numero}? Se revertirá el stock.`)) return
    try {
      await api.put(`/ventas/${venta.id}/anular`)
      await load()
    } catch {
      setMensaje('No pude anular la venta.')
    }
  }

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[1.2fr_0.8fr]">
      <Card className="p-5">
        {cajaAbierta === false && (
          <div className="mb-4 flex items-center gap-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle size={17} className="shrink-0" />
            No hay caja abierta. Las ventas se registrarán sin caja. Abrí la caja antes de empezar el turno.
          </div>
        )}

        <div className="mb-3 flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-3 text-stone-400" size={18} />
            <input
              ref={searchRef}
              className="input pl-10"
              placeholder="Buscar por nombre o codigo"
              value={query}
              onChange={(e) => handleQueryChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleScannerSubmit(e.currentTarget.value)
                }
              }}
              autoFocus
            />
          </label>
          <Button variant="secondary" icon={<History size={18} />} onClick={() => setShowHistorial(true)}>Historial</Button>
          <Button variant="secondary" icon={<Barcode size={18} />} onClick={() => { searchRef.current?.focus(); setMensaje('Escanea ahora. Si el scanner manda Enter, se agrega al carrito automaticamente.') }}>Escaner</Button>
        </div>

        {categorias.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-2">
            <button
              onClick={() => setCategoriaId('')}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${!categoriaId ? 'bg-brand-600 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700'}`}
            >
              Todos
            </button>
            {categorias.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setCategoriaId(cat.id === categoriaId ? '' : cat.id)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${cat.id === categoriaId ? 'bg-brand-600 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-200 dark:hover:bg-stone-700'}`}
              >
                {cat.nombre}
              </button>
            ))}
          </div>
        )}

        {mensaje && <p className="mb-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">{mensaje}</p>}

        <div className="grid gap-3 sm:grid-cols-2">
          {filtrados.map((producto) => (
            <button
              key={producto.id}
              onClick={() => add(producto)}
              className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-left transition hover:border-brand-600 hover:bg-white disabled:opacity-50 dark:border-stone-700 dark:bg-stone-800 dark:hover:border-brand-500 dark:hover:bg-stone-700"
              disabled={producto.stockActual <= 0}
            >
              <p className="font-bold text-ink dark:text-stone-100">{producto.nombre}</p>
              <p className="mt-1 text-sm text-stone-500">{producto.codigoBarras ?? 'Sin codigo'} · Stock {producto.stockActual}</p>
              <p className="mt-3 text-xl font-bold text-brand-700 dark:text-white">{money(Number(producto.precioVenta))}</p>
            </button>
          ))}
          {!filtrados.length && <div className="col-span-2 rounded-md bg-stone-50 p-5 text-sm text-stone-500 dark:bg-stone-800 dark:text-stone-300">No encontre productos.</div>}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 text-lg font-bold">Carrito</h2>
        <div className="min-h-64 space-y-3">
          {items.map((item) => (
            <div key={item.id} className="rounded-md border border-stone-200 p-3 dark:border-stone-700 dark:bg-stone-800">
              <div className="mb-3 flex justify-between gap-3">
                <p className="font-semibold">{item.nombre}</p>
                <button onClick={() => setItems(items.filter((x) => x.id !== item.id))} className="text-rose-600" title="Quitar">
                  <Trash2 size={18} />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <IconButton onClick={() => setItems(items.map((x) => (x.id === item.id ? { ...x, cantidad: Math.max(1, x.cantidad - 1) } : x)))} icon={<Minus size={15} />} />
                  <span className="w-8 text-center font-bold">{item.cantidad}</span>
                  <IconButton onClick={() => setItems(items.map((x) => (x.id === item.id ? { ...x, cantidad: Math.min(x.stockActual, x.cantidad + 1) } : x)))} icon={<Plus size={15} />} />
                </div>
                <span className="font-bold">{money(Number(item.precioVenta) * item.cantidad)}</span>
              </div>
            </div>
          ))}
          {!items.length && <div className="rounded-md bg-stone-50 p-5 text-sm text-stone-500 dark:bg-stone-800 dark:text-stone-300">Agrega productos para cobrar.</div>}
        </div>
        <div className="mt-5 border-t border-stone-200 pt-4">
          <div className="mb-4 flex items-center justify-between text-2xl font-bold">
            <span>Total</span>
            <span>{money(total)}</span>
          </div>
          <Button className="w-full" disabled={!items.length} onClick={openCobro}>Cobrar</Button>
        </div>
      </Card>

      {showCobro && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4">
          <Card className="w-full max-w-md p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-md bg-brand-600 text-white"><ReceiptText size={20} /></div>
              <div><h3 className="text-lg font-bold">Cobrar venta</h3><p className="text-sm text-stone-500">Total {money(total)}</p></div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <PayButton active={metodoPago === 'EFECTIVO'} icon={<Wallet size={17} />} label="Efectivo" onClick={() => { setMetodoPago('EFECTIVO'); setMontoRecibido(String(total)) }} />
              <PayButton active={metodoPago === 'DEBITO'} icon={<CreditCard size={17} />} label="Debito" onClick={() => setMetodoPago('DEBITO')} />
              <PayButton active={metodoPago === 'CREDITO'} icon={<CreditCard size={17} />} label="Credito" onClick={() => setMetodoPago('CREDITO')} />
              <PayButton active={metodoPago === 'TRANSFERENCIA'} icon={<CreditCard size={17} />} label="Transferencia" onClick={() => setMetodoPago('TRANSFERENCIA')} />
            </div>

            {metodoPago === 'EFECTIVO' && (
              <div className="mt-4">
                <label htmlFor="monto-recibido" className="text-sm font-semibold">Cliente paga con</label>
                <input
                  id="monto-recibido"
                  className="mt-1 h-12 w-full rounded-md border border-stone-300 px-3 text-xl font-bold outline-brand-600"
                  type="number"
                  min={0}
                  value={montoRecibido}
                  onChange={(e) => setMontoRecibido(e.target.value)}
                />
                <div className={`mt-3 rounded-md p-3 ${efectivoInsuficiente ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>
                  {efectivoInsuficiente ? 'Falta efectivo.' : `Vuelto: ${money(vuelto)}`}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[1000, 2000, 5000, 10000, 20000, 50000].map((amount) => (
                    <button key={amount} className="rounded-md border border-stone-200 px-2 py-2 text-sm font-semibold hover:border-brand-600" onClick={() => setMontoRecibido(String(amount))}>
                      {money(amount)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => setShowCobro(false)}>Cancelar</Button>
              <Button onClick={cobrar} disabled={loading || efectivoInsuficiente}>{loading ? 'Cobrando...' : 'Confirmar cobro'}</Button>
            </div>
          </Card>
        </div>
      )}

      {showHistorial && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/30 p-4">
          <Card className="w-full max-w-lg max-h-[80vh] overflow-y-auto p-5">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2"><Clock size={18} /><h3 className="text-lg font-bold">Ventas de hoy</h3></div>
              <Button variant="secondary" onClick={() => setShowHistorial(false)}>Cerrar</Button>
            </div>
            <div className="divide-y divide-stone-100">
              {ventas.map((venta) => (
                <div key={venta.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className={`font-semibold ${venta.estado === 'ANULADA' ? 'line-through text-stone-400' : ''}`}>
                        Ticket #{venta.numero}
                      </span>
                      {venta.estado === 'ANULADA' && <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-xs text-rose-700">ANULADA</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`font-bold ${venta.estado === 'ANULADA' ? 'text-stone-400' : ''}`}>{money(Number(venta.total))}</span>
                      {venta.estado !== 'ANULADA' && (
                        <button
                          onClick={() => anularVenta(venta)}
                          className="grid h-8 w-8 place-items-center rounded-md text-rose-500 hover:bg-rose-50"
                          title="Anular venta"
                        >
                          <XCircle size={17} />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-stone-500">
                    {venta.metodoPago} · {new Date(venta.createdAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              ))}
              {!ventas.length && <p className="py-4 text-sm text-stone-500">Sin ventas hoy todavia.</p>}
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}

function IconButton({ icon, onClick }: { icon: React.ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="grid h-8 w-8 place-items-center rounded-md border border-stone-200 bg-white">{icon}</button>
}

function PayButton({ active, icon, label, onClick }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-11 items-center justify-center gap-2 rounded-md border text-sm font-semibold ${active ? 'border-brand-600 bg-brand-600 text-white' : 'border-stone-200 bg-white text-ink'}`}
    >
      {icon}{label}
    </button>
  )
}

function money(value: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value)
}
