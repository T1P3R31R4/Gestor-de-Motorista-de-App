type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type LogMeta = {
  context: string;
  message: string;
  error?: unknown;
  extra?: Record<string, unknown>;
};

export type LogEvent = {
  timestamp: string;
  level: LogLevel;
  context: string;
  message: string;
  error?: string;
  extra?: Record<string, unknown>;
};

type TelemetrySink = (event: LogEvent) => void | Promise<void>;

let telemetrySink: TelemetrySink | null = null;

export function setTelemetrySink(sink: TelemetrySink | null) {
  telemetrySink = sink;
}

function normalizeError(error: unknown): string | undefined {
  if (!error) return undefined;
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  if (typeof error === 'string') return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

async function emit(level: LogLevel, meta: LogMeta) {
  const event: LogEvent = {
    timestamp: new Date().toISOString(),
    level,
    context: meta.context,
    message: meta.message,
    error: normalizeError(meta.error),
    extra: meta.extra,
  };

  if (telemetrySink) {
    try {
      await telemetrySink(event);
    } catch {
      // Never break app flow because telemetry failed.
    }
  }

  if (!__DEV__) return;

  const payload = {
    context: event.context,
    message: event.message,
    error: event.error,
    extra: event.extra,
  };

  if (level === 'error') {
    console.error('[APP]', payload);
    return;
  }

  if (level === 'warn') {
    console.warn('[APP]', payload);
    return;
  }

  if (level === 'info') {
    console.info('[APP]', payload);
    return;
  }

  console.debug('[APP]', payload);
}

export const logger = {
  debug: (meta: LogMeta) => emit('debug', meta),
  info: (meta: LogMeta) => emit('info', meta),
  warn: (meta: LogMeta) => emit('warn', meta),
  error: (meta: LogMeta) => emit('error', meta),
};
