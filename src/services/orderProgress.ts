export type OrderProgressInput = {
  status: 'preparando' | 'en_envio' | 'entregado';
  soldOn?: string;
  estimatedArrival?: string;
};

const DAY_MS = 86_400_000;

function dayNumber(value?: string): number | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const timestamp = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value
    ? timestamp / DAY_MS : null;
}

export function mexicoToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function orderProgress(order: OrderProgressInput, today = mexicoToday()) {
  if (order.status === 'entregado') return { percent: 100, message: 'Tu libro ya fue entregado.' };
  const arrival = dayNumber(order.estimatedArrival);
  const current = dayNumber(today);
  const start = dayNumber(order.soldOn);
  const base = order.status === 'en_envio' ? 45 : 10;
  const cap = order.status === 'en_envio' ? 95 : 35;
  if (arrival === null || current === null) return {
    percent: base, message: 'La fecha de llegada está pendiente de confirmar.',
  };
  const remaining = arrival - current;
  const elapsedFraction = start !== null && arrival > start
    ? Math.max(0, Math.min(1, (current - start) / (arrival - start))) : 0;
  const percent = Math.round((base + (cap - base) * elapsedFraction) * 10) / 10;
  const message = remaining > 0
    ? `Faltan aproximadamente ${remaining} ${remaining === 1 ? 'día' : 'días'} para que llegue tu libro.`
    : remaining === 0
      ? 'La llegada estimada es hoy. Consulta el estado actualizado de tu envío.'
      : 'La fecha estimada ya pasó. Escríbenos para confirmar una nueva fecha de llegada.';
  return { percent, message };
}
