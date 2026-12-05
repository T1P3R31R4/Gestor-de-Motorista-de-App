import type { evaluateOffer } from './offerSignal';

type ClassifiedOffer = Extract<ReturnType<typeof evaluateOffer>, { margin: number }>;

function money(value: number) {
  const digits = Math.abs(value).toFixed(2).replace('.', ',');
  return (value < 0 ? '−R$ ' : 'R$ ') + digits;
}

export function offerLabel(result: ClassifiedOffer, partialPrice: boolean) {
  const titles = {
    verde: '🟢 Cobre o custo e atinge a meta',
    amarelo: result.margin === 0 ? '🟡 Empata no custo' : '🟡 Cobre o custo · abaixo da meta',
    vermelho: '🔴 Não cobre o custo',
  };
  const balance = result.margin < 0 ? 'Faltam ' + money(-result.margin) :
    result.margin === 0 ? 'Saldo ' + money(0) : 'Sobra ' + money(result.margin);
  const source = result.source === 'referencia' ? ' · referência' : partialPrice ? ' · parcial' : '';
  return titles[result.signal] + '\n' + balance + ' · ' + money(result.marginPerHour) + '/h' + source;
}
