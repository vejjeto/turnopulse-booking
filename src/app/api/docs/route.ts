import { getRequestId } from "@/lib/logger";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const DOCS_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>TurnoPulse Booking · API Reference</title>
  <style>
    body { font-family: ui-sans-serif, system-ui, sans-serif; background: #09090b; color: #f4f4f5; margin: 0; padding: 2rem; line-height: 1.6; }
    main { max-width: 860px; margin: 0 auto; }
    h1 { font-size: 1.75rem; margin-bottom: 0.25rem; }
    .muted { color: #a1a1aa; font-size: 0.9rem; }
    .card { border: 1px solid #27272a; background: #18181b; border-radius: 12px; padding: 1rem 1.25rem; margin-top: 1rem; }
    .method { display: inline-block; font-family: ui-monospace, monospace; font-size: 0.75rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 6px; margin-right: 0.5rem; }
    .get { background: #1e3a8a; color: #bfdbfe; }
    .post { background: #064e3b; color: #a7f3d0; }
    .patch { background: #78350f; color: #fde68a; }
    code { font-family: ui-monospace, monospace; color: #e4e4e7; }
    a { color: #818cf8; }
  </style>
</head>
<body>
  <main>
    <h1>TurnoPulse Booking API v2.0</h1>
    <p class="muted">Multi-Staff Appointment Booking &amp; Anti-No-Show WhatsApp Reminder SaaS. Machine-readable spec: <a href="/api/openapi.json">/api/openapi.json</a></p>
    <div class="card"><span class="method get">GET</span><code>/api/business/{slug}</code><div class="muted">Business profile, active services (integer cents), and staff working hours.</div></div>
    <div class="card"><span class="method get">GET</span><code>/api/slots?slug=&amp;staffId=&amp;serviceId=&amp;date=YYYY-MM-DD</code><div class="muted">Computes non-overlapping time slots for a staff member and service duration.</div></div>
    <div class="card"><span class="method get">GET</span><code>/api/appointments?slug=&amp;staffId=&amp;status=&amp;date=</code><div class="muted">Lists enriched appointments ordered chronologically.</div></div>
    <div class="card"><span class="method post">POST</span><code>/api/appointments</code><div class="muted">Atomic booking inside BEGIN IMMEDIATE TRANSACTION. Returns 409 RFC 7807 on overlap.</div></div>
    <div class="card"><span class="method patch">PATCH</span><code>/api/appointments/{id}</code><div class="muted">State transitions (confirmed, completed, no_show, cancelled), deposit updates, reminder timestamp.</div></div>
    <div class="card"><span class="method get">GET</span><code>/api/appointments/{id}/ics</code><div class="muted">Downloads RFC 5545 text/calendar .ics invite.</div></div>
    <div class="card"><span class="method get">GET</span><code>/api/analytics?slug=barberia-nova</code><div class="muted">Occupancy %, projected revenue cents, deposits collected, no-show rate, daily series.</div></div>
    <div class="card"><span class="method get">GET</span><code>/api/health</code> · <code>/api/ready</code> · <code>/api/metrics</code><div class="muted">Liveness, SQLite readiness, and Prometheus metrics gauges.</div></div>
  </main>
</body>
</html>`;

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  return new NextResponse(DOCS_HTML, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "x-request-id": requestId,
    },
  });
}
