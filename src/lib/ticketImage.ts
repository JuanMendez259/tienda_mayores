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
    const limit = right ? Math.max(1, maxChars - right.length) : maxChars;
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
  if (ticket.paymentsLabel) {
    add('Pago');
    add(ticket.paymentsLabel, { size: 'small' });
  }
  add('Recibí', { right: formatMXN(ticket.receivedCents) });
  add('Cambio', { right: formatMXN(ticket.changeCents) });
  rows.push({ kind: 'separator' });
  add(ticket.storeFooter ?? '¡Gracias por su compra!', { align: 'center', size: 'small' });

  return rows;
}

const IMAGE_PADDING = 10;
const IMAGE_SCALE = 2;
const SEPARATOR_HEIGHT = 9;

function rowHeight(row: TicketImageRow): number {
  if (row.kind === 'separator') return SEPARATOR_HEIGHT;
  if (row.size === 'small') return 15;
  if (row.size === 'total') return 22;
  return 17;
}

/** Dibuja el ticket en un canvas blanco y negro con el ancho de papel elegido. */
export function renderTicketImage(ticket: PrintableTicket, widthMm: number): HTMLCanvasElement {
  const rows = ticketImageRows(ticket, widthMm);
  const cssWidth = ((widthMm - 4) / 25.4) * 96;
  const cssHeight = IMAGE_PADDING * 2 + rows.reduce((total, row) => total + rowHeight(row), 0);

  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(cssWidth * IMAGE_SCALE);
  canvas.height = Math.ceil(cssHeight * IMAGE_SCALE);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo generar la imagen');

  ctx.scale(IMAGE_SCALE, IMAGE_SCALE);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, cssWidth, cssHeight);
  ctx.fillStyle = '#000';
  ctx.strokeStyle = '#000';

  let y = IMAGE_PADDING;
  for (const row of rows) {
    if (row.kind === 'separator') {
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(IMAGE_PADDING, y);
      ctx.lineTo(cssWidth - IMAGE_PADDING, y);
      ctx.stroke();
      ctx.setLineDash([]);
      y += SEPARATOR_HEIGHT;
      continue;
    }

    const size = row.size === 'small' ? 11 : row.size === 'total' ? 16 : 12;
    ctx.font = `${row.bold ? 'bold ' : ''}${size}px "Courier New", monospace`;
    ctx.textAlign = row.align === 'center' ? 'center' : 'left';
    ctx.fillText(row.text, row.align === 'center' ? cssWidth / 2 : IMAGE_PADDING, y + size);
    if (row.right) {
      ctx.textAlign = 'right';
      ctx.fillText(row.right, cssWidth - IMAGE_PADDING, y + size);
    }
    y += rowHeight(row);
  }
  return canvas;
}

/** DataURL PNG del ticket, lista para mostrar o descargar. */
export function ticketImageDataUrl(ticket: PrintableTicket, widthMm: number): string {
  return renderTicketImage(ticket, widthMm).toDataURL('image/png');
}

/** Blob PNG del ticket, listo para el envío futuro por API. */
export function ticketImageBlob(ticket: PrintableTicket, widthMm: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    renderTicketImage(ticket, widthMm).toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo generar la imagen'));
    }, 'image/png');
  });
}
