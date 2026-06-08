import { Router } from 'express';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { startOfDayAR } from '../../utils/dates.js';
export const reportesRouter = Router();
reportesRouter.use(requireAuth);
reportesRouter.get('/resumen', async (req, res) => {
    const desde = req.query.desde ? new Date(String(req.query.desde)) : startOfDayAR();
    const hasta = req.query.hasta ? new Date(String(req.query.hasta)) : new Date();
    const [ventas, detalles, metodosPago] = await Promise.all([
        prisma.venta.aggregate({
            where: { createdAt: { gte: desde, lte: hasta }, estado: 'COMPLETADA' },
            _sum: { total: true, subtotal: true },
            _count: true
        }),
        prisma.detalleVenta.findMany({
            where: { venta: { createdAt: { gte: desde, lte: hasta }, estado: 'COMPLETADA' } },
            include: { producto: true }
        }),
        prisma.venta.groupBy({
            by: ['metodoPago'],
            where: { createdAt: { gte: desde, lte: hasta }, estado: 'COMPLETADA' },
            _sum: { total: true },
            _count: true
        })
    ]);
    const productosMap = new Map();
    let costo = 0;
    for (const detalle of detalles) {
        const current = productosMap.get(detalle.productoId) ?? { nombre: detalle.producto.nombre, cantidad: 0, total: 0 };
        current.cantidad += detalle.cantidad;
        current.total += Number(detalle.subtotal);
        productosMap.set(detalle.productoId, current);
        costo += Number(detalle.producto.precioCompra) * detalle.cantidad;
    }
    const total = Number(ventas._sum.total ?? 0);
    const productosTop = Array.from(productosMap.values()).sort((a, b) => b.cantidad - a.cantidad).slice(0, 10);
    res.json({
        desde,
        hasta,
        total,
        subtotal: Number(ventas._sum.subtotal ?? 0),
        tickets: ventas._count,
        gananciaEstimada: total - costo,
        productosTop,
        metodosPago: metodosPago.map((item) => ({
            metodoPago: item.metodoPago,
            total: Number(item._sum.total ?? 0),
            tickets: item._count
        }))
    });
});
