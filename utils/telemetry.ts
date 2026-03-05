import * as Sentry from '@sentry/react-native';
import Constants from 'expo-constants';

import { setTelemetrySink, type LogEvent } from '@/utils/logger';

let telemetryConfigured = false;

function getSentryDsn(): string {
  const envDsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
  if (typeof envDsn === 'string' && envDsn.trim()) {
    return envDsn.trim();
  }

  const configDsn = Constants.expoConfig?.extra?.sentryDsn;
  if (typeof configDsn === 'string' && configDsn.trim()) {
    return configDsn.trim();
  }

  return '';
}

function toSentryLevel(level: LogEvent['level']): Sentry.SeverityLevel {
  if (level === 'error') return 'error';
  if (level === 'warn') return 'warning';
  if (level === 'info') return 'info';
  return 'debug';
}

function trackEvent(event: LogEvent) {
  Sentry.withScope((scope) => {
    scope.setLevel(toSentryLevel(event.level));
    scope.setTag('context', event.context);
    scope.setContext('logger_event', {
      level: event.level,
      message: event.message,
      error: event.error,
      timestamp: event.timestamp,
      ...event.extra,
    });

    if (event.level === 'error') {
      const err = new Error(event.error ? `${event.message} | ${event.error}` : event.message);
      Sentry.captureException(err);
      return;
    }

    Sentry.captureMessage(`${event.context}: ${event.message}`);
  });
}

export function configureTelemetry() {
  if (telemetryConfigured) return;
  telemetryConfigured = true;

  const dsn = getSentryDsn();
  if (!dsn) {
    // Keep sink disabled when DSN is missing.
    setTelemetrySink(null);
    return;
  }

  Sentry.init({
    dsn,
    enabled: true,
    debug: __DEV__,
    attachStacktrace: true,
    tracesSampleRate: 0.2,
  });

  setTelemetrySink((event) => {
    trackEvent(event);
  });
}
