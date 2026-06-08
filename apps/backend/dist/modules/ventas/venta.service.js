import { prisma } from '../../prisma/client.js';
import { HttpError } from '../../utils/http.js';
export const METODOS_PAGO = ['EFECTIVO', 'DEBITO', 'CREDITO', 'TRANSFERENCIA', 'MIXTO'];
export async function crearVenta(input) {
    return prisma.$transaction(async (tx) => {
        const lineas = normalizarItems(input.items);
        const ids = lineas.map((item) => item.productoId);
        const productos = await tx.producto.findMany({
            where: { id: { in: ids }, activo: true }
        });
        const porId = new Map(productos.map((producto) => [producto.id, producto]));
        if (productos.length !== ids.length) {
            throw new HttpError(400, 'Hay productos invalidos o inactivos en la venta');
        }
        const detalles = [];
        let subtotal = 0;
        for (const item of lineas) {
            const producto = porId.get(item.productoId);
            if (!producto)
                throw new HttpError(400, 'Producto invalido');
            const precioUnit = Number(producto.precioVenta);
            const itemDescuento = Number(item.descuento ?? 0);
            const bruto = precioUnit * item.cantidad;
            if (itemDescuento > bruto) {
                throw new HttpError(400, `El descuento supera el total de ${producto.nombre}`);
            }
            const decrement = await tx.producto.updateMany({
                where: {
                    id: producto.id,
                    activo: true,
                    stockActual: { gte: item.cantidad }
                },
                data: { stockActual: { decrement: item.cantidad } }
            });
            if (decrement.count !== 1) {
                throw new HttpError(409, `Stock insuficiente para ${producto.nombre}`);
            }
            const productoActualizado = await tx.producto.findUniqueOrThrow({ where: { id: producto.id } });
            const itemSubtotal = bruto - itemDescuento;
            subtotal += itemSubtotal;
            await tx.stockMovimiento.create({
                data: {
                    productoId: producto.id,
                    tipo: 'VENTA',
                    cantidad: item.cantidad,
                    stockAntes: productoActualizado.stockActual + item.cantidad,
                    stockDespues: productoActualizado.stockActual,
                    usuarioId: input.usuarioId,
                    motivo: 'Venta'
                }
            });
            detalles.push({
                producto: { connect: { id: producto.id } },
                cantidad: item.cantidad,
                precioUnit,
                descuento: itemDescuento,
                subtotal: itemSubtotal
            });
        }
        const descuento = Number(input.descuento ?? 0);
        if (descuento > subtotal) {
            throw new HttpError(400, 'El descuento no puede superar el subtotal');
        }
        const total = subtotal - descuento;
        const cajaAbierta = await tx.caja.findFirst({
            where: { estado: 'ABIERTA' },
            orderBy: { fechaApertura: 'desc' }
        });
        return tx.venta.create({
            data: {
                usuarioId: input.usuarioId,
                cajaId: cajaAbierta?.id,
                subtotal,
                descuento,
                total,
                metodoPago: input.metodoPago,
                notas: input.notas,
                detalles: { create: detalles }
            },
            include: { detalles: { include: { producto: true } } }
        });
    });
}
export async function registrarIngresoStock(input) {
    return prisma.$transaction(async (tx) => {
        const producto = await tx.producto.findFirst({
            where: { id: input.productoId, activo: true }
        });
        if (!producto) {
            throw new HttpError(400, 'Producto invalido o inactivo');
        }
        const actualizado = await tx.producto.update({
            where: { id: producto.id },
            data: { stockActual: { increment: input.cantidad } }
        });
        await tx.stockMovimiento.create({
            data: {
                productoId: producto.id,
                tipo: 'INGRESO',
                cantidad: input.cantidad,
                stockAntes: producto.stockActual,
                stockDespues: actualizado.stockActual,
                usuarioId: input.usuarioId,
                motivo: input.motivo ?? 'Ingreso'
            }
        });
        return actualizado;
    });
}
export async function actualizarPrecioVenta(input) {
    const producto = await prisma.producto.findFirst({
        where: { id: input.productoId, activo: true }
    });
    if (!producto) {
        throw new HttpError(400, 'Producto invalido o inactivo');
    }
    return prisma.producto.update({
        where: { id: producto.id },
        data: { precioVenta: input.precioVenta }
    });
}
function normalizarItems(items) {
    const map = new Map();
    for (const item of items) {
        const actual = map.get(item.productoId);
        if (!actual) {
            map.set(item.productoId, { ...item, descuento: item.descuento ?? 0 });
            continue;
        }
        actual.cantidad += item.cantidad;
        actual.descuento = Number(actual.descuento ?? 0) + Number(item.descuento ?? 0);
    }
    return Array.from(map.values());
}
