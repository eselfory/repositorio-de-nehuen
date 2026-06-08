import bcrypt from 'bcryptjs';
import { prisma } from './client.js';
async function main() {
    await prisma.detalleVenta.deleteMany();
    await prisma.venta.deleteMany();
    await prisma.stockMovimiento.deleteMany();
    await prisma.cajaMovimiento.deleteMany();
    await prisma.caja.deleteMany();
    const adminRol = await prisma.rol.upsert({
        where: { nombre: 'ADMIN' },
        update: { permisos: { all: true } },
        create: {
            nombre: 'ADMIN',
            permisos: { all: true }
        }
    });
    await prisma.rol.upsert({
        where: { nombre: 'ENCARGADO' },
        update: { permisos: { productos: true, stock: true, ventas: true, caja: true, reportes: true } },
        create: {
            nombre: 'ENCARGADO',
            permisos: { productos: true, stock: true, ventas: true, caja: true, reportes: true }
        }
    });
    const cajeroRol = await prisma.rol.upsert({
        where: { nombre: 'CAJERO' },
        update: { permisos: { ventas: true, caja: true } },
        create: {
            nombre: 'CAJERO',
            permisos: { ventas: true, caja: true }
        }
    });
    const password = await bcrypt.hash('admin123', 10);
    const cajeroPassword = await bcrypt.hash('cajero123', 10);
    await prisma.usuario.upsert({
        where: { email: 'admin@kiosko.com' },
        update: {
            nombre: 'Administrador',
            password,
            rolId: adminRol.id,
            activo: true
        },
        create: {
            nombre: 'Administrador',
            email: 'admin@kiosko.com',
            password,
            rolId: adminRol.id
        }
    });
    await prisma.usuario.upsert({
        where: { email: 'cajero@kiosko.com' },
        update: {
            nombre: 'Cajero Demo',
            password: cajeroPassword,
            rolId: cajeroRol.id,
            activo: true
        },
        create: {
            nombre: 'Cajero Demo',
            email: 'cajero@kiosko.com',
            password: cajeroPassword,
            rolId: cajeroRol.id
        }
    });
    const categoriasData = [
        { nombre: 'Bebidas', icono: 'cup-soda', color: '#0f766e' },
        { nombre: 'Golosinas', icono: 'candy', color: '#ec4899' },
        { nombre: 'Cigarrillos', icono: 'cigarette', color: '#6b7280' },
        { nombre: 'Lacteos', icono: 'milk', color: '#f59e0b' },
        { nombre: 'Panificados', icono: 'bread-slice', color: '#d97706' },
        { nombre: 'Snacks', icono: 'package', color: '#8b5cf6' },
        { nombre: 'Limpieza', icono: 'sparkles', color: '#10b981' },
        { nombre: 'Otros', icono: 'grid', color: '#6b7280' }
    ];
    const categorias = {};
    for (const cat of categoriasData) {
        const result = await prisma.categoria.upsert({
            where: { nombre: cat.nombre },
            update: { icono: cat.icono, color: cat.color, activo: true },
            create: cat
        });
        categorias[cat.nombre] = result.id;
    }
    const productosDemo = [
        { nombre: 'Gaseosa cola 500ml', codigoBarras: '7790001000011', categoriaId: categorias['Bebidas'], precioCompra: 700, precioVenta: 1200, stockActual: 24, stockMinimo: 8 },
        { nombre: 'Agua mineral 500ml', codigoBarras: '7790001000022', categoriaId: categorias['Bebidas'], precioCompra: 300, precioVenta: 600, stockActual: 36, stockMinimo: 12 },
        { nombre: 'Jugo de naranja 1L', codigoBarras: '7790001000033', categoriaId: categorias['Bebidas'], precioCompra: 900, precioVenta: 1600, stockActual: 6, stockMinimo: 6 },
        { nombre: 'Alfajor triple chocolate', codigoBarras: '7790002000011', categoriaId: categorias['Golosinas'], precioCompra: 450, precioVenta: 850, stockActual: 3, stockMinimo: 10 },
        { nombre: 'Chicle menta pack x5', codigoBarras: '7790002000022', categoriaId: categorias['Golosinas'], precioCompra: 250, precioVenta: 500, stockActual: 20, stockMinimo: 8 },
        { nombre: 'Papas fritas clasicas', codigoBarras: '7790005000011', categoriaId: categorias['Snacks'], precioCompra: 600, precioVenta: 1100, stockActual: 15, stockMinimo: 6 },
        { nombre: 'Marizono paquete', codigoBarras: '7790005000022', categoriaId: categorias['Snacks'], precioCompra: 400, precioVenta: 750, stockActual: 10, stockMinimo: 6 },
        { nombre: 'Leche entera 1L', codigoBarras: '7790003000011', categoriaId: categorias['Lacteos'], precioCompra: 800, precioVenta: 1300, stockActual: 12, stockMinimo: 6 },
        { nombre: 'Facturas x6', codigoBarras: '7790004000011', categoriaId: categorias['Panificados'], precioCompra: 1000, precioVenta: 1800, stockActual: 8, stockMinimo: 4 },
        { nombre: 'Cigarrillos rubios x20', codigoBarras: '7790006000011', categoriaId: categorias['Cigarrillos'], precioCompra: 1800, precioVenta: 3200, stockActual: 20, stockMinimo: 10 }
    ];
    for (const producto of productosDemo) {
        await prisma.producto.upsert({
            where: { codigoBarras: producto.codigoBarras },
            update: { ...producto, activo: true },
            create: producto
        });
    }
    await prisma.configuracion.upsert({
        where: { clave: 'negocioNombre' },
        update: {},
        create: { clave: 'negocioNombre', valor: 'Kiosco El Sol' }
    });
    await prisma.configuracion.upsert({
        where: { clave: 'moneda' },
        update: {},
        create: { clave: 'moneda', valor: 'ARS' }
    });
}
main()
    .then(async () => {
    await prisma.$disconnect();
})
    .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
});
