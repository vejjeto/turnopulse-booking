import { expect, test } from "@playwright/test";

test("admin demo dashboard loads KPIs, agenda, and filters", async ({
  page,
}) => {
  await page.goto("/demo");
  await expect(page.getByText("Barbería Nova Studio")).toBeVisible();
  await expect(page.getByText("Agenda Multi-Staff")).toBeVisible();
  await expect(page.getByText("Carlos Mendoza")).toBeVisible();
});

test("public mobile booking flow completes in 3 steps", async ({ page }) => {
  await page.goto("/b/barberia-nova");
  await expect(page.getByText("1. Elige tu servicio")).toBeVisible();

  await page.getByRole("button", { name: /Continuar a Horarios/i }).click();
  await expect(page.getByText("2. Profesional y Horario")).toBeVisible();

  // Pick a future day (index 4 or 5) to ensure open slots exist
  const dateButtons = page.locator("section button").filter({ hasText: /\d/ });
  await dateButtons.nth(4).click();

  const availableSlot = page
    .locator("button:not([disabled])")
    .filter({ hasText: /^\d{2}:\d{2}$/ })
    .first();
  await expect(availableSlot).toBeVisible();
  await availableSlot.click();

  await page.getByRole("button", { name: /Continuar a tus Datos/i }).click();
  await expect(page.getByText("3. Confirma tu Reserva")).toBeVisible();

  await page.getByPlaceholder("Ej. Diego Morales").fill("Playwright Smoke");
  await page.getByPlaceholder("+525512345678").fill("+525512349999");
  await page.getByRole("button", { name: /Reservar Cita Ahora/i }).click();

  await expect(page.getByText("¡Tu cita está reservada!")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Descargar \.ics/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Confirmar por WhatsApp/i }),
  ).toBeVisible();
});
