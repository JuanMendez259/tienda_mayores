/**
 * Maquetación del ticket para la imagen PNG (F-302). Comparte los datos de
 * `PrintableTicket` con la impresión térmica, sin depender del navegador.
 */
import type { PrintableTicket } from '../devices/printer';
import { formatMXN } from './money';

export type TicketImageRow =
  | { kind: 'separator' }
  | {
      kind: 'line';
      text: string;
      right?: string;
      align?: 'center';
      bold?: boolean;
      size?: 'small' | 'normal' | 'total';
    };

/** Parte el texto en líneas que caben en `maxChars`, cortando palabras largas. */
export function wrapImageText(text: string, maxChars: number): string[] {
  if (!text) return [''];
  const lines: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (word.length > maxChars) {
      if (current) lines.push(current);
      current = '';
      for (let i = 0; i < word.length; i += maxChars) {
        const chunk = word.slice(i, i + maxChars);
        if (i + maxChars >= word.length) current = chunk;
        else lines.push(chunk);
      }
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

/** Filas del ticket en el mismo orden que la impresión térmica. */
export function ticketImageRows(ticket: PrintableTicket, widthMm: number): TicketImageRow[] {
  const maxChars = widthMm <= 58 ? 25 : 37;
  const rows: TicketImageRow[] = [];

  function add(text: string, options: Omit<Extract<TicketImageRow, { kind: 'line' }>, 'kind' | 'text'> = {}): void {
    const right = options.right;
    const limit = right ? maxChars - 8 : maxChars;
    wrapImageText(text, limit).forEach((chunk, index) => {
      rows.push({ kind: 'line', text: chunk, ...options, right: index === 0 ? right : undefined });
    });
  }

  add(ticket.storeName, { align: 'center', bold: true });
  add(ticket.pending ? 'Venta sin conexión' : `Ticket #${ticket.number}`, {
    align: 'center',
    size: 'small',
  });
  add(new Date(ticket.dateIso).toLocaleString('es-MX'), { align: 'center', size: 'small' });
  rows.push({ kind: 'separator' });

  for (const line of ticket.lines) {
    add(line.name, { right: formatMXN(line.importeCents) });
    if (line.detail) add(line.detail, { size: 'small' });
    if (line.discountCents && line.discountCents > 0) {
      add('Descuento', { right: `−${formatMXN(line.discountCents)}`, size: 'small' });
    }
  }

  rows.push({ kind: 'separator' });
  add('Subtotal', { right: formatMXN(ticket.subtotalCents) });
  if (ticket.discountCents > 0) add('Descuento', { right: `−${formatMXN(ticket.discountCents)}` });
  add('TOTAL', { right: formatMXN(ticket.totalCents), bold: true, size: 'total' });
  if (ticket.paymentsLabel) add('Pago', { right: ticket.paymentsLabel });
  add('Recibí', { right: formatMXN(ticket.receivedCents) });
  add('Cambio', { right: formatMXN(ticket.changeCents) });
  rows.push({ kind: 'separator' });
  add(ticket.storeFooter ?? '¡Gracias por su compra!', { align: 'center', size: 'small' });

  return rows;
}
