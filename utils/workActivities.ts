export const WORK_ACTIVITIES_KEY = 'driver_work_activities_v1';

export const WORK_ACTIVITY_CATALOG = [
  'Transporte de passageiros por aplicativo', 'Táxi', 'Transporte particular',
  'Entregas por aplicativo', 'Entregas próprias', 'Entregas de encomendas',
  'Fretes e cargas', 'Eletricista', 'Encanador', 'Instalação',
  'Suporte de informática', 'Manutenção', 'Outros serviços externos',
] as const;

export function cleanActivityName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').normalize('NFC');
}

export function activityKey(value: string): string {
  return cleanActivityName(value).toLocaleLowerCase('pt-BR');
}

export function readWorkActivities(stored?: string): string[] {
  if (stored === undefined) return [];
  const values: unknown = JSON.parse(stored);
  if (!Array.isArray(values)) throw new Error('Cadastro de atividades inválido.');
  const names = new Map<string, string>();
  for (const item of values) {
    if (typeof item !== 'string' || !cleanActivityName(item)) {
      throw new Error('Nome de atividade inválido.');
    }
    const name = cleanActivityName(item);
    const key = activityKey(name);
    if (!names.has(key)) names.set(key, name);
  }
  return [...names.values()];
}

type ActivityVehicle = { car_function: string | null; work_platforms: string | null };

export function hasProfessionalVehicle(vehicles: readonly ActivityVehicle[]): boolean {
  return vehicles.some((vehicle) => vehicle.car_function === 'trabalho');
}

/** Perfis anteriores à E8A começam com as seleções dos veículos de trabalho. */
export function profileActivities(stored: string | undefined, vehicles: readonly ActivityVehicle[]): string[] {
  if (stored !== undefined) return readWorkActivities(stored);
  const names = vehicles.filter((vehicle) => vehicle.car_function === 'trabalho')
    .flatMap((vehicle) => readWorkActivities(vehicle.work_platforms || undefined));
  return readWorkActivities(JSON.stringify(names));
}
