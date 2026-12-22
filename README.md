# TurnoPulse Booking

[![CI](https://github.com/vejjeto/turnopulse-booking/actions/workflows/ci.yml/badge.svg)](https://github.com/vejjeto/turnopulse-booking/actions/workflows/ci.yml)

![Vista previa de TurnoPulse Booking en modo oscuro](./docs/preview.png)

**TurnoPulse Booking** es un Micro-SaaS comercial de reservas multi-profesional y reducción de ausentismo (*anti-no-show*) por WhatsApp diseñado para barberías, clínicas, spas y coaches.

Permite publicar un enlace móvil de reserva en 3 pasos sin fricción ni registro (`/b/barberia-nova`), garantiza **cero doble-reservas** mediante bloqueo transaccional e índice único parcial en SQLite, calcula montos en **centavos enteros** sin errores de punto flotante, genera invitaciones estándar RFC 5545 (`.ics`) y dispara recordatorios personalizados por WhatsApp (`wa.me`) en un clic.

---

## Arquitectura

```mermaid
flowchart LR
    Client["Cliente Móvil (/b/slug)"] -->|POST /api/appointments| API["Next.js 15 Route Handlers\n(Zod + Rate Limiter + RFC 7807)"]
    Admin["Panel Admin (/ & /demo)"] -->|GET/PATCH /api/appointments\nGET /api/analytics| API
    API --> Core["Dominio Puro (src/core)\nSlots · Booking Atómico · ICS · WhatsApp"]
    Core -->|BEGIN IMMEDIATE TRANSACTION\nPartial Unique Index| DB[("SQLite WAL\nnode:sqlite + Drizzle")]
    API --> Obs["Observabilidad\n/api/health · /api/ready · /api/metrics\n/api/openapi.json · /api/docs"]
```

---

## Decisiones de Arquitectura (ADRs)

### ADR-01: Bloqueo Atómico Anti-Doble-Reserva con `BEGIN IMMEDIATE` + Índice Único Parcial
- **Decisión**: Toda creación de cita se ejecuta dentro de `BEGIN IMMEDIATE TRANSACTION` verificando solapamiento de intervalos (`start_iso < end AND end_iso > start`) respaldado por `CREATE UNIQUE INDEX idx_unique_active_slot ON appointments(staff_id, start_iso) WHERE status IN ('pending', 'confirmed', 'completed')`.
- **Motivo**: Dos solicitudes concurrentes sobre el mismo profesional y horario no pueden reservarse simultáneamente; la segunda recibe `409 Conflict` en formato RFC 7807. Al cancelar o marcar *no-show*, el índice parcial libera el espacio de inmediato para re-reserva.

### ADR-02: SQLite Embebido (`node:sqlite` + WAL) con Cero Flotantes en Finanzas
- **Decisión**: Usar `DatabaseSync` nativo de Node.js en modo WAL (`busy_timeout=5000`, `foreign_keys=ON`) con `drizzle-orm/sqlite-proxy` y almacenar precios y anticipos exclusivamente como `INTEGER` (`price_cents`, `deposit_cents`, `deposit_paid_cents`). Fail-fast si se configura una URL `postgres://`.
- **Motivo**: Cero servicios externos obligatorios para desplegar en un solo contenedor o VM, latencia sub-milisegundo en lecturas y aritmética exacta de ingresos y anticipos.

### ADR-03: Flujo Público Sin Login Wall + Recordatorios `wa.me` + Estándar `.ics`
- **Decisión**: Priorizar conversión móvil mediante reserva en 3 pasos sin crear cuenta, entregando inmediatamente un archivo `text/calendar` (RFC 5545) y un enlace directo `wa.me` con el estado del anticipo.
- **Motivo**: Eliminar el registro incrementa la tasa de reserva en comercios locales y evita depender de plantillas pagas de WhatsApp Business API en etapas tempranas.

---

## Inicio Rápido (3 Pasos)

```bash
# 1. Instalar dependencias
pnpm install

# 2. Aplicar esquema SQLite y sembrar demo idempotente (barberia-nova)
pnpm db:migrate && pnpm db:seed

# 3. Iniciar servidor en http://localhost:3011
pnpm dev
```

- **Panel Admin (Demo instantánea)**: `http://localhost:3011/` y `http://localhost:3011/demo`
- **Enlace Público Móvil**: `http://localhost:3011/b/barberia-nova`
- **Documentación API**: `http://localhost:3011/api/docs` y `http://localhost:3011/api/openapi.json`

---

## Observabilidad y Operación

| Endpoint | Propósito |
| --- | --- |
| `GET /api/health` | Liveness probe (uptime, `x-request-id`) |
| `GET /api/ready` | Readiness probe verificando SQLite WAL operativo |
| `GET /api/metrics` | Métricas Prometheus (`turnopulse_db_ready`, `turnopulse_appointments_total`, `turnopulse_confirmed_total`, `turnopulse_noshow_total`) |
| `GET /api/openapi.json` | Especificación OpenAPI 3.1.0 |
| `GET /api/docs` | Referencia interactiva HTML sin scripts externos |

Todos los logs estructurados utilizan `pino` con redacción de credenciales y correlación por `x-request-id`. Todos los errores de API siguen **RFC 7807** (`application/problem+json`).

---

## Trade-offs Honestos: Escala de 100 → 100,000 Negocios

| Dimensión | Hoy (100 negocios / 1 instancia) | Al escalar a 100,000 negocios |
| --- | --- | --- |
| **Base de datos** | SQLite WAL local en volumen persistente (lecturas <1ms, escritor único serializado) | Migrar a PostgreSQL con `EXCLUDE USING gist` sobre `tstzrange` por `(staff_id)` o particionado SQLite por tenant (Turso/LiteFS). |
| **Rate Limiting** | `InMemoryRateLimiter` por IP con poda periódica | Mover a Redis / Upstash con ventana deslizante distribuida entre réplicas. |
| **Recordatorios WhatsApp** | Enlaces `wa.me` en 1 clic sin costo por mensaje | Integrar cola asíncrona (BullMQ/Inngest) + WhatsApp Cloud API oficial para envíos automáticos T-24h y T-2h. |
| **Zonas Horarias** | Slots normalizados en UTC para consistencia determinista | Evaluar reglas IANA por negocio (`Intl.DateTimeFormat` + DST-safe scheduling) para sedes multi-país. |
| **Pagos de Anticipo** | Registro manual/instantáneo en centavos | Conectar Checkout Sessions de Stripe/MercadoPago con webhook idempotente para confirmación automática. |
