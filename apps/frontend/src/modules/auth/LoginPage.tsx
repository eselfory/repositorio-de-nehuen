import { useState } from 'react'
import { ReceiptText } from 'lucide-react'
import { api } from '../../services/api'
import { useAuthStore } from '../../stores/authStore'
import { Button } from '../../components/ui/Button'
import { useLanguage } from '../../i18n/LanguageContext'

export function LoginPage() {
  const [email, setEmail] = useState('admin@kiosko.com')
  const [password, setPassword] = useState('admin123')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const login = useAuthStore((state) => state.login)
  const { t } = useLanguage()

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const { data } = await api.post('/auth/login', { email, password })
      login(data.token, data.usuario)
    } catch {
      setError(t('login.error'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-paper px-4 dark:bg-stone-950">
      <form onSubmit={handleSubmit} className="w-full max-w-sm rounded-lg border border-stone-200 bg-white p-6 shadow-soft dark:border-stone-700 dark:bg-stone-900">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid h-11 w-11 place-items-center rounded-lg bg-brand-600 text-white">
            <ReceiptText size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold">Kiosko App</h1>
            <p className="text-sm text-stone-500">{t('login.tagline')}</p>
          </div>
        </div>
        {error && <p className="mb-4 rounded-md bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <label className="mb-4 block">
          <span className="mb-1 block text-sm font-semibold dark:text-stone-200">Email</span>
          <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="mb-5 block">
          <span className="mb-1 block text-sm font-semibold dark:text-stone-200">{t('login.password')}</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <Button className="w-full" disabled={loading}>
          {loading ? t('login.loading') : t('login.submit')}
        </Button>
      </form>
    </div>
  )
}
