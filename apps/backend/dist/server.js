import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { authRouter } from './modules/auth/auth.routes.js';
import { gastosRouter } from './modules/gastos/gastos.routes.js';
import { dashboardRouter } from './modules/dashboard/dashboard.routes.js';
import { productosRouter } from './modules/productos/productos.routes.js';
import { ventasRouter } from './modules/ventas/ventas.routes.js';
import { stockRouter } from './modules/stock/stock.routes.js';
import { asistenteRouter } from './modules/asistente/asistente.routes.js';
import { cajaRouter } from './modules/caja/caja.routes.js';
import { reportesRouter } from './modules/reportes/reportes.routes.js';
import { proveedoresRouter } from './modules/proveedores/proveedores.routes.js';
import { usuariosRouter } from './modules/usuarios/usuarios.routes.js';
import { configuracionRouter } from './modules/configuracion/configuracion.routes.js';
import { HttpError } from './utils/http.js';
const app = express();
const port = Number(process.env.PORT ?? 4000);
const allowedOrigins = new Set((process.env.FRONTEND_URL ?? 'http://localhost:3001').split(',').map((origin) => origin.trim()));
app.use(helmet());
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
            return callback(null, true);
        }
        return callback(new HttpError(403, 'Origen no permitido'));
    },
    credentials: true
}));
app.use(express.json({ limit: '1mb' }));
app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'kiosko-backend' });
});
app.use('/api/auth', authRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/productos', productosRouter);
app.use('/api/ventas', ventasRouter);
app.use('/api/stock', stockRouter);
app.use('/api/asistente', asistenteRouter);
app.use('/api/caja', cajaRouter);
app.use('/api/reportes', reportesRouter);
app.use('/api/proveedores', proveedoresRouter);
app.use('/api/usuarios', usuariosRouter);
app.use('/api/configuracion', configuracionRouter);
app.use('/api/gastos', gastosRouter);
app.use((_req, res) => {
    res.status(404).json({ message: 'Endpoint no encontrado' });
});
app.use((error, _req, res, _next) => {
    console.error(error);
    if (error instanceof SyntaxError && 'body' in error) {
        return res.status(400).json({ message: 'JSON invalido' });
    }
    if (error instanceof ZodError) {
        return res.status(400).json({
            message: 'Datos invalidos',
            details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
        });
    }
    if (error instanceof HttpError) {
        return res.status(error.status).json({ message: error.message });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P1001') {
            return res.status(503).json({ message: 'Base de datos no disponible' });
        }
        if (error.code === 'P2002') {
            return res.status(409).json({ message: 'Ya existe un registro con esos datos' });
        }
        if (error.code === 'P2003') {
            return res.status(400).json({ message: 'Referencia invalida' });
        }
        if (error.code === 'P2025') {
            return res.status(404).json({ message: 'Registro no encontrado' });
        }
    }
    return res.status(500).json({ message: 'Error interno' });
});
// Validación de variables de entorno críticas al arranque
const requiredEnvVars = ['DATABASE_URL', 'JWT_SECRET'];
for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
        console.error(`ERROR: Variable de entorno ${envVar} no definida. Revisar el archivo .env`);
        process.exit(1);
    }
}
const server = app.listen(port, () => {
    console.log(`Kiosko backend escuchando en http://localhost:${port}`);
});
// Graceful shutdown: cierra conexiones activas antes de matar el proceso
async function shutdown(signal) {
    console.log(`\n${signal} recibido. Cerrando servidor...`);
    server.close(async () => {
        const { prisma } = await import('./prisma/client.js');
        await prisma.$disconnect();
        console.log('Servidor cerrado correctamente.');
        process.exit(0);
    });
    setTimeout(() => {
        console.error('Forzando cierre después de 10 segundos.');
        process.exit(1);
    }, 10_000);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
