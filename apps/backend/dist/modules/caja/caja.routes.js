import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../utils/http.js';
export const cajaRouter = Router();
const abrirSchema = z.object({
    montoInicial: z.coerce.number().min(0).max(999999999)
}).strict();
const cerrarSchema = z.object({
    montoFinal: z.coerce.number().min(0).max(999999999)
}).strict();
const movimientoSchema = z.object({
    monto: z.coerce.number().positive().max(999999999),
    motivo: z.string().trim().min(2).max(240)
}).strict();
cajaRouter.use(requireAuth);
cajaRouter.get('/actual', async (_req, res) => {
    const caja = await prisma.caja.findFirst({
        where: { estado: 'ABIERTA' },
        orderBy: { fechaApertura: 'desc' },
        include: { movimientos: true, ventas: { orderBy: { createdAt: 'desc' }, take: 20 } }
    });
    if (!caja)
        return res.json(null);
    res.json({ ...caja, resumen: await calcularCaja(caja.id, Number(caja.montoInicial)) });
});
cajaRouter.post('/abrir', async (req, res) => {
    if (!req.user)
        return res.status(401).json({ message: 'Usuario requerido' });
    const data = abrirSchema.parse(req.body);
    const abierta = await prisma.caja.findFirst({ where: { estado: 'ABIERTA' } });
    if (abierta)
        throw new HttpError(409, 'Ya hay una caja abierta');
    const caja = await prisma.caja.create({
        data: {
            montoInicial: data.montoInicial,
            usuarioId: req.user.id
        }
    });
    res.status(201).json(caja);
});
cajaRouter.post('/cerrar/:id', async (req, res) => {
    const data = cerrarSchema.parse(req.body);
    const caja = await prisma.caja.findUnique({ where: { id: String(req.params.id) } });
    if (!caja || caja.estado !== 'ABIERTA')
        throw new HttpError(400, 'Caja invalida o ya cerrada');
    const resumen = await calcularCaja(caja.id, Number(caja.montoInicial));
    const diferencia = data.montoFinal - resumen.montoEsperado;
    const cerrada = await prisma.caja.update({
        where: { id: caja.id },
        data: {
            estado: 'CERRADA',
            fechaCierre: new Date(),
            montoFinal: data.montoFinal,
            montoEsperado: resumen.montoEsperado,
            diferencia
        }
    });
    res.json(cerrada);
});
cajaRouter.post('/:id/retiro', async (req, res) => {
    const data = movimientoSchema.parse(req.body);
    const movimiento = await crearMovimiento(String(req.params.id), 'RETIRO', data.monto, data.motivo);
    res.status(201).json(movimiento);
});
cajaRouter.post('/:id/ingreso-extra', async (req, res) => {
    const data = movimientoSchema.parse(req.body);
    const movimiento = await crearMovimiento(String(req.params.id), 'INGRESO_EXTRA', data.monto, data.motivo);
    res.status(201).json(movimiento);
});
cajaRouter.get('/historial', async (_req, res) => {
    const cajas = await prisma.caja.findMany({
        orderBy: { fechaApertura: 'desc' },
        take: 50,
        include: { usuario: true, movimientos: true }
    });
    res.json(cajas);
});
async function crearMovimiento(cajaId, tipo, monto, motivo) {
    const caja = await prisma.caja.findUnique({ where: { id: cajaId } });
    if (!caja || caja.estado !== 'ABIERTA')
        throw new HttpError(400, 'Caja invalida o cerrada');
    return prisma.cajaMovimiento.create({ data: { cajaId, tipo, monto, motivo } });
}
async function calcularCaja(cajaId, montoInicial) {
    const [ventas, movimientos] = await Promise.all([
        prisma.venta.aggregate({
            where: { cajaId, estado: 'COMPLETADA', metodoPago: 'EFECTIVO' },
            _sum: { total: true },
            _count: true
        }),
        prisma.cajaMovimiento.findMany({ where: { cajaId } })
    ]);
    const ingresosExtra = movimientos.filter((m) => m.tipo === 'INGRESO_EXTRA').reduce((sum, m) => sum + Number(m.monto), 0);
    const retiros = movimientos.filter((m) => m.tipo === 'RETIRO').reduce((sum, m) => sum + Number(m.monto), 0);
    const ventasEfectivo = Number(ventas._sum.total ?? 0);
    return {
        montoInicial,
        ventasEfectivo,
        ticketsEfectivo: ventas._count,
        ingresosExtra,
        retiros,
        montoEsperado: montoInicial + ventasEfectivo + ingresosExtra - retiros
    };
}
