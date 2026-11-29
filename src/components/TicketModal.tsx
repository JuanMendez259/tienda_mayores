import { useEffect, useId, useState } from 'react';
import type { Store } from '../types/database';
import { formatMXN } from '../lib/money';
import { ticketPrinter, type PrintableTicket } from '../devices/printer';
import { ticketImageDataUrl } from '../lib/ticketImage';
import { normalizePhone, ticketToText, whatsappUrl } from '../lib/ticket';
import { useModalA11y } from '../lib/useModalA11y';

export interface TicketLine {
  name: string;
  detail: string;
  importeCents: number;
  /** Descuento aplicado al renglón (F-112), si lo hay. */
  discountCents?: number;
}

export interface TicketData {
  number: number;
  /** Venta guardada sin conexión, pendiente de enviar (F-704). */
  pending?: boolean;
  dateIso: string;
  lines: TicketLine[];
  subtotalCents: number;
  discountCents?: number;
  totalCents: number;
  /** Métodos de pago con importe (F-204). */
  paymentsLabel?: string;
  receivedCents: number;
  changeCents: number;
}

interface TicketModalProps {
  open: boolean;
  store: Store;
  data: TicketData | null;
  onNewSale: () => void;
  /** Vuelve a cargar los mismos productos con los precios de hoy. */
  onRepeatSale?: () => void;
}

/** Ticket en pantalla al cobrar (F-303) con impresión (F-301) y WhatsApp (F-302). */
export function TicketModal({ open, store, data, onNewSale, onRepeatSale }: TicketModalProps) {
  const [phone, setPhone] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const titleId = useId();
  const panelRef = useModalA11y(onNewSale, open && data !== null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  useEffect(() => setImageUrl(null), [data?.number, data?.dateIso]);

  if (!open || !data) return null;
  const fecha = new Date(data.dateIso).toLocaleString('es-MX');

  const printable: PrintableTicket = {
    storeName: store.name,
    storeFooter: store.ticket_footer,
    number: data.number,
    pending: data.pending,
    dateIso: data.dateIso,
    lines: data.lines,
    subtotalCents: data.subtotalCents,
    discountCents: data.discountCents ?? 0,
    totalCents: data.totalCents,
    paymentsLabel: data.paymentsLabel,
    receivedCents: data.receivedCents,
    changeCents: data.changeCents,
  };

  function generateImage() {
    setImageUrl(ticketImageDataUrl(printable, store.ticket_width_mm));
  }

  function sendWhatsapp() {
    const number = normalizePhone(phone, store.whatsapp_country_code);
    if (number.length < 10) {
      setNotice('Escribe un número de al menos 10 dígitos.');
      return;
    }
    setNotice(null);
    window.open(whatsappUrl(number, ticketToText(printable)), '_blank');
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/60 p-4">
      <div
        ref={panelRef}
        tabIndex={-1}
        className="card max-h-[92dvh] w-full max-w-md overflow-y-auto p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="mb-4 border-b border-dashed border-slate-400 pb-4 text-center">
          <h2 id={titleId} className="text-2xl font-extrabold">
            Ticket de {store.name}
          </h2>
          <p className="text-lg text-slate-600">
            {data.pending ? 'Venta sin conexión' : `Ticket #${data.number}`}
          </p>
          <p className="text-base text-slate-500">{fecha}</p>
          {data.pending && (
            <p className="mt-2 rounded-xl bg-amber-100 p-2 text-base font-semibold text-amber-900">
              Se enviará al recuperar la conexión.
            </p>
          )}
        </div>

        <ul className="mb-4 space-y-3">
          {data.lines.map((line, index) => (
            <li key={index} className="flex justify-between gap-2 text-lg">
              <span>
                <span className="font-semibold">{line.name}</span>
                <br />
                <span className="text-base text-slate-600">{line.detail}</span>
                {line.discountCents ? (
                  <>
                    <br />
                    <span className="text-base font-semibold text-green-700">
                      Descuento −{formatMXN(line.discountCents)}
                    </span>
                  </>
                ) : null}
              </span>
              <span className="font-bold">{formatMXN(line.importeCents)}</span>
            </li>
          ))}
        </ul>

        <dl className="space-y-1 border-t border-dashed border-slate-400 pt-4 text-lg">
          <div className="flex justify-between">
            <span className="text-slate-600">Subtotal</span>
            <span className="font-bold">{formatMXN(data.subtotalCents)}</span>
          </div>
          {data.discountCents ? (
            <div className="flex justify-between text-green-700">
              <span>Descuento</span>
              <span className="font-bold">−{formatMXN(data.discountCents)}</span>
            </div>
          ) : null}
          <div className="flex justify-between text-2xl font-extrabold">
            <span>Total</span>
            <span>{formatMXN(data.totalCents)}</span>
          </div>
          {data.paymentsLabel && (
            <div className="flex justify-between">
              <span className="text-slate-600">Pago</span>
              <span className="font-bold">{data.paymentsLabel}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-600">Recibí</span>
            <span className="font-bold">{formatMXN(data.receivedCents)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600">Cambio</span>
            <span className="font-bold">{formatMXN(data.changeCents)}</span>
          </div>
        </dl>

        {store.ticket_footer && (
          <p className="mt-6 border-t border-dashed border-slate-400 pt-4 text-center text-lg text-slate-600">
            {store.ticket_footer}
          </p>
        )}

        <button
          type="button"
          onClick={() => ticketPrinter.printTicket(printable, store.ticket_width_mm)}
          className="btn btn-neutral mt-6 w-full py-4 text-xl"
        >
          🖨 Imprimir ticket
        </button>

        <button
          type="button"
          onClick={generateImage}
          className="btn btn-neutral mt-3 w-full py-4 text-xl"
        >
          🖼 Generar imagen del ticket
        </button>

        {imageUrl && (
          <div className="mt-3 rounded-2xl border-2 border-slate-300 p-3 text-center">
            <img src={imageUrl} alt="Vista previa del ticket" className="mx-auto max-h-80 w-auto" />
            <a
              href={imageUrl}
              download={data.pending ? 'ticket-pendiente.png' : `ticket-${data.number}.png`}
              className="btn btn-primary mt-3 inline-block w-full py-4 text-xl text-white"
            >
              Descargar imagen
            </a>
          </div>
        )}

        <div className="mt-3">
          <label className="mb-1 block text-lg font-semibold" htmlFor="ticket-phone">
            Enviar por WhatsApp
          </label>
          <div className="flex gap-2">
            <input
              id="ticket-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="tel"
              placeholder="10 dígitos"
              className="min-h-[56px] flex-1 rounded-2xl border-2 border-slate-300 px-4 text-xl"
            />
            <button type="button" onClick={sendWhatsapp} className="btn btn-neutral px-5 py-4 text-lg">
              Enviar
            </button>
          </div>
          {notice && (
            <p className="mt-2 rounded-xl bg-amber-100 p-2 text-base font-semibold text-amber-900">{notice}</p>
          )}
        </div>

        {onRepeatSale && (
          <button
            type="button"
            onClick={onRepeatSale}
            className="btn btn-neutral mt-6 w-full py-4 text-xl"
          >
            🔁 Repetir venta
          </button>
        )}
        {onRepeatSale && (
          <p className="mt-1 text-center text-base text-slate-600">
            Mismos productos, con los precios de hoy.
          </p>
        )}

        <button type="button" onClick={onNewSale} className="btn btn-primary mt-4 w-full py-5 text-2xl text-white">
          Nueva venta
        </button>
      </div>
    </div>
  );
}
