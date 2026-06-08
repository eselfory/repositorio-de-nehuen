import type { ReactNode } from 'react'
import { Card } from '../components/ui/Card'

export function PlaceholderPage({ title, icon }: { title: string; icon: ReactNode }) {
  return (
    <Card className="p-8">
      <div className="mb-4 grid h-12 w-12 place-items-center rounded-lg bg-stone-100 text-stone-700">{icon}</div>
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-2 max-w-xl text-stone-500">
        Modulo preparado en la arquitectura. El siguiente paso es conectar formularios, endpoints y reglas de permisos.
      </p>
    </Card>
  )
}
