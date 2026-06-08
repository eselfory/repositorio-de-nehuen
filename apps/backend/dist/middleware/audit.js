import { prisma } from '../prisma/client.js';
export function audit(modulo, accion) {
    return async (req, _res, next) => {
        try {
            if (req.user) {
                await prisma.auditoria.create({
                    data: {
                        usuarioId: req.user.id,
                        modulo,
                        accion,
                        ip: req.ip,
                        detalle: { method: req.method, path: req.path }
                    }
                });
            }
        }
        catch (error) {
            console.warn('No se pudo registrar auditoria', error);
        }
        next();
    };
}
