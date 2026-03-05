/**
 * Converte string numérica em formato BR (vírgula decimal) ou padrão para número.
 * Evita NaN e trata valores vazios ou inválidos.
 * @param value - String a ser convertida (ex: "1.234,56" ou "1234.56" ou "1234")
 * @param fallback - Valor retornado quando a conversão falha (default: 0)
 * @returns Número parseado ou fallback
 */
export function parseMoney(value: string | undefined | null, fallback = 0): number {
  if (value == null || value === '') {
    return fallback;
  }

  // Mantem apenas numeros, separadores decimais e sinal para evitar parse parcial incorreto.
  const cleaned = String(value).trim().replace(/[^\d.,-]/g, '');

  // Se houver virgula, assume formato BR e remove pontos de milhar.
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;

  const parsed = parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
}
