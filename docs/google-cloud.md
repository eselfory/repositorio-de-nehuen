# Google Cloud para Kiosko App

Esta guia separa dos usos distintos:

- Vertex AI: proveedor de IA para el Asistente del Kiosco.
- OS Config: mantenimiento de servidores Linux/Windows en Google Cloud cuando el sistema se despliega en Compute Engine.

## Asistente IA con Vertex AI

El backend puede usar Gemini Flash por dos caminos:

- `AI_PROVIDER="gemini"`: usa `GEMINI_API_KEY`. Es el modo simple para desarrollo local.
- `AI_PROVIDER="vertex"`: usa Vertex AI con credenciales de Google Cloud. Es el modo recomendado para produccion.

Variables necesarias en `apps/backend/.env`:

```env
AI_PROVIDER="vertex"
GOOGLE_CLOUD_PROJECT="tu-proyecto-google-cloud"
VERTEX_AI_LOCATION="us-central1"
VERTEX_AI_MODEL="gemini-2.5-flash"
```

Para que funcione en una PC de desarrollo:

```bash
gcloud auth application-default login
gcloud config set project tu-proyecto-google-cloud
```

Para que funcione en un servidor:

- Activar Vertex AI API en el proyecto.
- Ejecutar el backend con una service account.
- Darle permisos de Vertex AI User a esa service account.
- No guardar credenciales dentro del repositorio.

Si Vertex AI falla o no esta configurado, el sistema intenta `GEMINI_API_KEY`. Si tampoco hay key real, usa el fallback integrado para responder consultas basicas.

## OS Config

OS Config no se usa dentro del chat ni dentro del POS local. Sirve cuando el sistema corre en maquinas virtuales de Google Cloud.

Usos recomendados:

- Ver inventario de paquetes instalados en las VMs.
- Aplicar parches de seguridad.
- Revisar vulnerabilidades del sistema operativo.
- Auditar configuraciones del servidor.
- Mantener backend, base de datos y proxy actualizados.

Flujo recomendado para produccion:

1. Desplegar backend/frontend en Compute Engine o en un servicio administrado.
2. Activar OS Config API si se usan VMs.
3. Instalar/activar el agente de OS Config en las VMs.
4. Programar patch jobs fuera del horario comercial.
5. Revisar reportes de vulnerabilidad antes de vender instalaciones a clientes.

Para una instalacion local con Docker en la PC del kiosquero, OS Config no es necesario.
