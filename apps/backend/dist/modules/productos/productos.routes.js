import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../prisma/client.js';
import { requireAuth } from '../../middleware/auth.js';
import { requireRole } from '../../middleware/roles.js';
import { audit } from '../../middleware/audit.js';
import { HttpError } from '../../utils/http.js';
export const productosRouter = Router();
const productoSchema = z.object({
    nombre: z.string().trim().min(2).max(120),
    descripcion: z.string().trim().max(500).optional(),
    codigoBarras: z.string().trim().max(80).optional().transform((value) => value || null),
    categoriaId: z.string().trim().min(1),
    proveedorId: z.string().trim().optional().transform((value) => value || null),
    precioCompra: z.coerce.number().positive().max(999999999),
    precioVenta: z.coerce.number().positive().max(999999999),
    stockActual: z.coerce.number().int().min(0).max(999999999).default(0),
    stockMinimo: z.coerce.number().int().min(0).max(999999999).default(5),
    fechaVencimiento: z.string().trim().nullable().optional().transform((value) => value || null)
}).strict();
productosRouter.use(requireAuth);
productosRouter.get('/', async (req, res) => {
    const q = String(req.query.q ?? '');
    const productos = await prisma.producto.findMany({
        where: {
            activo: true,
            OR: q
                ? [
                    { nombre: { contains: q, mode: 'insensitive' } },
                    { codigoBarras: { contains: q, mode: 'insensitive' } }
                ]
                : undefined
        },
        include: { categoria: true, proveedor: true },
        orderBy: { nombre: 'asc' },
        take: 80
    });
    res.json(productos);
});
productosRouter.get('/categorias', async (_req, res) => {
    const categorias = await prisma.categoria.findMany({
        where: { activo: true },
        orderBy: { nombre: 'asc' }
    });
    res.json(categorias);
});
productosRouter.post('/', requireRole('ADMIN', 'ENCARGADO'), audit('productos', 'crear'), async (req, res) => {
    const data = productoSchema.parse(req.body);
    const categoria = await prisma.categoria.findUnique({ where: { id: data.categoriaId } });
    if (!categoria || !categoria.activo) {
        throw new HttpError(400, 'Categoria invalida');
    }
    const fechaVencimiento = data.fechaVencimiento ? new Date(data.fechaVencimiento) : null;
    if (fechaVencimiento && Number.isNaN(fechaVencimiento.getTime())) {
        throw new HttpError(400, 'Fecha de vencimiento invalida');
    }
    const producto = await prisma.producto.create({
        data: {
            nombre: data.nombre,
            descripcion: data.descripcion,
            codigoBarras: data.codigoBarras,
            categoriaId: data.categoriaId,
            proveedorId: data.proveedorId,
            precioCompra: data.precioCompra,
            precioVenta: data.precioVenta,
            stockActual: data.stockActual,
            stockMinimo: data.stockMinimo,
            fechaVencimiento
        }
    });
    res.status(201).json(producto);
});
productosRouter.get('/stock-bajo', async (_req, res) => {
    const productos = await prisma.$queryRaw `
    SELECT p.id, p.nombre, p."stockActual", p."stockMinimo", p."codigoBarras",
           p."precioCompra", p."precioVenta", p."categoriaId", p.activo,
           c.nombre AS "categoriaNombre"
    FROM "Producto" p
    LEFT JOIN "Categoria" c ON c.id = p."categoriaId"
    WHERE p.activo = true AND p."stockActual" <= p."stockMinimo"
    ORDER BY p."stockActual" ASC
    LIMIT 20
  `;
    res.json(productos);
});
productosRouter.get('/codigo/:codigo', async (req, res) => {
    const producto = await prisma.producto.findUnique({
        where: { codigoBarras: String(req.params.codigo) },
        include: { categoria: true }
    });
    if (!producto)
        return res.status(404).json({ message: 'Producto no encontrado' });
    res.json(producto);
});
productosRouter.put('/:id', requireRole('ADMIN', 'ENCARGADO'), audit('productos', 'editar'), async (req, res) => {
    const data = productoSchema.parse(req.body);
    const categoria = await prisma.categoria.findUnique({ where: { id: data.categoriaId } });
    if (!categoria || !categoria.activo) {
        throw new HttpError(400, 'Categoria invalida');
    }
    const fechaVencimiento = data.fechaVencimiento ? new Date(data.fechaVencimiento) : null;
    if (fechaVencimiento && Number.isNaN(fechaVencimiento.getTime())) {
        throw new HttpError(400, 'Fecha de vencimiento invalida');
    }
    const producto = await prisma.producto.update({
        where: { id: String(req.params.id) },
        data: {
            nombre: data.nombre,
            descripcion: data.descripcion,
            codigoBarras: data.codigoBarras,
            categoriaId: data.categoriaId,
            proveedorId: data.proveedorId,
            precioCompra: data.precioCompra,
            precioVenta: data.precioVenta,
            stockActual: data.stockActual,
            stockMinimo: data.stockMinimo,
            fechaVencimiento
        },
        include: { categoria: true, proveedor: true }
    });
    res.json(producto);
});
productosRouter.delete('/:id', requireRole('ADMIN', 'ENCARGADO'), audit('productos', 'eliminar'), async (req, res) => {
    await prisma.producto.update({
        where: { id: String(req.params.id) },
        data: { activo: false }
    });
    res.status(204).end();
});
