import { describe, expect, it } from 'vitest';
import type { PrintableTicket } from '../devices/printer';
import {
  renderTicketImage,
  ticketImageBlob,
  ticketImageDataUrl,
  ticketImageRows,
  wrapImageText,
} from './ticketImage';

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

  it('reserva el ancho real del importe al ajustar nombres largos', () => {
    const rows = linesOf(
      ticketImageRows(
        {
          ...ticket,
          subtotalCents: 3000000,
          totalCents: 3000000,
          lines: [
            { name: 'Aceitedeolivavirgenextra', detail: '', importeCents: 3000000 },
          ],
        },
        58,
      ),
    );
    const amountRows = rows.filter(
      (row) => row!.right === '$30,000.00' && row!.text.startsWith('Aceite'),
    );
    expect(amountRows).toHaveLength(1);
    expect(amountRows[0]!.text.length).toBeLessThanOrEqual(15);
    expect(rows.every((row) => !row!.right || row!.text.length + row!.right.length <= 25)).toBe(
      true,
    );
  });

  it('pone el pago dividido en su propia línea ajustada', () => {
    const rows = linesOf(
      ticketImageRows(
        { ...ticket, paymentsLabel: 'Efectivo $300.00 + Tarjeta $200.00' },
        58,
      ),
    );
    const pago = rows.find((row) => row!.text === 'Pago');
    expect(pago!.right).toBeUndefined();
    const valor = rows.filter(
      (row) => row!.text.includes('Efectivo') || row!.text.includes('Tarjeta'),
    );
    expect(valor.length).toBeGreaterThan(1);
    expect(valor.every((row) => row!.text.length <= 25)).toBe(true);
  });
});

function fakeCanvas(blob: Blob | null = new Blob(['png'], { type: 'image/png' })) {
  const drawn: string[] = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    font: '',
    textAlign: '',
    lineWidth: 1,
    fillRect: () => {},
    setLineDash: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
    scale: () => {},
    fillText: (text: string) => drawn.push(text),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toDataURL: () => 'data:image/png;base64,AAAA',
    toBlob: (cb: (b: Blob | null) => void) => cb(blob),
  };
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => canvas },
  });
  return { canvas, drawn };
}

describe('exportación PNG del ticket', () => {
  it('dibuja el ticket en el canvas y exporta DataURL', () => {
    const { canvas, drawn } = fakeCanvas();
    expect(renderTicketImage(ticket, 80)).toBe(canvas);
    expect(canvas.width).toBeGreaterThan(0);
    expect(canvas.height).toBeGreaterThan(0);
    expect(drawn).toContain('Abarrotes La Esquina');
    expect(drawn).toContain('TOTAL');
    expect(ticketImageDataUrl(ticket, 80)).toBe('data:image/png;base64,AAAA');
  });

  it('resuelve el blob PNG', async () => {
    fakeCanvas();
    expect((await ticketImageBlob(ticket, 58)).type).toBe('image/png');
  });

  it('rechaza cuando el navegador no puede exportar el blob', async () => {
    fakeCanvas(null);
    await expect(ticketImageBlob(ticket, 58)).rejects.toThrow('No se pudo generar la imagen');
  });
});
