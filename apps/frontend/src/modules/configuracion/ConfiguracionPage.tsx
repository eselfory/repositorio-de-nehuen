import { useEffect, useState } from 'react'
import { Save, ScanLine } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'

export function ConfiguracionPage() {
  const [form, setForm] = useState({
    negocioNombre: 'Mi kiosco',
    moneda: 'ARS',
    scannerModo: 'TECLADO_USB',
    scannerSufijoEnter: true,
    impresoraTickets: '',
    puntoVenta: ''
  })
  const [codigo, setCodigo] = useState('')
  const [scannerResultado, setScannerResultado] = useState('')

  useEffect(() => {
    api.get('/configuracion').then((res) => setForm((current) => ({ ...current, ...res.data }))).catch(() => undefined)
  }, [])

  async function guardar() {
    await api.put('/configuracion/setup', form)
  }

  async function probarScanner() {
    const { data } = await api.post('/configuracion/scanner/test', { codigo })
    setScannerResultado(data.producto ? `Detectado: ${data.producto.nombre}` : `Codigo leido: ${data.codigo}`)
  }

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[1fr_360px]">
      <Card className="p-5">
        <h2 className="text-xl font-bold">Configuracion inicial</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <Field label="Nombre del negocio" value={form.negocioNombre} onChange={(value) => setForm({ ...form, negocioNombre: value })} />
          <Field label="Moneda" value={form.moneda} onChange={(value) => setForm({ ...form, moneda: value })} />
          <label className="block">
            <span className="text-sm font-semibold">Scanner</span>
            <select className="mt-1 h-11 w-full rounded-md border border-stone-300 px-3" value={form.scannerModo} onChange={(e) => setForm({ ...form, scannerModo: e.target.value })}>
              <option value="TECLADO_USB">USB tipo teclado</option>
              <option value="CAMARA">Camara</option>
              <option value="NINGUNO">Sin scanner</option>
            </select>
          </label>
          <Field label="Impresora tickets" value={form.impresoraTickets} onChange={(value) => setForm({ ...form, impresoraTickets: value })} />
          <Field label="Punto de venta" value={form.puntoVenta} onChange={(value) => setForm({ ...form, puntoVenta: value })} />
        </div>
        <Button className="mt-5" icon={<Save size={17} />} onClick={guardar}>Guardar configuracion</Button>
      </Card>

      <Card className="p-5">
        <h3 className="font-bold">Prueba de scanner</h3>
        <input className="mt-4 h-11 w-full rounded-md border border-stone-300 px-3" autoFocus placeholder="Escanea un codigo" value={codigo} onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') probarScanner() }} />
        <Button className="mt-3 w-full" variant="secondary" icon={<ScanLine size={17} />} onClick={probarScanner} disabled={!codigo}>Probar</Button>
        {scannerResultado && <p className="mt-4 rounded-md bg-stone-50 p-3 text-sm">{scannerResultado}</p>}
      </Card>
    </div>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label className="block"><span className="text-sm font-semibold">{label}</span><input className="mt-1 h-11 w-full rounded-md border border-stone-300 px-3" value={value} onChange={(e) => onChange(e.target.value)} /></label>
}
