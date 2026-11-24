import { describe, expect, it } from 'vitest';
import type { PrintableTicket } from '../devices/printer';
import { ticketImageRows, wrapImageText } from './ticketImage';

const ticket: PrintableTicket = {
  storeName: 'Abarrotes La Esquina',
  storeFooter: '¡Gracias por su compra!',
  number: 12,
  dateIso: '2026-01-01T10:00:00Z',
  lines: [
    { name: 'Arroz', detail: '1 × $32.00', importeCents: 3200, discountCents: 200 },
  ],
  subtotalCents: 3200,
  discountCents: 200,
  totalCents: 3000,
  paymentsLabel: 'Efectivo $30.00',
  receivedCents: 5000,
  changeCents: 2000,
};

const linesOf = (rows: ReturnType<typeof ticketImageRows>) =>
  rows.filter((row) => row.kind === 'line').map((row) => (row.kind === 'line' ? row : null));

describe('imagen del ticket (F-302)', () => {
  it('arma las filas en el mismo orden que la impresión', () => {
    const rows = linesOf(ticketImageRows(ticket, 80));
    const texts = rows.map((row) => row!.text);
    expect(texts[0]).toBe('Abarrotes La Esquina');
    expect(texts[1]).toBe('Ticket #12');
    expect(texts).toContain('Arroz');
    expect(texts).toContain('Subtotal');
    expect(texts).toContain('TOTAL');
    expect(texts.at(-1)).toBe('¡Gracias por su compra!');
    expect(rows.find((row) => row!.text === 'TOTAL')!.right).toBe('$30.00');
    expect(ticketImageRows(ticket, 80).filter((row) => row.kind === 'separator')).toHaveLength(3);
  });

  it('incluye descuentos de renglón y total', () => {
    const rows = linesOf(ticketImageRows(ticket, 80));
    expect(rows.some((row) => row!.text === 'Descuento' && row!.right === '−$2.00')).toBe(true);
  });

  it('usa Venta sin conexión cuando la venta está pendiente', () => {
    const rows = linesOf(ticketImageRows({ ...ticket, pending: true }, 80));
    expect(rows.some((row) => row!.text === 'Venta sin conexión')).toBe(true);
    expect(rows.some((row) => row!.text === 'Ticket #12')).toBe(false);
  });

  it('omite pie, pago y descuentos cuando no hay datos', () => {
    const rows = linesOf(
      ticketImageRows(
        {
          ...ticket,
          storeFooter: null,
          paymentsLabel: undefined,
          discountCents: 0,
          lines: [{ name: 'Arroz', detail: '1 × $32.00', importeCents: 3200 }],
        },
        58,
      ),
    );
    const texts = rows.map((row) => row!.text);
    expect(texts).not.toContain('null');
    expect(texts).not.toContain('undefined');
    expect(texts).not.toContain('Descuento');
    expect(texts.at(-1)).toBe('¡Gracias por su compra!');
  });

  it('ajusta un nombre largo a varias líneas', () => {
    const wrapped = wrapImageText('Arroz integral orgánico de grano largo', 10);
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped.join(' ')).toBe('Arroz integral orgánico de grano largo');
    const rows = linesOf(
      ticketImageRows(
        {
          ...ticket,
          subtotalCents: 9900,
          totalCents: 9900,
          lines: [
            { name: 'Arroz integral orgánico de grano largo', detail: '', importeCents: 3200 },
          ],
        },
        58,
      ),
    );
    expect(rows.filter((row) => row!.right === '$32.00')).toHaveLength(1);
  });
});
