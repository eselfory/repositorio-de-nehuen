import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bot, Check, Send, Sparkles, User } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { api } from '../../services/api'
import { useLanguage } from '../../i18n/LanguageContext'

type AssistantAction =
  | 'venta_crear' | 'stock_ingreso' | 'stock_consulta' | 'stock_bajo'
  | 'precio_actualizar' | 'caja_consulta' | 'caja_abrir' | 'caja_cerrar'
  | 'caja_movimiento' | 'reporte_ventas' | 'configuracion_actualizar'
  | 'producto_crear' | 'producto_buscar' | 'proveedor_crear' | 'proveedor_consulta'
  | 'pedido_proveedor' | 'vencimientos_consulta' | 'venta_anular'
  | 'modulo_no_disponible' | 'error_reportado' | 'ia_error_reportado'
  | 'permiso_insuficiente' | 'sesion_vencida' | 'navegacion' | null

type AssistantResponse = {
  mensaje: string
  action: AssistantAction
  datos: Record<string, unknown>
  confirmar: boolean
  resumen_confirmacion: string | null
  prioridad: 'normal' | 'importante' | 'urgente'
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  payload?: AssistantResponse
}

export function AsistentePage() {
  const navigate = useNavigate()
  const bottomRef = useRef<HTMLDivElement>(null)
  const { language, t } = useLanguage()
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: crypto.randomUUID(), role: 'assistant', text: t('assistant.ready') }
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const quickPrompts = [
    t('assistant.quick.salesToday'),
    t('assistant.quick.stockLow'),
    t('assistant.quick.hasCoke'),
    t('assistant.quick.openCash'),
    t('assistant.quick.recommend'),
    t('assistant.quick.capabilities')
  ]

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    setMessages((current) => {
      if (current.length !== 1 || current[0].role !== 'assistant' || current[0].payload) return current
      return [{ ...current[0], text: t('assistant.ready') }]
    })
  }, [language, t])

  async function sendMessage(text = input) {
    const clean = text.trim()
    if (!clean || loading) return
    setInput('')
    setLoading(true)
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'user', text: clean }])
    try {
      const { data } = await api.post<AssistantResponse>('/asistente', { mensaje: clean, idioma: language })
      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'assistant', text: data.mensaje, payload: data }])
      if (data.action === 'navegacion' && typeof data.datos.siguiente === 'string') {
        window.setTimeout(() => navigate(String(data.datos.siguiente)), 450)
      }
    } catch (err: any) {
      const errMsg = err?.response?.data?.mensaje ?? t('assistant.connectError')
      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'assistant', text: errMsg }])
    } finally {
      setLoading(false)
    }
  }

  async function confirm(payload: AssistantResponse) {
    setLoading(true)
    try {
      const { data } = await api.post<AssistantResponse>('/asistente/confirmar', {
        action: payload.action,
        datos: payload.datos
      })
      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'assistant', text: data.mensaje, payload: data }])
    } catch {
      setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: 'assistant', text: t('assistant.confirmError') }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid gap-5 pb-20 xl:grid-cols-[1fr_320px]">
      <Card className="flex min-h-[calc(100vh-9rem)] flex-col overflow-hidden">
        {/* Header del chat */}
        <div className="flex items-center gap-3 border-b border-stone-200 p-5 dark:border-stone-700">
          <div className="grid h-11 w-11 place-items-center rounded-lg bg-brand-600 text-white">
            <Bot size={23} />
          </div>
          <div>
            <h2 className="text-xl font-bold dark:text-stone-100">{t('assistant.title')}</h2>
            <p className="text-sm text-stone-500 dark:text-stone-400">{t('assistant.subtitle')}</p>
          </div>
        </div>

        {/* Mensajes */}
        <div className="flex-1 space-y-4 overflow-y-auto bg-stone-50 p-5 dark:bg-stone-950">
          {messages.map((message) => (
            <div key={message.id} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {message.role === 'assistant' && <Avatar icon={<Bot size={17} />} />}
              <div className={`max-w-[78%] rounded-lg px-4 py-3 text-sm shadow-sm ${
                message.role === 'user'
                  ? 'bg-brand-600 text-white'
                  : priorityClass(message.payload?.prioridad)
              }`}>
                <p>{message.text}</p>
                {message.payload?.confirmar && (
                  <Button className="mt-3" icon={<Check size={16} />} onClick={() => confirm(message.payload!)} disabled={loading}>
                    {message.payload.resumen_confirmacion ?? t('assistant.confirm')}
                  </Button>
                )}
                {!message.payload?.confirmar && typeof message.payload?.datos?.siguiente === 'string' && (
                  <Button className="mt-3" variant="secondary" onClick={() => navigate(String(message.payload!.datos.siguiente))}>
                    {t('assistant.go')}
                  </Button>
                )}
              </div>
              {message.role === 'user' && <Avatar icon={<User size={17} />} />}
            </div>
          ))}
          {loading && (
            <div className="flex gap-3 justify-start">
            <Avatar icon={<Bot size={17} />} />
              <div className="rounded-lg bg-white px-4 py-3 text-sm shadow-sm dark:bg-stone-800" aria-label={t('assistant.typing')}>
                <span className="inline-flex gap-1">
                  <span className="animate-bounce [animation-delay:0ms]">•</span>
                  <span className="animate-bounce [animation-delay:150ms]">•</span>
                  <span className="animate-bounce [animation-delay:300ms]">•</span>
                </span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          className="flex gap-2 border-t border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900"
          onSubmit={(e) => { e.preventDefault(); sendMessage() }}
        >
          <input
            className="h-11 flex-1 rounded-md border border-stone-300 px-3 outline-brand-600 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-100 dark:placeholder-stone-400"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('assistant.input')}
            autoFocus
          />
          <Button icon={<Send size={17} />} disabled={loading || !input.trim()}>
            {t('assistant.send')}
          </Button>
        </form>
      </Card>

      {/* Panel lateral */}
      <aside className="space-y-4">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles size={18} className="text-brand-700" />
            <h3 className="font-bold dark:text-stone-100">{t('assistant.quickTitle')}</h3>
          </div>
          <div className="grid gap-2">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                onClick={() => sendMessage(prompt)}
                className="rounded-md border border-stone-200 bg-white px-3 py-2 text-left text-sm font-medium hover:border-brand-600 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-200 dark:hover:border-brand-500"
              >
                {prompt}
              </button>
            ))}
          </div>
        </Card>
      </aside>
    </div>
  )
}

function Avatar({ icon }: { icon: React.ReactNode }) {
  return (
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-white text-stone-700 shadow-sm dark:bg-stone-800 dark:text-stone-300">
      {icon}
    </div>
  )
}

function priorityClass(priority?: AssistantResponse['prioridad']) {
  if (priority === 'urgente') return 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
  if (priority === 'importante') return 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
  return 'bg-white text-ink dark:bg-stone-800 dark:text-stone-100'
}
