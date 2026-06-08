import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { rateLimit } from '../../middleware/rateLimit.js';
export const authRouter = Router();
const loginSchema = z.object({
    email: z.string().trim().email().max(160),
    password: z.string().min(1).max(200)
}).strict();
authRouter.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }), async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const usuario = await prisma.usuario.findUnique({ where: { email }, include: { rol: true } });
    if (!usuario || !usuario.activo) {
        return res.status(401).json({ message: 'Credenciales invalidas' });
    }
    const ok = await bcrypt.compare(password, usuario.password);
    if (!ok) {
        return res.status(401).json({ message: 'Credenciales invalidas' });
    }
    const expiresIn = (process.env.JWT_EXPIRES_IN ?? '7d');
    const token = jwt.sign({ userId: usuario.id }, getJwtSecret(), { expiresIn });
    return res.json({
        token,
        usuario: {
            id: usuario.id,
            nombre: usuario.nombre,
            email: usuario.email,
            rol: usuario.rol.nombre,
            permisos: usuario.rol.permisos
        }
    });
});
authRouter.get('/me', requireAuth, (req, res) => {
    res.json({ usuario: req.user });
});
function getJwtSecret() {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET no configurado');
    }
    return process.env.JWT_SECRET;
}
