# Catálogo de talento con cotización

Web para una agencia: catálogo de modelos y edecanes, servicios y cotización por
WhatsApp o correo. Todo el contenido se cambia desde `tudominio.com/admin`, sin
programar.

- **Publicar en Hostinger:** [DEPLOY_HOSTINGER.md](DEPLOY_HOSTINGER.md)
- **Usar el panel `/admin`:** [MANUAL_ADMIN.md](MANUAL_ADMIN.md)
- **Arquitectura y convenciones (programadores):** [CLAUDE.md](CLAUDE.md)
- **Contrato de la API:** [docs/api.md](docs/api.md)

## Para quien programe

React, Vite y Tailwind; API en PHP sin Composer; MariaDB o MySQL. Requisitos:
Node 24, PHP 8.2+ y MariaDB.

```bash
npm ci
cp public/api/config.example.php public/api/config.php   # ajusta los datos
npm run db     # MariaDB local en 127.0.0.1:3307 (datos en .local/)
npm run api    # API en localhost:8000
npm run dev    # web en localhost:5173
npm test
npm run build
```

Si `php` no está en el PATH, define `PHP_BIN`. Contrato de la API en
`docs/api.md`.
