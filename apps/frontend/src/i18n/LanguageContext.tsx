import { createContext, useContext, useEffect, useMemo, useState } from 'react'

export type Language = 'es' | 'en' | 'pt'

type TranslationKey =
  | 'app.tagline'
  | 'nav.home'
  | 'nav.assistant'
  | 'nav.sales'
  | 'nav.products'
  | 'nav.stock'
  | 'nav.cash'
  | 'nav.expenses'
  | 'nav.expirations'
  | 'nav.reports'
  | 'nav.suppliers'
  | 'nav.users'
  | 'nav.settings'
  | 'header.shift'
  | 'header.hello'
  | 'header.userFallback'
  | 'header.logout'
  | 'theme.light'
  | 'theme.dark'
  | 'language.label'
  | 'login.tagline'
  | 'login.password'
  | 'login.submit'
  | 'login.loading'
  | 'login.error'
  | 'assistant.title'
  | 'assistant.subtitle'
  | 'assistant.ready'
  | 'assistant.input'
  | 'assistant.send'
  | 'assistant.confirm'
  | 'assistant.go'
  | 'assistant.connectError'
  | 'assistant.confirmError'
  | 'assistant.quickTitle'
  | 'assistant.typing'
  | 'assistant.quick.salesToday'
  | 'assistant.quick.stockLow'
  | 'assistant.quick.hasCoke'
  | 'assistant.quick.openCash'
  | 'assistant.quick.recommend'
  | 'assistant.quick.capabilities'

type LanguageContextValue = {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: TranslationKey) => string
}

const dictionaries: Record<Language, Record<TranslationKey, string>> = {
  es: {
    'app.tagline': 'Gestion simple',
    'nav.home': 'Inicio',
    'nav.assistant': 'Asistente',
    'nav.sales': 'Nueva venta',
    'nav.products': 'Productos',
    'nav.stock': 'Stock',
    'nav.cash': 'Caja',
    'nav.expenses': 'Gastos',
    'nav.expirations': 'Vencimientos',
    'nav.reports': 'Reportes',
    'nav.suppliers': 'Proveedores',
    'nav.users': 'Usuarios',
    'nav.settings': 'Configuracion',
    'header.shift': 'Turno activo',
    'header.hello': 'Hola',
    'header.userFallback': 'Usuario',
    'header.logout': 'Salir',
    'theme.light': 'Modo claro',
    'theme.dark': 'Modo oscuro',
    'language.label': 'Idioma',
    'login.tagline': 'Potente por dentro, simple por fuera',
    'login.password': 'Password',
    'login.submit': 'Ingresar',
    'login.loading': 'Ingresando...',
    'login.error': 'No se pudo ingresar. Revisa el backend, la base de datos o las credenciales.',
    'assistant.title': 'Asistente del kiosco',
    'assistant.subtitle': 'Atajos para venta, stock, caja y reportes',
    'assistant.ready': 'Estoy listo. Decime que necesitas, che.',
    'assistant.input': 'Escribi aca',
    'assistant.send': 'Enviar',
    'assistant.confirm': 'Confirmar',
    'assistant.go': 'Ir',
    'assistant.connectError': 'No pude conectar con el servidor.',
    'assistant.confirmError': 'No pude confirmar la accion.',
    'assistant.quickTitle': 'Rapidos',
    'assistant.typing': 'Escribiendo',
    'assistant.quick.salesToday': 'Cuanto vendi hoy?',
    'assistant.quick.stockLow': 'Que me falta reponer?',
    'assistant.quick.hasCoke': 'Tengo coca?',
    'assistant.quick.openCash': 'Abrir caja con 10000',
    'assistant.quick.recommend': 'Que me recomendas?',
    'assistant.quick.capabilities': 'Que podes hacer?'
  },
  en: {
    'app.tagline': 'Simple management',
    'nav.home': 'Home',
    'nav.assistant': 'Assistant',
    'nav.sales': 'New sale',
    'nav.products': 'Products',
    'nav.stock': 'Stock',
    'nav.cash': 'Cash desk',
    'nav.expenses': 'Expenses',
    'nav.expirations': 'Expirations',
    'nav.reports': 'Reports',
    'nav.suppliers': 'Suppliers',
    'nav.users': 'Users',
    'nav.settings': 'Settings',
    'header.shift': 'Active shift',
    'header.hello': 'Hello',
    'header.userFallback': 'User',
    'header.logout': 'Log out',
    'theme.light': 'Light mode',
    'theme.dark': 'Dark mode',
    'language.label': 'Language',
    'login.tagline': 'Powerful inside, simple outside',
    'login.password': 'Password',
    'login.submit': 'Sign in',
    'login.loading': 'Signing in...',
    'login.error': 'Could not sign in. Check the backend, database, or credentials.',
    'assistant.title': 'Kiosk assistant',
    'assistant.subtitle': 'Shortcuts for sales, stock, cash desk and reports',
    'assistant.ready': 'I am ready. Tell me what you need.',
    'assistant.input': 'Write here',
    'assistant.send': 'Send',
    'assistant.confirm': 'Confirm',
    'assistant.go': 'Go',
    'assistant.connectError': 'I could not connect to the server.',
    'assistant.confirmError': 'I could not confirm the action.',
    'assistant.quickTitle': 'Quick actions',
    'assistant.typing': 'Typing',
    'assistant.quick.salesToday': 'How much did I sell today?',
    'assistant.quick.stockLow': 'What should I restock?',
    'assistant.quick.hasCoke': 'Do I have Coke?',
    'assistant.quick.openCash': 'Open cash desk with 10000',
    'assistant.quick.recommend': 'What do you recommend?',
    'assistant.quick.capabilities': 'What can you do?'
  },
  pt: {
    'app.tagline': 'Gestao simples',
    'nav.home': 'Inicio',
    'nav.assistant': 'Assistente',
    'nav.sales': 'Nova venda',
    'nav.products': 'Produtos',
    'nav.stock': 'Estoque',
    'nav.cash': 'Caixa',
    'nav.expenses': 'Despesas',
    'nav.expirations': 'Vencimentos',
    'nav.reports': 'Relatorios',
    'nav.suppliers': 'Fornecedores',
    'nav.users': 'Usuarios',
    'nav.settings': 'Configuracao',
    'header.shift': 'Turno ativo',
    'header.hello': 'Ola',
    'header.userFallback': 'Usuario',
    'header.logout': 'Sair',
    'theme.light': 'Modo claro',
    'theme.dark': 'Modo escuro',
    'language.label': 'Idioma',
    'login.tagline': 'Potente por dentro, simples por fora',
    'login.password': 'Senha',
    'login.submit': 'Entrar',
    'login.loading': 'Entrando...',
    'login.error': 'Nao foi possivel entrar. Verifique o backend, o banco de dados ou as credenciais.',
    'assistant.title': 'Assistente do kiosco',
    'assistant.subtitle': 'Atalhos para vendas, estoque, caixa e relatorios',
    'assistant.ready': 'Estou pronto. Me diga o que voce precisa.',
    'assistant.input': 'Escreva aqui',
    'assistant.send': 'Enviar',
    'assistant.confirm': 'Confirmar',
    'assistant.go': 'Ir',
    'assistant.connectError': 'Nao consegui conectar ao servidor.',
    'assistant.confirmError': 'Nao consegui confirmar a acao.',
    'assistant.quickTitle': 'Rapidos',
    'assistant.typing': 'Digitando',
    'assistant.quick.salesToday': 'Quanto vendi hoje?',
    'assistant.quick.stockLow': 'O que preciso repor?',
    'assistant.quick.hasCoke': 'Tenho coca?',
    'assistant.quick.openCash': 'Abrir caixa com 10000',
    'assistant.quick.recommend': 'O que voce recomenda?',
    'assistant.quick.capabilities': 'O que voce pode fazer?'
  }
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

function getInitialLanguage(): Language {
  const saved = localStorage.getItem('kiosko-language')
  if (saved === 'en' || saved === 'pt' || saved === 'es') return saved
  return 'es'
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getInitialLanguage)

  useEffect(() => {
    localStorage.setItem('kiosko-language', language)
    document.documentElement.lang = language
  }, [language])

  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage: setLanguageState,
    t: (key) => dictionaries[language][key] ?? dictionaries.es[key]
  }), [language])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const ctx = useContext(LanguageContext)
  if (!ctx) throw new Error('useLanguage debe usarse dentro de LanguageProvider')
  return ctx
}
