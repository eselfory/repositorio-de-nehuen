import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
export const gastosRouter = Router();
const CATEGORIAS_GASTO = ['MERCADERIA', 'SERVICIOS', 'SUELDOS', 'ALQUILER', 'IMPUESTOS', 'ENVIOS', 'OTROS'];
const gastoSchema = z.object({
    descripcion: z.string().trim().min(2).max(200),
    monto: z.coerce.number().positive().max(999999999),
    categoria: z.enum(CATEGORIAS_GASTO).default('OTROS')
}).strict();
gastosRouter.use(requireAuth);
gastosRouter.get('/', async (req, res) => {
    const desde = req.query.desde ? new Date(String(req.query.desde)) : startOfDay(new Date());
    const hasta = req.query.hasta ? new Date(String(req.query.hasta)) : new Date();
    const [gastos, totales] = await Promise.all([
        prisma.gasto.findMany({
            where: { createdAt: { gte: desde, lte: hasta } },
            include: { usuario: { omit: { password: true } } },
            orderBy: { createdAt: 'desc' },
            take: 100
        }),
        prisma.gasto.aggregate({
            where: { createdAt: { gte: desde, lte: hasta } },
            _sum: { monto: true },
            _count: true
        })
    ]);
    res.json({
        gastos,
        total: Number(totales._sum.monto ?? 0),
        cantidad: totales._count,
        categorias: CATEGORIAS_GASTO
    });
});
gastosRouter.post('/', async (req, res) => {
    if (!req.user)
        return res.status(401).json({ message: 'Usuario requerido' });
    const data = gastoSchema.parse(req.body);
    const cajaAbierta = await prisma.caja.findFirst({
        where: { estado: 'ABIERTA' },
        orderBy: { fechaApertura: 'desc' }
    });
    const gasto = await prisma.gasto.create({
        data: {
            descripcion: data.descripcion,
            monto: data.monto,
            categoria: data.categoria,
            usuarioId: req.user.id,
            cajaId: cajaAbierta?.id ?? null
        }
    });
    res.status(201).json(gasto);
});
gastosRouter.delete('/:id', async (req, res) => {
    if (!req.user)
        return res.status(401).json({ message: 'Usuario requerido' });
    await prisma.gasto.delete({ where: { id: String(req.params.id) } });
    res.status(204).end();
});
function startOfDay(date) {
    const d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}
