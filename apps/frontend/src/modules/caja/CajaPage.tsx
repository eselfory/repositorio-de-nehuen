import { useEffect, useState } from 'react'
import { Banknote, Lock, Plus, Unlock } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { MoneyInput } from '../../components/ui/MoneyInput'
import { api } from '../../services/api'

type CajaActual = {
  id: string
  estado: string
  montoInicial: number
  resumen: { montoEsperado: number; ventasEfectivo: number; ingresosExtra: number; retiros: number }
}

export function CajaPage() {
  const [caja, setCaja] = useState<CajaActual | null>(null)
  const [montoInicial, setMontoInicial] = useState('10000')
  const [montoFinal, setMontoFinal] = useState('')
  const [montoMovimiento, setMontoMovimiento] = useState('')
  const [motivo, setMotivo] = useState('')

  async function load() {
    const { data } = await api.get<CajaActual | null>('/caja/actual')
    setCaja(data)
    if (data) setMontoFinal(String(data.resumen.montoEsperado))
  }

  useEffect(() => { load().catch(() => undefined) }, [])

  async function abrir() {
    const monto = Number(montoInicial)
    if (!Number.isFinite(monto) || monto < 0) return
    await api.post('/caja/abrir', { montoInicial: monto })
    await load()
  }

  async function cerrar() {
    if (!caja) return
    const monto = Number(montoFinal)
    if (!Number.isFinite(monto) || monto < 0) return
    await api.post(`/caja/cerrar/${caja.id}`, { montoFinal: monto })
    await load()
  }

  async function movimiento(tipo: 'retiro' | 'ingreso-extra') {
    if (!caja) return
    const monto = Number(montoMovimiento)
    if (!Number.isFinite(monto) || monto <= 0) return
    await api.post(`/caja/${caja.id}/${tipo}`, { monto, motivo: motivo || tipo })
    setMotivo('')
    setMontoMovimiento('')
    await load()
  }

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[360px_1fr]">
      <Card className="p-5">
        <h2 className="text-xl font-bold">Caja</h2>
        <p className="mt-1 text-sm text-stone-500">{caja ? 'Caja abierta' : 'No hay caja abierta'}</p>
        {!caja ? (
          <div className="mt-5">
            <label className="text-sm font-semibold">Monto inicial</label>
            <MoneyInput className="mt-1" value={montoInicial} onChange={setMontoInicial} placeholder="Ej: 10.000" />
            <Button className="mt-4 w-full" icon={<Unlock size={17} />} onClick={abrir}>Abrir caja</Button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <Metric label="Esperado" value={money(caja.resumen.montoEsperado)} />
            <Metric label="Ventas efectivo" value={money(caja.resumen.ventasEfectivo)} />
            <Metric label="Ingresos extra" value={money(caja.resumen.ingresosExtra)} />
            <Metric label="Retiros" value={money(caja.resumen.retiros)} />
            <label className="block text-sm font-semibold">Monto movimiento</label>
            <MoneyInput value={montoMovimiento} onChange={setMontoMovimiento} placeholder="Ej: 5.000" />
            <input className="h-11 w-full rounded-md border border-stone-300 px-3" placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" icon={<Plus size={17} />} onClick={() => movimiento('ingreso-extra')} disabled={Number(montoMovimiento) <= 0}>Ingreso</Button>
              <Button variant="secondary" icon={<Banknote size={17} />} onClick={() => movimiento('retiro')} disabled={Number(montoMovimiento) <= 0}>Retiro</Button>
            </div>
            <label className="block text-sm font-semibold">Monto contado al cierre</label>
            <MoneyInput value={montoFinal} onChange={setMontoFinal} placeholder="Ej: 150.000" />
            <Button variant="danger" className="w-full" icon={<Lock size={17} />} onClick={cerrar}>Cerrar caja</Button>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h3 className="font-bold">Estado operativo</h3>
        <div className="mt-4 rounded-md bg-stone-50 p-5 text-sm text-stone-600">
          {caja ? 'Las ventas en efectivo se asignan automaticamente a la caja abierta.' : 'Abri la caja antes de empezar el turno.'}
        </div>
      </Card>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div className="flex items-center justify-between rounded-md bg-stone-50 p-3"><span className="text-sm text-stone-500">{label}</span><strong>{value}</strong></div>
}

function money(value: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value)
}
