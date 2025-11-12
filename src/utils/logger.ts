/**
 * Simple logger utility with timestamps and color coding
 */

type LogLevel = 'info' | 'success' | 'warn' | 'error';

const colors = {
  reset: '\x1b[0m',
  info: '\x1b[36m',    // Cyan
  success: '\x1b[32m', // Green
  warn: '\x1b[33m',    // Yellow
  error: '\x1b[31m',   // Red
};

function formatTimestamp(): string {
  return new Date().toISOString();
}

export const logger = {
  info: (message: string, ...args: any[]) => {
    console.log(`${colors.info}[${formatTimestamp()}] INFO:${colors.reset} ${message}`, ...args);
  },

  success: (message: string, ...args: any[]) => {
    console.log(`${colors.success}[${formatTimestamp()}] SUCCESS:${colors.reset} ${message}`, ...args);
  },

  warn: (message: string, ...args: any[]) => {
    console.warn(`${colors.warn}[${formatTimestamp()}] WARN:${colors.reset} ${message}`, ...args);
  },

  error: (message: string, ...args: any[]) => {
    console.error(`${colors.error}[${formatTimestamp()}] ERROR:${colors.reset} ${message}`, ...args);
  },
};

