import { useRef, type InputHTMLAttributes } from 'react'
import { clsx } from 'clsx'

type MoneyInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'type'> & {
  value: string | number
  onChange: (raw: string) => void
  className?: string
}

/**
 * Input que muestra el número con puntos de miles mientras se escribe.
 * Ejemplo: 300000 → se muestra "300.000"
 * El valor en onChange siempre es el número sin puntos (para parsearlo fácil).
 */
export function MoneyInput({ value, onChange, className, ...props }: MoneyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  // Convierte "300.000" → "300000"
  function toRaw(formatted: string) {
    return formatted.replace(/\./g, '').replace(/[^0-9]/g, '')
  }

  // Convierte "300000" → "300.000"
  function format(raw: string) {
    if (!raw) return ''
    const num = parseInt(raw, 10)
    if (isNaN(num)) return ''
    return num.toLocaleString('es-AR', { maximumFractionDigits: 0 })
  }

  const displayed = format(String(value ?? '').replace(/\./g, ''))

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = toRaw(e.target.value)
    onChange(raw)

    // Mantener cursor al final
    requestAnimationFrame(() => {
      const el = inputRef.current
      if (el) {
        const len = el.value.length
        el.setSelectionRange(len, len)
      }
    })
  }

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      value={displayed}
      onChange={handleChange}
      className={clsx('input', className)}
      {...props}
    />
  )
}
