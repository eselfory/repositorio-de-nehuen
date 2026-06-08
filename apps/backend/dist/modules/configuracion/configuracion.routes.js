import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/roles.js';
export const configuracionRouter = Router();
const configuracionSchema = z.object({
    negocioNombre: z.string().trim().min(2).max(120).default('Mi kiosco'),
    moneda: z.string().trim().min(2).max(10).default('ARS'),
    scannerModo: z.enum(['TECLADO_USB', 'CAMARA', 'NINGUNO']).default('TECLADO_USB'),
    scannerSufijoEnter: z.coerce.boolean().default(true),
    impresoraTickets: z.string().trim().max(120).optional().default(''),
    puntoVenta: z.string().trim().max(80).optional().default('')
}).strict();
configuracionRouter.use(requireAuth);
configuracionRouter.get('/', async (_req, res) => {
    const configuraciones = await prisma.configuracion.findMany();
    const data = Object.fromEntries(configuraciones.map((item) => [item.clave, item.valor]));
    res.json(data);
});
configuracionRouter.put('/setup', requireRole('ADMIN', 'ENCARGADO'), async (req, res) => {
    const data = configuracionSchema.parse(req.body);
    await prisma.$transaction(Object.entries(data).map(([clave, valor]) => prisma.configuracion.upsert({
        where: { clave },
        update: { valor },
        create: { clave, valor }
    })));
    res.json({ ok: true, configuracion: data });
});
configuracionRouter.post('/scanner/test', async (req, res) => {
    const codigo = z.object({ codigo: z.string().trim().min(1).max(120) }).strict().parse(req.body).codigo;
    const producto = await prisma.producto.findUnique({
        where: { codigoBarras: codigo },
        include: { categoria: true }
    });
    res.json({ ok: true, codigo, producto });
});
