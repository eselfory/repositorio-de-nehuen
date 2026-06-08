import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'

type Rol = { id: string; nombre: string }
type Usuario = { id: string; nombre: string; email: string; activo: boolean; rol: Rol }
type Auditoria = { id: string; accion: string; modulo: string; createdAt: string; usuario: Usuario }

export function UsuariosPage() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([])
  const [roles, setRoles] = useState<Rol[]>([])
  const [auditoria, setAuditoria] = useState<Auditoria[]>([])
  const [form, setForm] = useState({ nombre: '', email: '', password: '', rolId: '' })

  async function load() {
    const [usuariosRes, rolesRes, auditoriaRes] = await Promise.all([
      api.get<Usuario[]>('/usuarios'),
      api.get<Rol[]>('/usuarios/roles'),
      api.get<Auditoria[]>('/usuarios/auditoria')
    ])
    setUsuarios(usuariosRes.data)
    setRoles(rolesRes.data)
    setAuditoria(auditoriaRes.data)
    setForm((current) => ({ ...current, rolId: current.rolId || rolesRes.data[0]?.id || '' }))
  }

  useEffect(() => { load().catch(() => undefined) }, [])

  async function crear() {
    await api.post('/usuarios', form)
    setForm({ nombre: '', email: '', password: '', rolId: roles[0]?.id || '' })
    await load()
  }

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[360px_1fr]">
      <Card className="p-5">
        <h2 className="text-xl font-bold">Usuarios</h2>
        <div className="mt-5 space-y-3">
          <input className="input" placeholder="Nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
          <input className="input" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className="input" placeholder="Password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className="input" value={form.rolId} onChange={(e) => setForm({ ...form, rolId: e.target.value })}>
            {roles.map((rol) => <option key={rol.id} value={rol.id}>{rol.nombre}</option>)}
          </select>
          <Button className="w-full" icon={<Plus size={17} />} disabled={!form.nombre || !form.email || !form.password} onClick={crear}>Crear usuario</Button>
        </div>
      </Card>
      <div className="space-y-5">
        <Card className="overflow-hidden">
          <div className="border-b border-stone-200 p-5"><h3 className="font-bold">Equipo</h3></div>
          {usuarios.map((usuario) => (
            <div key={usuario.id} className="flex items-center justify-between border-b border-stone-100 p-5">
              <div><p className="font-bold">{usuario.nombre}</p><p className="text-sm text-stone-500">{usuario.email}</p></div>
              <span className="rounded-md bg-brand-50 px-2 py-1 text-sm font-semibold text-brand-800 dark:bg-brand-900/50 dark:text-brand-100">{usuario.rol.nombre}</span>
            </div>
          ))}
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 font-bold">Auditoria reciente</h3>
          <p className="mb-3 text-sm text-stone-500 dark:text-stone-400">
            Muestra las ultimas acciones importantes: quien creo, edito o elimino datos.
          </p>
          <div className="space-y-2 text-sm">
            {auditoria.slice(0, 8).map((item) => <p key={item.id}><strong>{item.modulo}</strong> · {item.accion} · {item.usuario?.nombre}</p>)}
          </div>
        </Card>
      </div>
    </div>
  )
}
