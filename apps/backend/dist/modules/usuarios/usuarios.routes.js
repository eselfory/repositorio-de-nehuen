import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/roles.js';
export const usuariosRouter = Router();
const usuarioSchema = z.object({
    nombre: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(160),
    password: z.string().min(6).max(120).optional(),
    rolId: z.string().min(1),
    activo: z.coerce.boolean().default(true)
}).strict();
usuariosRouter.use(requireAuth, requireRole('ADMIN'));
usuariosRouter.get('/', async (_req, res) => {
    const usuarios = await prisma.usuario.findMany({
        orderBy: { nombre: 'asc' },
        include: { rol: true },
        omit: { password: true }
    });
    res.json(usuarios);
});
usuariosRouter.post('/', async (req, res) => {
    const data = usuarioSchema.required({ password: true }).parse(req.body);
    const password = await bcrypt.hash(data.password, 10);
    const usuario = await prisma.usuario.create({
        data: { ...data, password },
        include: { rol: true },
        omit: { password: true }
    });
    res.status(201).json(usuario);
});
usuariosRouter.put('/:id', async (req, res) => {
    const data = usuarioSchema.parse(req.body);
    const password = data.password ? await bcrypt.hash(data.password, 10) : undefined;
    const usuario = await prisma.usuario.update({
        where: { id: String(req.params.id) },
        data: { ...data, password },
        include: { rol: true },
        omit: { password: true }
    });
    res.json(usuario);
});
usuariosRouter.get('/roles', async (_req, res) => {
    const roles = await prisma.rol.findMany({ orderBy: { nombre: 'asc' } });
    res.json(roles);
});
usuariosRouter.get('/auditoria', async (_req, res) => {
    const auditoria = await prisma.auditoria.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { usuario: { omit: { password: true } } }
    });
    res.json(auditoria);
});
