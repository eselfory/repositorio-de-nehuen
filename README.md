# Kiosko App

Sistema de gestion para kioscos, almacenes y minimercados. Monorepo con React + TypeScript + Tailwind en frontend, Node.js + Express + TypeScript en backend, PostgreSQL y Prisma.

## Arranque rapido

```bash
npm install
docker compose up -d
npm run db:generate
npm run db:push
npm run db:seed
npm run dev
```

Frontend: http://localhost:3001  
Backend: http://localhost:4000

Usuario demo:

- Email: `admin@kiosko.com`
- Password: `admin123`

Usuario cajero demo:

- Email: `cajero@kiosko.com`
- Password: `cajero123`

## Estructura

- `apps/frontend`: interfaz POS/dashboard.
- `apps/backend`: API REST, JWT, Prisma y modulos de negocio.
- `docker-compose.yml`: PostgreSQL local.

## Modulos incluidos

- Inicio con metricas y alertas.
- Asistente IA para ventas, stock, caja, reportes y configuracion inicial.
- Nueva venta POS con carrito.
- Productos y categorias.
- Stock con ingresos, ajustes, stock bajo y movimientos.
- Caja con apertura, retiros, ingresos extra, cierre y arqueo.
- Reportes de ventas, ganancias estimadas, productos top y medios de pago.
- Proveedores.
- Usuarios, roles y auditoria.
- Configuracion inicial de negocio, scanner e impresora.

## Asistente del kiosco

El modulo `Asistente` interpreta pedidos cortos como ventas, consultas de stock, cambios de precio, caja, resumen del dia y configuracion del programa en la PC.

Ejemplos:

- `vendi dos cocas`
- `tengo cocacola 500 ml`
- `como conecto mi scaner para empezar a cobrar?`
- `cuanto vendi hoy?`

Las acciones que modifican datos devuelven primero una confirmacion y se ejecutan recien desde `/api/asistente/confirmar`.

### IA y Google Cloud

El asistente puede correr de tres formas:

- Vertex AI con Gemini Flash para produccion: `AI_PROVIDER="vertex"`.
- Gemini API por key simple para desarrollo local: `AI_PROVIDER="gemini"`.
- Fallback integrado sin API key, para que el sistema no quede inutilizable si falta la credencial.

Guia completa: [docs/google-cloud.md](docs/google-cloud.md).

OS Config queda documentado para despliegues en maquinas virtuales de Google Cloud: sirve para parches, inventario y reportes de vulnerabilidades del servidor. No es necesario para usar el sistema local con Docker.

## Estado comercial

Como MVP vendible para kiosco, el sistema esta alrededor de 78% completo. La base critica esta: ventas, stock, caja, reportes, productos, proveedores, usuarios, auditoria, scanner por teclado USB, idioma, tema oscuro y asistente IA con fallback.

Para llegar al 100% comercial faltan principalmente: instalador/configuracion automatica en PC del cliente, pruebas con scanner fisico real, ticket/impresora, backups automaticos verificables, hardening de seguridad en produccion, permisos finos por rol, exports PDF/Excel completos, mas pruebas de accesibilidad y monitoreo.

Si el objetivo cambia a EasyVending completo para empresas de vending, el avance baja a cerca de 38% porque todavia faltan rutas, maquinas con QR, services tecnicos, reclamos, facturacion electronica y contabilidad avanzada.

## Verificacion

```bash
npm run verify
```

Este comando resetea datos demo, compila backend/frontend, audita dependencias, prueba API, fuerza casos maliciosos, prueba concurrencia de stock y recorre la UI con navegador.
