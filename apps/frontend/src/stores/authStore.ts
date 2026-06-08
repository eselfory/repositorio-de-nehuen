import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Usuario } from '../types'

type AuthState = {
  token: string | null
  user: Usuario | null
  login: (token: string, user: Usuario) => void
  logout: () => void
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      login: (token, user) => set({ token, user }),
      logout: () => set({ token: null, user: null })
    }),
    { name: 'kiosko-auth' }
  )
)
