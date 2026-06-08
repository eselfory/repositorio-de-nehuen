import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import {
  BarChart3,
  Bot,
  CalendarX2,
  Boxes,
  DollarSign,
  Home,
  Languages,
  LogOut,
  Moon,
  Package,
  ReceiptText,
  Receipt,
  Settings,
  ShoppingCart,
  Sun,
  Truck,
  Users
} from 'lucide-react'
import { useAuthStore } from '../../stores/authStore'
import { useDarkMode } from '../../hooks/useDarkMode'
import { useLanguage } from '../../i18n/LanguageContext'
import { Button } from '../ui/Button'

const nav = [
  { to: '/', labelKey: 'nav.home', icon: Home },
  { to: '/asistente', labelKey: 'nav.assistant', icon: Bot },
  { to: '/ventas', labelKey: 'nav.sales', icon: ShoppingCart },
  { to: '/productos', labelKey: 'nav.products', icon: Package },
  { to: '/stock', labelKey: 'nav.stock', icon: Boxes },
  { to: '/caja', labelKey: 'nav.cash', icon: DollarSign },
  { to: '/gastos', labelKey: 'nav.expenses', icon: Receipt },
  { to: '/vencimientos', labelKey: 'nav.expirations', icon: CalendarX2 },
  { to: '/reportes', labelKey: 'nav.reports', icon: BarChart3 },
  { to: '/proveedores', labelKey: 'nav.suppliers', icon: Truck },
  { to: '/usuarios', labelKey: 'nav.users', icon: Users },
  { to: '/configuracion', labelKey: 'nav.settings', icon: Settings }
] as const

type NavItem = (typeof nav)[number]

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuthStore()
  const { dark, toggle } = useDarkMode()
  const { language, setLanguage, t } = useLanguage()
  const mobileNav = ['/', '/ventas', '/asistente', '/caja', '/productos']
    .map((path) => nav.find((item) => item.to === path))
    .filter((item): item is NavItem => Boolean(item))

  return (
    <div className="min-h-screen bg-paper dark:bg-stone-950">
      {/* Sidebar desktop */}
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-stone-200 bg-white p-4 dark:border-stone-700 dark:bg-stone-900 lg:block">
        <div className="mb-6 flex items-center gap-3 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-brand-600 text-white">
            <ReceiptText size={22} />
          </div>
          <div>
            <p className="text-base font-bold dark:text-stone-100">Kiosko App</p>
            <p className="text-xs text-stone-500 dark:text-stone-400">{t('app.tagline')}</p>
          </div>
        </div>
        <nav className="space-y-1">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-600 text-white'
                    : 'text-stone-600 hover:bg-stone-100 hover:text-ink dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-stone-100'
                }`
              }
            >
              <item.icon size={18} />
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="lg:pl-64">
        {/* Header */}
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-stone-200 bg-paper/90 px-4 backdrop-blur dark:border-stone-700 dark:bg-stone-950/90 lg:px-8">
          <div>
            <p className="text-sm text-stone-500 dark:text-stone-400">{t('header.shift')}</p>
            <h1 className="text-lg font-bold text-ink dark:text-stone-100">{t('header.hello')}, {user?.nombre ?? t('header.userFallback')}</h1>
          </div>
          <div className="flex items-center gap-2">
            <label className="relative flex h-10 items-center rounded-md border border-stone-200 bg-white pl-3 pr-2 text-stone-600 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-300">
              <Languages size={16} className="pointer-events-none absolute left-2.5" />
              <select
                aria-label={t('language.label')}
                className="h-full rounded-md bg-transparent pl-6 pr-6 text-sm font-semibold outline-none"
                value={language}
                onChange={(event) => setLanguage(event.target.value as typeof language)}
              >
                <option value="es">ES</option>
                <option value="en">EN</option>
                <option value="pt">PT</option>
              </select>
            </label>
            {/* Toggle modo oscuro */}
            <button
              onClick={toggle}
              title={dark ? t('theme.light') : t('theme.dark')}
              className="grid h-10 w-10 place-items-center rounded-md border border-stone-200 bg-white text-stone-600 transition hover:bg-stone-50 dark:border-stone-600 dark:bg-stone-800 dark:text-stone-300 dark:hover:bg-stone-700"
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Button variant="secondary" icon={<LogOut size={16} />} onClick={logout}>
              {t('header.logout')}
            </Button>
          </div>
        </header>

        <main className="p-4 lg:p-8">{children}</main>

        {/* Bottom nav mobile */}
        <nav className="fixed inset-x-0 bottom-0 grid grid-cols-5 border-t border-stone-200 bg-white p-2 dark:border-stone-700 dark:bg-stone-900 lg:hidden">
          {mobileNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `grid place-items-center gap-0.5 rounded-md py-2 text-xs ${
                  isActive
                    ? 'text-brand-600 font-semibold'
                    : 'text-stone-500 dark:text-stone-400'
                }`
              }
            >
              <item.icon size={19} />
              {t(item.labelKey)}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
