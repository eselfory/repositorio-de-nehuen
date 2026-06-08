import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/roles.js';
import { HttpError } from '../../utils/http.js';
export const stockRouter = Router();
const movimientoSchema = z.object({
    productoId: z.string().min(1),
    cantidad: z.coerce.number().int().positive().max(999999),
    motivo: z.string().trim().max(240).optional()
}).strict();
const ajusteSchema = z.object({
    productoId: z.string().min(1),
    stockNuevo: z.coerce.number().int().min(0).max(999999),
    motivo: z.string().trim().min(2).max(240)
}).strict();
stockRouter.use(requireAuth);
stockRouter.get('/', async (_req, res) => {
    const movimientos = await prisma.stockMovimiento.findMany({
        include: { producto: true },
        orderBy: { createdAt: 'desc' },
        take: 100
    });
    res.json(movimientos);
});
stockRouter.get('/bajo', async (_req, res) => {
    const productos = await prisma.$queryRaw `
    SELECT id, nombre, "stockActual", "stockMinimo", "codigoBarras", "precioCompra", "precioVenta", "categoriaId", activo
    FROM "Producto"
    WHERE activo = true AND "stockActual" <= "stockMinimo"
    ORDER BY "stockActual" ASC
    LIMIT 50
  `;
    res.json(productos);
});
stockRouter.get('/vencimientos', async (_req, res) => {
    const hoy = new Date();
    const limite = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30);
    const productos = await prisma.producto.findMany({
        where: {
            activo: true,
            fechaVencimiento: { gte: hoy, lte: limite }
        },
        orderBy: { fechaVencimiento: 'asc' }
    });
    res.json(productos);
});
stockRouter.post('/ingreso', requireRole('ADMIN', 'ENCARGADO'), async (req, res) => {
    if (!req.user)
        return res.status(401).json({ message: 'Usuario requerido' });
    const data = movimientoSchema.parse(req.body);
    const producto = await prisma.producto.findFirst({ where: { id: data.productoId, activo: true } });
    if (!producto)
        throw new HttpError(400, 'Producto invalido');
    const actualizado = await prisma.$transaction(async (tx) => {
        const result = await tx.producto.update({
            where: { id: producto.id },
            data: { stockActual: { increment: data.cantidad } }
        });
        await tx.stockMovimiento.create({
            data: {
                productoId: producto.id,
                tipo: 'INGRESO',
                cantidad: data.cantidad,
                stockAntes: producto.stockActual,
                stockDespues: result.stockActual,
                motivo: data.motivo ?? 'Ingreso manual',
                usuarioId: req.user.id
            }
        });
        return result;
    });
    res.status(201).json(actualizado);
});
stockRouter.post('/ajuste', requireRole('ADMIN', 'ENCARGADO'), async (req, res) => {
    if (!req.user)
        return res.status(401).json({ message: 'Usuario requerido' });
    const data = ajusteSchema.parse(req.body);
    const producto = await prisma.producto.findFirst({ where: { id: data.productoId, activo: true } });
    if (!producto)
        throw new HttpError(400, 'Producto invalido');
    const actualizado = await prisma.$transaction(async (tx) => {
        const result = await tx.producto.update({
            where: { id: producto.id },
            data: { stockActual: data.stockNuevo }
        });
        await tx.stockMovimiento.create({
            data: {
                productoId: producto.id,
                tipo: 'AJUSTE',
                cantidad: data.stockNuevo - producto.stockActual,
                stockAntes: producto.stockActual,
                stockDespues: result.stockActual,
                motivo: data.motivo,
                usuarioId: req.user.id
            }
        });
        return result;
    });
    res.json(actualizado);
});
