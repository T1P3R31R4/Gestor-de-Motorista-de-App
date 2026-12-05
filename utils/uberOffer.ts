import type { RideOffer } from './offerSignal';

// O cartão pt-BR mostra primeiro o embarque e depois a viagem.
// Uma única tarifa e exatamente dois pares ordenados evitam combinar ofertas.
export function parseUberOffer(tokens: string): Partial<RideOffer> {
  const fares = new Set<number>();
  const legs: { unit: 'min' | 'km'; value: number }[] = [];
  for (const raw of tokens.toLowerCase().split('|')) {
    const text = raw.replace(/\s+/g, '');
    if (/^r\$.*\/(km|min|h)$/.test(text)) continue;
    if (text.startsWith('r$')) {
      const money = /^r\$(\d+(?:\.\d{3})*,\d{2}|\d+\.\d{2}|\d+)$/.exec(text)?.[1];
      if (!money) return {};
      fares.add(Number(money.includes(',') ? money.replace(/\./g, '').replace(',', '.') : money));
      continue;
    }
    const metric = /^(\d+(?:[.,]\d+)?)(minutos?|mins?|quilômetros?|km|metros?|m)$/.exec(text);
    if (!metric) return {};
    const value = Number(metric[1].replace(',', '.'));
    const unit = metric[2];
    if (unit.startsWith('min')) legs.push({ unit: 'min', value });
    else legs.push({ unit: 'km', value: unit.startsWith('m') ? value / 1000 : value });
  }
  if (fares.size !== 1 || ![4, 8].includes(legs.length)) return {};
  // Conteúdo e descrição podem expor os mesmos dois trechos duas vezes.
  const same = (i: number, j: number) =>
    legs[i].unit === legs[j].unit && legs[i].value === legs[j].value;
  let normalized = legs;
  if (legs.length === 8) {
    if ([0, 1, 2, 3].every(i => same(i, i + 4))) normalized = legs.slice(0, 4);
    else if ([0, 2, 4, 6].every(i => same(i, i + 1))) normalized = [legs[0], legs[2], legs[4], legs[6]];
    else if ([0, 1, 4, 5].every(i => same(i, i + 2))) normalized = [legs[0], legs[1], legs[4], legs[5]];
    else return {};
  }
  const [a, b, c, d] = normalized;
  if (a.unit === b.unit || a.unit !== c.unit || b.unit !== d.unit) return {};
  const [pickupTime, pickupDistance, tripTime, tripDistance] =
    a.unit === 'min' ? [a, b, c, d] : [b, a, d, c];
  return { fare: [...fares][0], pickupMin: pickupTime.value, pickupKm: pickupDistance.value,
    tripMin: tripTime.value, tripKm: tripDistance.value };
}

// Registra na própria indicação apenas quantidades de campos numéricos recebidos.
export function offerReadSummary(tokens: string): string {
  const values = tokens.toLowerCase().replace(/\s+/g, '').split('|');
  const fares = values.filter(v => v.startsWith('r$') && !v.includes('/')).length;
  const times = values.filter(v => /^\d.*min(?:s|utos?)?$/.test(v)).length;
  const distances = values.filter(v => /^\d.*(?:km|m|metros?|quilômetros?)$/.test(v)).length;
  return `Cartão: ${fares} tarifa(s) · ${times} tempo(s) · ${distances} dist.`;
}
