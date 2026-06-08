import { Router } from 'express'
import { randomUUID } from 'crypto'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { GoogleAuth } from 'google-auth-library'
import type { Producto } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../../prisma/client.js'
import { requireAuth } from '../../middleware/auth.js'
import { startOfDayAR } from '../../utils/dates.js'
import { actualizarPrecioVenta, crearVenta, METODOS_PAGO, registrarIngresoStock } from '../ventas/venta.service.js'
import type { AuthRequest } from '../../types.js'

type AssistantAction =
  | 'venta_crear'
  | 'stock_ingreso'
  | 'stock_consulta'
  | 'stock_bajo'
  | 'precio_actualizar'
  | 'caja_consulta'
  | 'caja_abrir'
  | 'caja_cerrar'
  | 'caja_movimiento'
  | 'reporte_ventas'
  | 'configuracion_actualizar'
  | 'producto_crear'
  | 'producto_buscar'
  | 'proveedor_crear'
  | 'proveedor_consulta'
  | 'pedido_proveedor'
  | 'vencimientos_consulta'
  | 'venta_anular'
  | 'modulo_no_disponible'
  | 'error_reportado'
  | 'ia_error_reportado'
  | 'permiso_insuficiente'
  | 'sesion_vencida'
  | 'navegacion'
  | null

type AssistantPriority = 'normal' | 'importante' | 'urgente'

type AssistantResponse = {
  mensaje: string
  action: AssistantAction
  datos: Record<string, unknown>
  confirmar: boolean
  resumen_confirmacion: string | null
  prioridad: AssistantPriority
  log_interno?: Record<string, unknown>
  advertencia_interna?: string
}

type PendingConfirmation = {
  userId: string
  action: Exclude<AssistantAction, null>
  datos: Record<string, unknown>
  expiresAt: number
}

type PendingClarification = {
  userId: string
  action: Extract<AssistantAction, 'precio_actualizar'>
  datos: Record<string, unknown>
  expiresAt: number
}

const numberWords: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  veinte: 20,
  veinticuatro: 24
}

const pendingConfirmations = new Map<string, PendingConfirmation>()
const pendingClarifications = new Map<string, PendingClarification>()
const CONFIRMATION_TTL_MS = 10 * 60 * 1000
const CLARIFICATION_TTL_MS = 5 * 60 * 1000
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash'
const DEFAULT_VERTEX_AI_LOCATION = 'us-central1'

export const asistenteRouter = Router()

const messageSchema = z.object({
  mensaje: z.string().trim().min(1).max(600),
  idioma: z.enum(['es', 'en', 'pt']).default('es')
}).strict()

const ventaConfirmSchema = z.object({
  productoId: z.string().min(1),
  cantidad: z.coerce.number().int().positive().max(9999),
  metodoPago: z.enum(METODOS_PAGO).default('EFECTIVO')
}).strict()

const stockIngresoConfirmSchema = z.object({
  productoId: z.string().min(1),
  cantidad: z.coerce.number().int().positive().max(999999)
}).strict()

const precioConfirmSchema = z.object({
  productoId: z.string().min(1),
  precioVenta: z.coerce.number().positive().max(999999999)
}).strict()

const configuracionConfirmSchema = z.object({
  scannerModo: z.enum(['TECLADO_USB', 'CAMARA', 'NINGUNO']).optional(),
  scannerSufijoEnter: z.coerce.boolean().optional(),
  negocioNombre: z.string().trim().min(2).max(120).optional(),
  moneda: z.string().trim().min(2).max(10).optional(),
  impresoraTickets: z.string().trim().max(120).optional(),
  puntoVenta: z.string().trim().max(80).optional()
}).strict()

const cajaAbrirConfirmSchema = z.object({
  montoInicial: z.coerce.number().min(0).max(999999999)
}).strict()

const cajaCerrarConfirmSchema = z.object({
  cajaId: z.string().min(1),
  montoFinal: z.coerce.number().min(0).max(999999999)
}).strict()

const cajaMovimientoConfirmSchema = z.object({
  cajaId: z.string().min(1),
  tipo: z.enum(['RETIRO', 'INGRESO_EXTRA']),
  monto: z.coerce.number().positive().max(999999999),
  motivo: z.string().trim().min(2).max(240)
}).strict()

const productoCrearConfirmSchema = z.object({
  nombre: z.string().trim().min(2).max(120),
  codigoBarras: z.string().trim().max(80).optional(),
  categoriaId: z.string().min(1),
  precioCompra: z.coerce.number().positive().max(999999999),
  precioVenta: z.coerce.number().positive().max(999999999),
  stockActual: z.coerce.number().int().min(0).max(999999999).default(0),
  stockMinimo: z.coerce.number().int().min(0).max(999999999).default(5)
}).strict()

const proveedorCrearConfirmSchema = z.object({
  nombre: z.string().trim().min(2).max(120),
  telefono: z.string().trim().max(60).optional().default(''),
  email: z.string().trim().email().optional().or(z.literal('')).default(''),
  direccion: z.string().trim().max(180).optional().default(''),
  notas: z.string().trim().max(500).optional().default('')
}).strict()

asistenteRouter.use(requireAuth)

function isValidKey(key: string | undefined) {
  return Boolean(key) && !key!.includes('PEGA-TU') && key!.length >= 20
}

function vertexProjectId() {
  return (process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || '').trim()
}

function shouldTryVertexAi(geminiKey: string) {
  const provider = (process.env.AI_PROVIDER || '').trim().toLowerCase()
  if (provider === 'vertex') return true
  if (provider === 'gemini') return false
  return !isValidKey(geminiKey) && Boolean(vertexProjectId())
}

async function finalizeAiResponse(raw: string, originalMessage: string, user: NonNullable<AuthRequest['user']>) {
  const parsed = parseAssistantJson(raw)
  const guarded = await guardAssistantResponse(parsed, originalMessage, user)
  if (guarded.confirmar && guarded.action) {
    guarded.datos = { ...guarded.datos, confirmToken: storePending(user.id, guarded.action, guarded.datos) }
  }
  return guarded
}

async function generateWithVertexAi(systemPrompt: string, mensaje: string) {
  const projectId = vertexProjectId()
  if (!projectId) throw new Error('GOOGLE_CLOUD_PROJECT no configurado')

  const location = (process.env.VERTEX_AI_LOCATION || DEFAULT_VERTEX_AI_LOCATION).trim()
  const model = (process.env.VERTEX_AI_MODEL || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim()
  const endpoint = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${encodeURIComponent(model)}:generateContent`

  const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] })
  const client = await auth.getClient()
  const tokenResponse = await client.getAccessToken()
  const token = typeof tokenResponse === 'string' ? tokenResponse : tokenResponse?.token
  if (!token) throw new Error('No se pudo obtener token de Google Cloud')

  const vertexResponse = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }]
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: mensaje }]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 700,
        responseMimeType: 'application/json'
      }
    })
  })

  if (!vertexResponse.ok) {
    const detail = await vertexResponse.text()
    throw new Error(`Vertex AI ${vertexResponse.status}: ${detail.slice(0, 500)}`)
  }

  const data = await vertexResponse.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
  }
  const raw = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim()
  if (!raw) throw new Error('Vertex AI no devolvio texto')
  return raw
}

asistenteRouter.post('/', async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ message: 'Usuario requerido' })
  const { mensaje, idioma } = messageSchema.parse(req.body)

  const geminiKey = process.env.GEMINI_API_KEY ?? ''
  const ctx = await buildContext(req.user)
  const systemPrompt = buildSystemPrompt(ctx, idioma)
  const pending = getPendingClarification(req.user.id)

  if (pending) {
    const clarified = await handlePendingPriceClarification(normalizeInput(mensaje), req.user, pending)
    if (clarified) return res.json(clarified)
  }

  if (shouldTryVertexAi(geminiKey)) {
    try {
      const raw = await generateWithVertexAi(systemPrompt, mensaje)
      return res.json(await finalizeAiResponse(raw, mensaje, req.user))
    } catch (err: any) {
      console.error('Vertex AI error:', err?.message)
    }
  }

  // 1️⃣ Gemini Flash (gratis)
  if (isValidKey(geminiKey)) {
    try {
      const genAI = new GoogleGenerativeAI(geminiKey)
      const model = genAI.getGenerativeModel({
        model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
        systemInstruction: systemPrompt
      })
      const result = await model.generateContent(mensaje)
      const raw = result.response.text().trim()
      return res.json(await finalizeAiResponse(raw, mensaje, req.user))
    } catch (err: any) {
      console.error('Gemini error:', err?.message)
    }
  }

  return res.json(await fallbackIntegrado(mensaje, req.user, idioma))
})

asistenteRouter.post('/confirmar', async (req: AuthRequest, res) => {
  if (!req.user) return res.status(401).json({ message: 'Usuario requerido' })

  purgeExpiredConfirmations()
  const confirmToken = String(req.body.confirmToken ?? req.body.datos?.confirmToken ?? '')
  const pending = pendingConfirmations.get(confirmToken)

  if (!pending || pending.userId !== req.user.id) {
    return res.status(400).json(response('No hay una accion pendiente para confirmar.', null))
  }

  pendingConfirmations.delete(confirmToken)
  const action = pending.action
  const datos = pending.datos

  if (action === 'venta_crear') {
    const data = ventaConfirmSchema.parse(datos)
    const venta = await crearVenta({
      usuarioId: req.user.id,
      metodoPago: data.metodoPago,
      items: [{ productoId: data.productoId, cantidad: data.cantidad }]
    })
    return res.json(response('Venta registrada.', 'venta_crear', { ventaId: venta.id }))
  }

  if (action === 'stock_ingreso') {
    const data = stockIngresoConfirmSchema.parse(datos)
    await registrarIngresoStock({ ...data, usuarioId: req.user.id, motivo: 'Asistente' })
    return res.json(response('Stock actualizado.', 'stock_ingreso', data))
  }

  if (action === 'precio_actualizar') {
    const data = precioConfirmSchema.parse(datos)
    await actualizarPrecioVenta(data)
    return res.json(response('Precio actualizado.', 'precio_actualizar', data))
  }

  if (action === 'configuracion_actualizar') {
    const data = configuracionConfirmSchema.parse(datos)
    await prisma.$transaction(
      Object.entries(data).map(([clave, valor]) =>
        prisma.configuracion.upsert({
          where: { clave },
          update: { valor },
          create: { clave, valor }
        })
      )
    )
    return res.json(response('Configuracion guardada.', 'configuracion_actualizar', data))
  }

  if (action === 'caja_abrir') {
    const data = cajaAbrirConfirmSchema.parse(datos)
    const abierta = await prisma.caja.findFirst({ where: { estado: 'ABIERTA' } })
    if (abierta) return res.status(409).json(response('Ya hay una caja abierta.', 'caja_consulta', {}, false, null, 'importante'))
    await prisma.caja.create({ data: { montoInicial: data.montoInicial, usuarioId: req.user.id } })
    return res.json(response('Caja abierta.', 'caja_abrir', data))
  }

  if (action === 'caja_cerrar') {
    const data = cajaCerrarConfirmSchema.parse(datos)
    const caja = await prisma.caja.findUnique({ where: { id: data.cajaId } })
    if (!caja || caja.estado !== 'ABIERTA') return res.status(400).json(response('Caja invalida o ya cerrada.', 'caja_consulta'))

    const ventas = await prisma.venta.aggregate({
      where: { cajaId: caja.id, estado: 'COMPLETADA', metodoPago: 'EFECTIVO' },
      _sum: { total: true }
    })
    const movimientos = await prisma.cajaMovimiento.findMany({ where: { cajaId: caja.id } })
    const ingresosExtra = movimientos.filter((m) => m.tipo === 'INGRESO_EXTRA').reduce((sum, m) => sum + Number(m.monto), 0)
    const retiros = movimientos.filter((m) => m.tipo === 'RETIRO').reduce((sum, m) => sum + Number(m.monto), 0)
    const montoEsperado = Number(caja.montoInicial) + Number(ventas._sum.total ?? 0) + ingresosExtra - retiros

    await prisma.caja.update({
      where: { id: caja.id },
      data: {
        estado: 'CERRADA',
        fechaCierre: new Date(),
        montoFinal: data.montoFinal,
        montoEsperado,
        diferencia: data.montoFinal - montoEsperado
      }
    })
    return res.json(response(`Caja cerrada. Diferencia: ${money(data.montoFinal - montoEsperado)}.`, 'caja_cerrar', { montoEsperado, montoFinal: data.montoFinal }))
  }

  if (action === 'caja_movimiento') {
    const data = cajaMovimientoConfirmSchema.parse(datos)
    await prisma.cajaMovimiento.create({ data })
    return res.json(response('Movimiento de caja registrado.', 'caja_movimiento', data))
  }

  if (action === 'producto_crear') {
    const data = productoCrearConfirmSchema.parse(datos)
    const producto = await prisma.producto.create({ data })
    return res.json(response('Producto creado.', 'producto_crear', { productoId: producto.id }))
  }

  if (action === 'proveedor_crear') {
    const data = proveedorCrearConfirmSchema.parse(datos)
    const proveedor = await prisma.proveedor.create({ data })
    return res.json(response('Proveedor creado.', 'proveedor_crear', { proveedorId: proveedor.id }))
  }

  return res.status(400).json(response('No hay una accion para confirmar.', null))
})

function response(
  mensaje: string,
  action: AssistantAction,
  datos: Record<string, unknown> = {},
  confirmar = false,
  resumen_confirmacion: string | null = null,
  prioridad: AssistantPriority = 'normal'
): AssistantResponse {
  return { mensaje, action, datos, confirmar, resumen_confirmacion, prioridad }
}

function confirmResponse(
  userId: string,
  action: Exclude<AssistantAction, null>,
  datos: Record<string, unknown>,
  mensaje: string,
  resumen: string,
  prioridad: AssistantPriority = 'normal'
): AssistantResponse {
  return response(mensaje, action, { ...datos, confirmToken: storePending(userId, action, datos) }, true, resumen, prioridad)
}

function storePending(userId: string, action: Exclude<AssistantAction, null>, datos: Record<string, unknown>) {
  const confirmToken = randomUUID()
  pendingConfirmations.set(confirmToken, {
    userId,
    action,
    datos,
    expiresAt: Date.now() + CONFIRMATION_TTL_MS
  })
  return confirmToken
}

function storeClarification(userId: string, action: PendingClarification['action'], datos: Record<string, unknown>) {
  pendingClarifications.set(userId, {
    userId,
    action,
    datos,
    expiresAt: Date.now() + CLARIFICATION_TTL_MS
  })
}

function getPendingClarification(userId: string) {
  purgeExpiredClarifications()
  const pending = pendingClarifications.get(userId)
  if (!pending || pending.expiresAt <= Date.now()) {
    pendingClarifications.delete(userId)
    return null
  }
  return pending
}

function clearPendingClarification(userId: string) {
  pendingClarifications.delete(userId)
}

function purgeExpiredConfirmations() {
  const now = Date.now()
  for (const [token, pending] of pendingConfirmations.entries()) {
    if (pending.expiresAt <= now) pendingConfirmations.delete(token)
  }
}

function purgeExpiredClarifications() {
  const now = Date.now()
  for (const [userId, pending] of pendingClarifications.entries()) {
    if (pending.expiresAt <= now) pendingClarifications.delete(userId)
  }
}

function normalizeInput(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/coca\s*cola/g, 'cocacola')
    .replace(/\bcoke\b/g, 'coca')
    .replace(/\bstok\b/g, 'stock')
    .replace(/\bstoc\b/g, 'stock')
    .replace(/[^\w\s.,$]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function money(value: number) {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(value)
}

function extractCountNumber(value: string) {
  const matches = value.matchAll(/\b(\d+(?:[.,]\d+)?)\b/g)
  for (const match of matches) {
    const raw = match[1]
    const index = match.index ?? 0
    const after = value.slice(index + raw.length)
    if (raw.includes('.') || raw.includes(',')) continue
    if (raw.length > 6) continue
    if (/^\s*(ml|mililitro|mililitros|l|lt|litro|litros|cc|g|gr|gramo|gramos|kg|kilo|kilos)\b/.test(after)) continue
    return Math.max(1, Number(raw))
  }
  return null
}

function extractQuantity(value: string) {
  for (const [word, amount] of Object.entries(numberWords)) {
    if (new RegExp(`\\b${word}\\b`).test(value)) return amount
  }
  return extractCountNumber(value) ?? 1
}

function hasExplicitQuantity(value: string) {
  return extractCountNumber(value) !== null || Object.keys(numberWords).some((word) => new RegExp(`\\b${word}\\b`).test(value))
}

function parseMoneyValue(raw: string) {
  const value = raw.replace(/[^\d.,]/g, '')
  if (!value) return null

  if (/^\d{1,3}([.,]\d{3})+$/.test(value)) {
    return Number(value.replace(/[.,]/g, ''))
  }

  if (value.includes('.') && value.includes(',')) {
    const lastDot = value.lastIndexOf('.')
    const lastComma = value.lastIndexOf(',')
    const decimalSeparator = lastComma > lastDot ? ',' : '.'
    const normalized = decimalSeparator === ','
      ? value.replace(/\./g, '').replace(',', '.')
      : value.replace(/,/g, '')
    return Number(normalized)
  }

  if (value.includes(',') && /^\d+,\d{1,2}$/.test(value)) {
    return Number(value.replace(',', '.'))
  }

  if (value.includes('.')) {
    const parts = value.split('.')
    if (parts.at(-1)?.length === 3) return Number(parts.join(''))
  }

  if (value.includes(',')) {
    const parts = value.split(',')
    if (parts.at(-1)?.length === 3) return Number(parts.join(''))
  }

  return Number(value)
}

function extractStandalonePrice(value: string) {
  const matches = value.matchAll(/\$?\s*(\d[\d.,]*)\b/g)
  for (const match of matches) {
    const raw = match[1]
    const index = match.index ?? 0
    const before = value.slice(0, index)
    const after = value.slice(index + match[0].length)
    if (raw.length > 9) continue
    if (/[xX]\s*$/.test(before)) continue
    if (/^\s*(ml|mililitro|mililitros|l|lt|litro|litros|cc|g|gr|gramo|gramos|kg|kilo|kilos)\b/.test(after)) continue
    const parsed = parseMoneyValue(raw)
    if (parsed !== null && Number.isFinite(parsed) && parsed > 0) return parsed
  }
  return null
}

function extractPrice(value: string) {
  const match = value.match(/(?:a|precio|vale|sale|venta|dejar|dejalo|dejala|poner|pone|ponelo|ponela|cambiar)\s*\$?\s*(\d[\d.,]*)/)
  if (match) {
    const parsed = parseMoneyValue(match[1])
    return parsed !== null && Number.isFinite(parsed) ? parsed : null
  }
  return extractStandalonePrice(value)
}

function extractProductTerms(value: string) {
  const numberWordsPattern = Object.keys(numberWords).join('|')
  return value
    .replace(/[^\w\s]/g, ' ')
    .replace(/\b\d+(?:[.,]\d+)?\b/g, ' ')
    .replace(new RegExp(`\\b(${numberWordsPattern})\\b`, 'g'), ' ')
    .replace(/\b(unidad|unidades|u|ml|mililitro|mililitros|l|lt|litro|litros|cc|g|gr|gramo|gramos|kg|kilo|kilos)\b/g, ' ')
    .replace(/\b(como|me|acaba|de|del|quiero|queres|quiere|necesito|necesitas|llegar|llego|llegaron|llegan|entraron|entro|entra|pedido|agrega|agregar|agrego|agregue|sumar|suma|cargar|carga|ingrese|ingreso|ingresar|compre|tengo|vendi|vender|cobre|cobrar|cliente|llevo|subi|subio|bajo|cambia|cambiar|actualiza|actualizar|precio|precios|nuevo|nueva|poner|pone|ponelo|ponela|dejar|dejalo|dejala|al|a|el|la|los|las|stock|mercaderia|producto|productos|porfa|favor)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function titleCase(value: string) {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function detectModule(value: string) {
  if (/\b(reporte|reportes|pdf|excel|ganancia|ventas de hoy)\b/.test(value)) return 'reportes'
  if (/\b(cobrar|venta|ventas|carrito|ticket)\b/.test(value)) return 'ventas'
  if (/\b(stock|stok|mercaderia|reponer|faltante)\b/.test(value)) return 'stock'
  if (/\b(producto|productos|precio|precios)\b/.test(value)) return 'productos'
  if (/\b(caja|apertura|cierre|efectivo)\b/.test(value)) return 'caja'
  if (/\b(proveedor|proveedores|pedido)\b/.test(value)) return 'proveedores'
  if (/\b(usuario|usuarios|empleado)\b/.test(value)) return 'usuarios'
  if (/\b(scanner|scaner|escaner|impresora|configuracion)\b/.test(value)) return 'configuracion'
  return 'general'
}

function isOnlyNumber(value: string) {
  return /^\d+(?:[.,]\d+)?$/.test(value.trim())
}

function isIdentityIntent(value: string) {
  return /\b(que ia sos|que ia eres|que modelo sos|que modelo eres|quien sos|quien eres|what ai are you|what model are you|who are you|que ia voce e|qual ia voce e)\b/.test(value)
}

function identityMessage(idioma: 'es' | 'en' | 'pt') {
  if (idioma === 'en') return 'I am Gemini Flash, integrated into this management system to help with sales, stock, cash desk and reports.'
  if (idioma === 'pt') return 'Sou Gemini Flash, integrado a este sistema de gestao para ajudar com vendas, estoque, caixa e relatorios.'
  return 'Soy Gemini Flash, integrado a este sistema de gestion para ayudarte con ventas, stock, caja y reportes.'
}

function capabilitiesMessage(idioma: 'es' | 'en' | 'pt') {
  if (idioma === 'en') return 'I can help with sales, stock, prices, cash desk, reports, products, suppliers and settings. Try: "I sold two Cokes", "24 Cokes arrived" or "sales today".'
  if (idioma === 'pt') return 'Posso ajudar com vendas, estoque, precos, caixa, relatorios, produtos, fornecedores e configuracao. Tente: "vendi duas cocas", "chegaram 24 cocas" ou "quanto vendi hoje".'
  return 'Puedo ayudarte con ventas, stock, precios, caja, reportes, productos, proveedores y configuracion. Proba: "vendi dos cocas", "llegaron 24 cocas", "subio la coca a 1500" o "cuanto vendi hoy".'
}

function todaySalesMessage(idioma: 'es' | 'en' | 'pt', total: number, tickets: number) {
  if (idioma === 'en') return `Today you sold ${money(total)} in ${tickets} tickets.`
  if (idioma === 'pt') return `Hoje voce vendeu ${money(total)} em ${tickets} tickets.`
  return `Hoy llevas ${money(total)} en ${tickets} tickets.`
}

function productStockMessage(idioma: 'es' | 'en' | 'pt', producto: Producto) {
  if (idioma === 'en') return `You have ${producto.stockActual} units of ${producto.nombre}. Price: ${money(Number(producto.precioVenta))}.`
  if (idioma === 'pt') return `Voce tem ${producto.stockActual} unidades de ${producto.nombre}. Preco: ${money(Number(producto.precioVenta))}.`
  return `Te quedan ${producto.stockActual} de ${producto.nombre}. Sale ${money(Number(producto.precioVenta))}.`
}

function isSaleIntent(value: string) {
  if (/\b(no vendi|no cobre|no es venta|no quiero vender)\b/.test(value)) return false
  return /\b(vendi|cobre|cobrar|llevo|llevaron|cliente llevo)\b/.test(value)
}

function isStockIngresoIntent(value: string) {
  return /\b(llegaron|llego|llegan|entraron|entro|entra|compre|ingrese|ingreso|ingresar|reponer|repuse|agrega|agregar|agrego|agregue|sumar|suma|cargar|carga)\b/.test(value)
    || (value.includes('pedido') && hasExplicitQuantity(value))
    || (/\btengo\b/.test(value) && hasExplicitQuantity(value) && !value.includes('?'))
}

function isPriceIntent(value: string) {
  return /\b(subi|subio|bajo|actualiza|actualizar|precio|cambia|cambiar)\b/.test(value)
}

function isStockHowToIntent(value: string) {
  return /\b(como|no se|ayuda)\b/.test(value)
    && /\b(agregar|agrega|agrego|agregue|sumar|ingresar|ingreso|cargar|meter)\b/.test(value)
    && /\b(stock|mercaderia)\b/.test(value)
}

function isProductHowToIntent(value: string) {
  return /\b(como|no se|ayuda)\b/.test(value)
    && /\b(agregar|agrega|crear|cargar|cambiar|editar|modificar)\b/.test(value)
    && /\b(producto|productos|precio|precios)\b/.test(value)
}

async function findProductFromMessage(value: string) {
  const productos = await prisma.producto.findMany({
    where: { activo: true },
    orderBy: { nombre: 'asc' },
    take: 250
  })
  return findProductMatch(value, productos)
}

function findProductMatch(value: string, productos: Producto[]) {
  const searchableValue = value.replace(/cocacola/g, 'coca cola gaseosa')
  const productTerms = extractProductTerms(searchableValue)
  const terms = productTerms.split(/\s+/).map((term) => term.replace(/s$/, '')).filter((term) => term.length > 2)
  let best: { producto: Producto; score: number; safeForWrite: boolean } | null = null

  for (const producto of productos) {
    const name = normalizeInput(producto.nombre).replace(/cocacola/g, 'coca cola gaseosa')
    const nameTokens = new Set(name.split(/\s+/).map((term) => term.replace(/s$/, '')).filter(Boolean))
    const barcode = producto.codigoBarras ?? ''
    let score = 0

    if (barcode && searchableValue.includes(barcode)) score += 8
    if (productTerms && (name.includes(productTerms) || productTerms.includes(name))) score += 6
    for (const term of terms) if (nameTokens.has(term) || name.includes(term)) score += 1
    if ((searchableValue.includes('coca') || searchableValue.includes('cola')) && (nameTokens.has('cola') || nameTokens.has('gaseosa') || name.includes('coca'))) score += 4
    if (searchableValue.includes('alfajor') && nameTokens.has('alfajor')) score += 4
    if (searchableValue.includes('agua') && nameTokens.has('agua')) score += 4

    const safeForWrite = score >= 4 || Boolean(barcode && searchableValue.includes(barcode)) || Boolean(productTerms && name.includes(productTerms))
    if (!best || score > best.score) best = { producto, score, safeForWrite }
  }

  return best && best.score > 0 ? best : null
}

async function handlePendingPriceClarification(
  q: string,
  user: NonNullable<AuthRequest['user']>,
  pending: PendingClarification
): Promise<AssistantResponse | null> {
  if (pending.action !== 'precio_actualizar') return null

  if (q.includes('dolar') || q.includes('usd')) {
    clearPendingClarification(user.id)
    return response('Este sistema trabaja en pesos. Decime el precio en pesos argentinos.', 'precio_actualizar', {}, false, null, 'importante')
  }

  const pendingPrice = typeof pending.datos.precioVenta === 'number' ? pending.datos.precioVenta : null
  const precio = extractPrice(q) ?? pendingPrice
  let match: { producto: Producto; score: number; safeForWrite: boolean } | null = null

  if (typeof pending.datos.productoId === 'string') {
    const producto = await prisma.producto.findFirst({ where: { id: pending.datos.productoId, activo: true } })
    if (producto) match = { producto, score: 999, safeForWrite: true }
  }

  if (!match) match = await findProductFromMessage(q)

  if (!match?.producto && precio) {
    storeClarification(user.id, 'precio_actualizar', { precioVenta: precio })
    return response(`A que producto le pongo ${money(precio)}?`, 'precio_actualizar')
  }

  if (match?.producto && (!precio || precio <= 0)) {
    storeClarification(user.id, 'precio_actualizar', { productoId: match.producto.id })
    return response(`A que precio queres dejar ${match.producto.nombre}?`, 'precio_actualizar')
  }

  if (!match?.producto || !precio || precio <= 0) return null

  clearPendingClarification(user.id)
  if (precio > 10000000) {
    return response(`Ese precio parece raro: ${money(precio)}. Confirmalo escribiendo el monto correcto en pesos.`, 'precio_actualizar', { productoId: match.producto.id, precioVenta: precio }, false, null, 'importante')
  }
  if (!match.safeForWrite) return response(`Encontre algo parecido: ${match.producto.nombre}. Es ese?`, null, { productoSugeridoId: match.producto.id })

  return confirmResponse(
    user.id,
    'precio_actualizar',
    { productoId: match.producto.id, precioVenta: precio },
    `Cambiar precio ${match.producto.nombre} a ${money(precio)}`,
    `Cambiar precio ${match.producto.nombre} a ${money(precio)}`
  )
}

async function fallbackIntegrado(mensaje: string, user: NonNullable<AuthRequest['user']>, idioma: 'es' | 'en' | 'pt' = 'es'): Promise<AssistantResponse> {
  const q = normalizeInput(mensaje)

  const pending = getPendingClarification(user.id)
  if (pending) {
    const clarified = await handlePendingPriceClarification(q, user, pending)
    if (clarified) return clarified
  }

  if (isOnlyNumber(q)) return response('Que producto?', null)

  if (isIdentityIntent(q)) {
    return response(identityMessage(idioma), null, { modelo: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL, proveedor: 'Google Gemini' })
  }

  if (/\b(ia|asistente|bot)\b/.test(q) && /\b(no funciona|falla|no entiende|no entendio|no sirve|pesima|mala|horrible|no razona|respondio cualquier|responde cualquier|se equivoco)\b/.test(q)) {
    return response('Perdon, me equivoque. Me contas de vuelta que necesitabas hacer?', 'ia_error_reportado', { descripcion: mensaje }, false, null, 'importante')
  }

  if (/\b(boton|botones|pantalla|formulario|cobrar|carrito|stock|producto|caja|reporte|proveedor|usuario)\b/.test(q) && /\b(no funciona|no andan|no anda|falla|fallan|roto|bug|error)\b/.test(q)) {
    return response('Gracias, lo marco como error para revisar. Decime si paso en venta, stock, caja o productos.', 'error_reportado', { modulo: detectModule(q), descripcion: mensaje }, false, null, 'importante')
  }

  if (/\b(exportar|excel|pdf|prediccion|predecir|predeci|que voy a necesitar|tendencia|notificacion|notificaciones|resumen diario|imprimir ticket|whatsapp|afip)\b/.test(q)) {
    return response('Eso todavia no esta listo en el sistema. Pronto va a estar disponible.', 'modulo_no_disponible', { modulo: detectModule(q) })
  }

  if (/\b(scanner|scaner|escaner|lector|codigo de barras)\b/.test(q) && /\b(conectar|configurar|como|instalar|empezar)\b/.test(q)) {
    return confirmResponse(
      user.id,
      'configuracion_actualizar',
      { scannerModo: 'TECLADO_USB', scannerSufijoEnter: true },
      'Conecta el scanner USB. Si funciona como teclado, enfoca el buscador de Nueva venta y escanea.',
      'Guardar scanner USB con Enter'
    )
  }

  if (isStockHowToIntent(q)) {
    return response('Para sumar mercaderia, anda a Stock, elegi el producto, pone cantidad y toca Ingresar mercaderia. Te llevo ahi.', 'navegacion', { siguiente: '/stock' })
  }

  if (isProductHowToIntent(q)) {
    return response('Para agregar o cambiar productos, anda a Productos y toca Nuevo o el lapiz de la fila. Te llevo ahi.', 'navegacion', { siguiente: '/productos' })
  }

  if (isPriceIntent(q)) {
    const precio = extractPrice(q)
    const match = await findProductFromMessage(q)
    if (q.includes('dolar') || q.includes('usd')) {
      return response('Este sistema trabaja en pesos. Decime el precio en pesos argentinos.', 'precio_actualizar', {}, false, null, 'importante')
    }
    if (!match?.producto || !precio || precio <= 0) {
      storeClarification(user.id, 'precio_actualizar', {
        productoId: match?.producto?.id,
        precioVenta: precio ?? undefined
      })
      if (match?.producto && (!precio || precio <= 0)) {
        return response(`A que precio queres dejar ${match.producto.nombre}?`, 'precio_actualizar')
      }
      if (!match?.producto && precio) {
        return response(`A que producto le pongo ${money(precio)}?`, 'precio_actualizar')
      }
      return response('Decime producto y precio nuevo.', 'precio_actualizar')
    }
    if (precio > 10000000) {
      return response(`Ese precio parece raro: ${money(precio)}. Confirmalo escribiendo el monto correcto en pesos.`, 'precio_actualizar', { productoId: match.producto.id, precioVenta: precio }, false, null, 'importante')
    }
    if (!match.safeForWrite) return response(`Encontre algo parecido: ${match.producto.nombre}. Es ese?`, null, { productoSugeridoId: match.producto.id })
    return confirmResponse(user.id, 'precio_actualizar', { productoId: match.producto.id, precioVenta: precio }, `Cambiar precio ${match.producto.nombre} a ${money(precio)}`, `Cambiar precio ${match.producto.nombre} a ${money(precio)}`)
  }

  if (isSaleIntent(q)) {
    const match = await findProductFromMessage(q)
    const cantidad = extractQuantity(q)
    if (!match?.producto) return response('Que producto vendiste?', 'venta_crear')
    if (!match.safeForWrite) return response(`Encontre algo parecido: ${match.producto.nombre}. Es ese?`, null, { productoSugeridoId: match.producto.id })
    const total = Number(match.producto.precioVenta) * cantidad
    return confirmResponse(
      user.id,
      'venta_crear',
      { productoId: match.producto.id, cantidad, metodoPago: q.includes('debito') ? 'DEBITO' : q.includes('credito') ? 'CREDITO' : q.includes('transfer') ? 'TRANSFERENCIA' : 'EFECTIVO' },
      `Cobrar ${cantidad} ${match.producto.nombre} por ${money(total)}`,
      `Cobrar ${cantidad} ${match.producto.nombre} por ${money(total)}`
    )
  }

  if (isStockIngresoIntent(q)) {
    const cantidad = extractQuantity(q)
    const productName = extractProductTerms(q)
    if (!hasExplicitQuantity(q)) return response(productName ? `Cuantas unidades de ${titleCase(productName)}?` : 'Cuantas unidades ingresaron?', 'stock_ingreso', { producto: productName || null })
    const match = await findProductFromMessage(q)
    if (!match?.producto) return response(productName ? `No encontre ${titleCase(productName)}. Primero cargalo en Productos con precio de venta y costo.` : 'No encontre el producto. Primero cargalo en Productos.', 'producto_crear', { nombre: productName ? titleCase(productName) : null, siguiente: '/productos' }, false, null, 'importante')
    if (!match.safeForWrite) return response(`No encontre ${titleCase(productName)}. Primero cargalo en Productos con precio de venta y costo.`, 'producto_crear', { nombre: productName ? titleCase(productName) : null, productoSugeridoId: match.producto.id, siguiente: '/productos' }, false, null, 'importante')
    return confirmResponse(user.id, 'stock_ingreso', { productoId: match.producto.id, cantidad }, `Encontre ${match.producto.nombre}. Quedarian ${match.producto.stockActual + cantidad} unidades.`, `Agregar ${cantidad} unidades de ${match.producto.nombre}`)
  }

  if (/\b(cuanto vendi|ventas de hoy|como estamos|cuanto hice|resumen|how much did i sell|sales today|today sales|quanto vendi|vendas de hoje)\b/.test(q)) {
    const inicio = startOfDayAR()
    const ventas = await prisma.venta.aggregate({ where: { createdAt: { gte: inicio }, estado: 'COMPLETADA' }, _sum: { total: true }, _count: true })
    const total = Number(ventas._sum.total ?? 0)
    return response(todaySalesMessage(idioma, total, ventas._count), 'reporte_ventas', { ventasDelDia: total, tickets: ventas._count })
  }

  if (/\b(que me falta|stock bajo|que reponer|que pedir|faltantes|what should i restock|what do i need to restock|low stock|o que preciso repor|estoque baixo)\b/.test(q)) {
    const bajos = await prisma.$queryRaw<Array<{ nombre: string; stockActual: number; stockMinimo: number }>>`
      SELECT nombre, "stockActual", "stockMinimo" FROM "Producto"
      WHERE activo = true AND "stockActual" <= "stockMinimo"
      ORDER BY "stockActual" ASC LIMIT 8
    `
    if (!bajos.length) return response('Dale, no veo productos bajo minimo ahora.', 'stock_bajo')
    const lista = bajos.slice(0, 3).map((p) => `${p.nombre} (${p.stockActual})`).join(', ')
    return response(`Hay ${bajos.length} productos con poco stock. Conviene reponer: ${lista}.`, 'stock_bajo', { productos: bajos }, false, null, 'importante')
  }

  if (/\b(proveedor|proveedores)\b/.test(q) && /\b(como se llama|cuales tengo|que tengo|listar|lista|ver)\b/.test(q)) {
    const proveedores = await prisma.proveedor.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' }, take: 10 })
    if (!proveedores.length) return response('No tenes proveedores cargados todavia.', 'proveedor_consulta', { proveedores: [] })
    return response(`Tenes ${proveedores.length} proveedores. Los primeros son: ${proveedores.slice(0, 3).map((p) => p.nombre).join(', ')}.`, 'proveedor_consulta', { proveedores })
  }

  if (/\b(abrir caja|apertura de caja|empezar caja|open cash desk|open cash register|abrir caixa)\b/.test(q)) {
    const montoInicial = extractCountNumber(q)
    if (montoInicial === null) return response('Con cuanto abris la caja?', 'caja_abrir')
    return confirmResponse(user.id, 'caja_abrir', { montoInicial }, `Abrir caja con ${money(montoInicial)}.`, `Abrir caja con ${money(montoInicial)}`)
  }

  if (/\b(cerrar caja|cierre de caja)\b/.test(q)) {
    const caja = await prisma.caja.findFirst({ where: { estado: 'ABIERTA' }, orderBy: { fechaApertura: 'desc' } })
    if (!caja) return response('No hay caja abierta para cerrar.', 'caja_consulta', {}, false, null, 'importante')
    const montoFinal = extractCountNumber(q)
    if (montoFinal === null) return response('Con cuanto efectivo contado cerras?', 'caja_cerrar', { cajaId: caja.id })
    return confirmResponse(user.id, 'caja_cerrar', { cajaId: caja.id, montoFinal }, `Cerrar caja con ${money(montoFinal)} contado.`, `Cerrar caja con ${money(montoFinal)}`)
  }

  if (/\b(caja|cuanto hay|plata en caja)\b/.test(q)) {
    const caja = await prisma.caja.findFirst({ where: { estado: 'ABIERTA' }, orderBy: { fechaApertura: 'desc' } })
    if (!caja) return response('No hay caja abierta hoy.', 'caja_consulta', {}, false, null, 'importante')
    const ventas = await prisma.venta.aggregate({ where: { cajaId: caja.id, estado: 'COMPLETADA', metodoPago: 'EFECTIVO' }, _sum: { total: true } })
    const esperado = Number(caja.montoInicial) + Number(ventas._sum.total ?? 0)
    return response(`La caja esperada es ${money(esperado)}. Arranco con ${money(Number(caja.montoInicial))}.`, 'caja_consulta', { esperado, montoInicial: Number(caja.montoInicial) })
  }

  if (/\b(vence|vencimiento|por vencer)\b/.test(q)) {
    const limite = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30)
    const productos = await prisma.producto.findMany({ where: { activo: true, fechaVencimiento: { gte: new Date(), lte: limite } }, orderBy: { fechaVencimiento: 'asc' }, take: 10 })
    if (!productos.length) return response('No veo productos por vencer en los proximos 30 dias.', 'vencimientos_consulta', { productos: [] })
    return response(`Hay ${productos.length} productos por vencer. Revisa ${productos[0].nombre}.`, 'vencimientos_consulta', { productos }, false, null, 'importante')
  }

  if (/\b(que podes hacer|que puedes hacer|ayuda|comandos|como funciona|que sos|what can you do|help|commands|o que voce pode fazer|ajuda)\b/.test(q)) {
    return response(capabilitiesMessage(idioma), null)
  }

  if (/\b(busca|buscar|busc[aá]|encontra|encontrar|existe|tengo en el sistema)\b/.test(q)) {
    const match = await findProductFromMessage(q)
    if (!match?.producto) return response('No encontre ese producto cargado.', 'producto_buscar', { q: extractProductTerms(q), productos: [] })
    return response(`Encontre ${match.producto.nombre}. Quedan ${match.producto.stockActual} y sale ${money(Number(match.producto.precioVenta))}.`, 'producto_buscar', {
      q: extractProductTerms(q),
      productos: [{ id: match.producto.id, nombre: match.producto.nombre, stockActual: match.producto.stockActual, precioVenta: Number(match.producto.precioVenta) }]
    })
  }

  const match = await findProductFromMessage(q)
  if (match?.producto) {
    return response(productStockMessage(idioma, match.producto), 'stock_consulta', {
      productoId: match.producto.id,
      stockActual: match.producto.stockActual,
      precioVenta: Number(match.producto.precioVenta)
    }, false, null, match.producto.stockActual <= match.producto.stockMinimo ? 'importante' : 'normal')
  }

  const navMap: Array<[RegExp, string, string]> = [
    [/\b(proveedor|proveedores|agregar proveedor|nuevo proveedor)\b/, '/proveedores', 'Anda a Proveedores para agregar o editar proveedores.'],
    [/\b(producto|productos|agregar producto|nuevo producto)\b/, '/productos', 'Anda a Productos para agregar, editar o ver precios.'],
    [/\b(venta|ventas|nueva venta|cobrar)\b/, '/ventas', 'Anda a Nueva venta para registrar una venta.'],
    [/\b(caja|abrir caja|cerrar caja|apertura)\b/, '/caja', 'Anda a Caja para abrir o cerrar la caja del dia.'],
    [/\b(gasto|gastos|egreso|egresos)\b/, '/gastos', 'Anda a Gastos para registrar gastos del turno.'],
    [/\b(reporte|reportes|ganancia)\b/, '/reportes', 'Anda a Reportes para ver ventas y ganancias del periodo.'],
    [/\b(usuario|usuarios|empleado)\b/, '/usuarios', 'Anda a Usuarios para gestionar el equipo.'],
    [/\b(configuracion|config|scanner|impresora)\b/, '/configuracion', 'Anda a Configuracion para ajustar el sistema.'],
    [/\b(inicio|dashboard)\b/, '/', 'Anda al Inicio para ver el resumen del dia.']
  ]

  for (const [regex, ruta, msg] of navMap) {
    if (regex.test(q)) return response(msg, 'navegacion', { siguiente: ruta })
  }

  return response('No te entendi bien. Proba con: "cuanto vendi hoy", "que me falta reponer", "tengo coca" o "abrir caja con 10000".', null)
}

async function buildContext(user: NonNullable<AuthRequest['user']>) {
  const inicio = startOfDayAR()
  const [ventasHoy, cajaAbierta, stockBajo, ultimasVentas, config] = await Promise.all([
    prisma.venta.aggregate({ where: { createdAt: { gte: inicio }, estado: 'COMPLETADA' }, _sum: { total: true }, _count: true }),
    prisma.caja.findFirst({ where: { estado: 'ABIERTA' }, orderBy: { fechaApertura: 'desc' } }),
    prisma.$queryRaw<Array<{ nombre: string; stockActual: number }>>`
      SELECT nombre, "stockActual" FROM "Producto"
      WHERE activo = true AND "stockActual" <= "stockMinimo"
      ORDER BY "stockActual" ASC LIMIT 5
    `,
    prisma.venta.findMany({ where: { createdAt: { gte: inicio }, estado: 'COMPLETADA' }, orderBy: { createdAt: 'desc' }, take: 3 }),
    prisma.configuracion.findMany().catch(() => [])
  ])

  const configMap = Object.fromEntries(config.map((item) => [item.clave, item.valor]))
  return {
    fecha_hora: new Date().toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }),
    nombre_kiosco: String(configMap.negocioNombre ?? 'Kiosco'),
    nombre_usuario: user.nombre,
    rol: user.rol,
    estado_caja: cajaAbierta ? `ABIERTA (${money(Number(cajaAbierta.montoInicial))})` : 'CERRADA',
    total_caja: money(Number(ventasHoy._sum.total ?? 0)),
    lista_stock_bajo: stockBajo.length ? stockBajo.map((p) => `${p.nombre} (${p.stockActual})`).join(', ') : 'Ninguno',
    ultimas_ventas: ultimasVentas.length ? ultimasVentas.map((v) => `Ticket #${v.numero} ${money(Number(v.total))}`).join(', ') : 'Sin ventas hoy'
  }
}

function buildSystemPrompt(ctx: Record<string, string>, idioma: 'es' | 'en' | 'pt') {
  const idiomaRespuesta = idioma === 'en' ? 'English' : idioma === 'pt' ? 'Portuguese' : 'Spanish rioplatense'
  return `Sos Gemini Flash integrado en un sistema de gestion comercial para kiosco/vending.
Tu nombre visible es "Asistente del Kiosco".
Si te preguntan que IA o modelo sos, responde que sos Gemini Flash integrado al sistema.
Responde siempre en ${idiomaRespuesta}. En espanol usa voseo rioplatense, directo y breve.

CONTEXTO:
- Fecha y hora: ${ctx.fecha_hora}
- Kiosco: ${ctx.nombre_kiosco}
- Usuario: ${ctx.nombre_usuario} (rol: ${ctx.rol})
- Caja: ${ctx.estado_caja} - Total hoy: ${ctx.total_caja}
- Stock bajo: ${ctx.lista_stock_bajo}
- Ultimas ventas: ${ctx.ultimas_ventas}

ACCIONES VALIDAS:
venta_crear, stock_ingreso, stock_consulta, stock_bajo, precio_actualizar,
caja_consulta, caja_abrir, caja_cerrar, caja_movimiento, reporte_ventas,
configuracion_actualizar, producto_crear, producto_buscar, proveedor_crear,
proveedor_consulta, pedido_proveedor, vencimientos_consulta, navegacion,
modulo_no_disponible, error_reportado, ia_error_reportado.

REGLAS:
- Si modifica datos, confirmar=true siempre.
- Si consulta, confirmar=false.
- Precios en pesos ARS. Si el monto parece absurdo o el usuario dice dolares, pregunta o rechaza sin confirmar.
- Si no encontras producto exacto, sugeri el mas parecido.
- No inventes datos.
- Maximo 2 oraciones en mensaje.

Responde SIEMPRE JSON valido y nada mas:
{"mensaje":"texto","action":"accion o null","datos":{},"confirmar":false,"resumen_confirmacion":null,"prioridad":"normal"}`
}

function parseAssistantJson(raw: string): AssistantResponse {
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/)
    const parsed = JSON.parse(jsonMatch?.[0] ?? raw)
    return {
      mensaje: String(parsed.mensaje ?? 'No te entendi bien.'),
      action: parsed.action ?? null,
      datos: typeof parsed.datos === 'object' && parsed.datos ? parsed.datos : {},
      confirmar: Boolean(parsed.confirmar),
      resumen_confirmacion: parsed.resumen_confirmacion ? String(parsed.resumen_confirmacion) : null,
      prioridad: parsed.prioridad === 'urgente' || parsed.prioridad === 'importante' ? parsed.prioridad : 'normal',
      log_interno: parsed.log_interno,
      advertencia_interna: parsed.advertencia_interna
    }
  } catch {
    return response(raw ? raw.slice(0, 300) : 'No te entendi bien. Me contas de vuelta?', null)
  }
}

async function guardAssistantResponse(parsed: AssistantResponse, originalMessage: string, user: NonNullable<AuthRequest['user']>) {
  const q = normalizeInput(originalMessage)

  if (parsed.confirmar && parsed.action === 'precio_actualizar') {
    const precio = Number((parsed.datos as any).precioVenta ?? (parsed.datos as any).precioNuevo)
    if (q.includes('dolar') || q.includes('usd')) {
      return response('Este sistema trabaja en pesos. Decime el precio en pesos argentinos.', 'precio_actualizar', {}, false, null, 'importante')
    }
    if (precio > 10000000) {
      return response(`Ese precio parece raro: ${money(precio)}. Confirmalo escribiendo el monto correcto en pesos.`, 'precio_actualizar', { ...parsed.datos, precioVenta: precio }, false, null, 'importante')
    }
  }

  if (parsed.confirmar && parsed.action && !['venta_crear', 'stock_ingreso', 'precio_actualizar', 'configuracion_actualizar', 'caja_abrir', 'caja_cerrar', 'caja_movimiento', 'producto_crear', 'proveedor_crear'].includes(parsed.action)) {
    return { ...parsed, confirmar: false, resumen_confirmacion: null, advertencia_interna: 'Accion no confirmable devuelta por IA.' }
  }

  if (!parsed.mensaje || parsed.mensaje.length > 500) return fallbackIntegrado(originalMessage, user)
  return parsed
}
