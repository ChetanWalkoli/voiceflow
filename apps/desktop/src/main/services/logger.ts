import pino from 'pino';

const isProduction = process.env.NODE_ENV === 'production';

export const logger = pino({
  name: 'voiceflow-desktop-main',
  level: isProduction ? 'info' : 'debug',
  redact: {
    paths: ['apiKey', 'token', 'authorization', '*.apiKey', '*.token'],
    censor: '[REDACTED]',
  },
});
