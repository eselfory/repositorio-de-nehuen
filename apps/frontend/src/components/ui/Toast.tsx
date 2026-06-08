import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle, Info, X, XCircle } from 'lucide-react'

type ToastType = 'success' | 'error' | 'warning' | 'info'

type Toast = {
  id: string
  type: ToastType
  message: string
  duration?: number
}

type ToastContextValue = {
  success: (message: string, duration?: number) => void
  error: (message: string, duration?: number) => void
  warning: (message: string, duration?: number) => void
  info: (message: string, duration?: number) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map())

  const dismiss = useCallback((id: string) => {
    clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    setToasts((current) => current.filter((t) => t.id !== id))
  }, [])

  const push = useCallback((type: ToastType, message: string, duration = 3500) => {
    const id = crypto.randomUUID()
    setToasts((current) => [...current.slice(-4), { id, type, message, duration }])
    const timer = setTimeout(() => dismiss(id), duration)
    timers.current.set(id, timer)
  }, [dismiss])

  useEffect(() => {
    const map = timers.current
    return () => { map.forEach((timer) => clearTimeout(timer)) }
  }, [])

  const ctx: ToastContextValue = {
    success: (msg, dur) => push('success', msg, dur),
    error: (msg, dur) => push('error', msg, dur ?? 5000),
    warning: (msg, dur) => push('warning', msg, dur),
    info: (msg, dur) => push('info', msg, dur)
  }

  return (
    <ToastContext.Provider value={ctx}>
      {children}
      <div className="fixed bottom-20 right-4 z-[9999] flex flex-col gap-2 lg:bottom-4" aria-live="polite">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: string) => void }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const t = requestAnimationFrame(() => setVisible(true))
    return () => cancelAnimationFrame(t)
  }, [])

  const styles: Record<ToastType, string> = {
    success: 'bg-emerald-700 text-white dark:bg-emerald-800',
    error: 'bg-rose-700 text-white dark:bg-rose-800',
    warning: 'bg-amber-600 text-white dark:bg-amber-700',
    info: 'bg-stone-800 text-white dark:bg-stone-700'
  }

  const icons: Record<ToastType, React.ReactNode> = {
    success: <CheckCircle size={17} className="shrink-0" />,
    error: <XCircle size={17} className="shrink-0" />,
    warning: <AlertTriangle size={17} className="shrink-0" />,
    info: <Info size={17} className="shrink-0" />
  }

  return (
    <div
      className={`flex max-w-sm items-center gap-3 rounded-lg px-4 py-3 shadow-lg transition-all duration-300 ${styles[toast.type]} ${visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}
    >
      {icons[toast.type]}
      <p className="flex-1 text-sm font-medium">{toast.message}</p>
      <button onClick={() => onDismiss(toast.id)} className="ml-1 opacity-70 hover:opacity-100">
        <X size={15} />
      </button>
    </div>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast debe usarse dentro de ToastProvider')
  return ctx
}
