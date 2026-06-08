import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/roles.js';
export const proveedoresRouter = Router();
const proveedorSchema = z.object({
    nombre: z.string().trim().min(2).max(120),
    telefono: z.string().trim().max(60).optional().default(''),
    email: z.string().trim().email().optional().or(z.literal('')).default(''),
    direccion: z.string().trim().max(180).optional().default(''),
    notas: z.string().trim().max(500).optional().default('')
}).strict();
proveedoresRouter.use(requireAuth);
proveedoresRouter.get('/', async (req, res) => {
    const q = String(req.query.q ?? '').trim();
    const proveedores = await prisma.proveedor.findMany({
        where: { activo: true, nombre: q ? { contains: q, mode: 'insensitive' } : undefined },
        orderBy: { nombre: 'asc' },
        include: { _count: { select: { productos: true } } }
    });
    res.json(proveedores);
});
proveedoresRouter.post('/', requireRole('ADMIN', 'ENCARGADO'), async (req, res) => {
    const data = proveedorSchema.parse(req.body);
    const proveedor = await prisma.proveedor.create({ data });
    res.status(201).json(proveedor);
});
proveedoresRouter.put('/:id', requireRole('ADMIN', 'ENCARGADO'), async (req, res) => {
    const data = proveedorSchema.parse(req.body);
    const proveedor = await prisma.proveedor.update({ where: { id: String(req.params.id) }, data });
    res.json(proveedor);
});
proveedoresRouter.delete('/:id', requireRole('ADMIN', 'ENCARGADO'), async (req, res) => {
    await prisma.proveedor.update({ where: { id: String(req.params.id) }, data: { activo: false } });
    res.status(204).end();
});
