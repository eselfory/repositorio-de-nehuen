import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/roles.js';
import { HttpError } from '../../utils/http.js';
import { startOfDayAR } from '../../utils/dates.js';
import { crearVenta, METODOS_PAGO } from './venta.service.js';
export const ventasRouter = Router();
const ventaSchema = z.object({
    metodoPago: z.enum(METODOS_PAGO),
    descuento: z.coerce.number().min(0).max(999999999).default(0),
    notas: z.string().trim().max(500).optional(),
    items: z.array(z.object({
        productoId: z.string().min(1),
        cantidad: z.coerce.number().int().positive().max(9999),
        descuento: z.coerce.number().min(0).max(999999999).optional()
    }).strict()).min(1).max(200)
}).strict();
ventasRouter.use(requireAuth);
ventasRouter.get('/', async (_req, res) => {
    const ventas = await prisma.venta.findMany({
        include: { usuario: true, detalles: { include: { producto: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50
    });
    res.json(ventas);
});
ventasRouter.post('/', async (req, res) => {
    if (!req.user)
        return res.status(401).json({ message: 'Usuario requerido' });
    const data = ventaSchema.parse(req.body);
    const venta = await crearVenta({ usuarioId: req.user.id, ...data });
    res.status(201).json(venta);
});
ventasRouter.put('/:id/anular', requireRole('ADMIN', 'ENCARGADO'), async (req, res) => {
    const venta = await prisma.venta.findUnique({ where: { id: String(req.params.id) } });
    if (!venta)
        throw new HttpError(404, 'Venta no encontrada');
    if (venta.estado === 'ANULADA')
        throw new HttpError(400, 'La venta ya esta anulada');
    const anulada = await prisma.$transaction(async (tx) => {
        const detalles = await tx.detalleVenta.findMany({
            where: { ventaId: venta.id },
            include: { producto: true }
        });
        // Revertir stock
        for (const detalle of detalles) {
            const stock = detalle.producto.stockActual;
            await tx.producto.update({
                where: { id: detalle.productoId },
                data: { stockActual: { increment: detalle.cantidad } }
            });
            await tx.stockMovimiento.create({
                data: {
                    productoId: detalle.productoId,
                    tipo: 'DEVOLUCION',
                    cantidad: detalle.cantidad,
                    stockAntes: stock,
                    stockDespues: stock + detalle.cantidad,
                    motivo: `Anulación venta #${venta.numero}`
                }
            });
        }
        return tx.venta.update({
            where: { id: venta.id },
            data: { estado: 'ANULADA' }
        });
    });
    res.json(anulada);
});
ventasRouter.get('/hoy', async (_req, res) => {
    const inicio = startOfDayAR();
    const ventas = await prisma.venta.findMany({
        where: { createdAt: { gte: inicio } },
        include: { detalles: { include: { producto: true } }, usuario: true },
        orderBy: { createdAt: 'desc' }
    });
    res.json(ventas);
});
