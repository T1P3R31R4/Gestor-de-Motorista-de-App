/**
 * Regras e validações de Janelas de Bloqueio (Blackouts)
 * Usado tanto na interface de configurações quanto na detecção em background.
 */

export function formatTimeInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function isValidTime(time: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(time.trim());
}

/**
 * Verifica se um determinado horário (HH:mm) está dentro de um intervalo.
 * Suporta intervalos no mesmo dia (ex: 08:00 às 18:00) e que cruzam meia-noite (ex: 22:00 às 06:00).
 */
export function isTimeInInterval(timeStr: string, startStr: string, endStr: string): boolean {
  const [h, m] = timeStr.split(':').map(Number);
  const [sh, sm] = startStr.split(':').map(Number);
  const [eh, em] = endStr.split(':').map(Number);

  const currentMinutes = h * 60 + m;
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;

  if (startMinutes <= endMinutes) {
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  } else {
    // Cruzando meia-noite
    return currentMinutes >= startMinutes || currentMinutes <= endMinutes;
  }
}

export interface BlackoutRule {
  start_time: string;
  end_time: string;
  days_of_week: number[];
  enabled: boolean;
}

/**
 * Avalia se o horário atual está bloqueado por alguma regra ativa.
 */
export function isBlackoutActive(date: Date, blackout: BlackoutRule): boolean {
  if (!blackout.enabled) return false;

  const dayOfWeek = date.getDay(); // 0 = Dom, 1 = Seg, ..., 6 = Sab
  const [sh, sm] = blackout.start_time.split(':').map(Number);
  const [eh, em] = blackout.end_time.split(':').map(Number);
  const startMinutes = sh * 60 + sm;
  const endMinutes = eh * 60 + em;
  const currentMinutes = date.getHours() * 60 + date.getMinutes();

  const crossesMidnight = startMinutes > endMinutes;

  if (crossesMidnight) {
    if (currentMinutes >= startMinutes) {
      // Início da janela antes da meia-noite: o dia relevante é hoje
      if (!blackout.days_of_week.includes(dayOfWeek)) return false;
      return true;
    } else if (currentMinutes <= endMinutes) {
      // Fim da janela na madrugada após a meia-noite: o dia de início da janela foi ontem
      const previousDay = (dayOfWeek + 6) % 7;
      if (!blackout.days_of_week.includes(previousDay)) return false;
      return true;
    } else {
      return false;
    }
  } else {
    if (!blackout.days_of_week.includes(dayOfWeek)) return false;
    return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
  }
}
