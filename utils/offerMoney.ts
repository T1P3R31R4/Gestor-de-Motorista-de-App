// Texto em edição usa vírgula decimal, inclusive no teclado Android que envia ponto.
export function editOfferMoney(input: string, precision: number): string | null {
  let text = input.trim().replace(/^R\$\s*/, '');
  if (!text) return '';
  if (/^\d{1,3}(?:\.\d{3})+,\d*$/.test(text)) text = text.replace(/\./g, '');
  text = text.replace('.', ',');
  if (!/^\d{0,9}(?:,\d*)?$/.test(text) || (text.split(',')[1]?.length ?? 0) > precision) return null;
  return text.startsWith(',') ? '0' + text : text;
}

export function formatOfferMoney(value: number | null, precision: number): string {
  if (value === null || !Number.isFinite(value)) return '';
  return value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: precision });
}
