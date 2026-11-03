export const logger = {
  info: (msg: string, ...args: unknown[]) => {
    console.log(`[pipeline:info] ${msg}`, ...args);
  },
  warn: (msg: string, ...args: unknown[]) => {
    console.warn(`[pipeline:warn] ${msg}`, ...args);
  },
  error: (msg: string, ...args: unknown[]) => {
    console.error(`[pipeline:error] ${msg}`, ...args);
  },
  success: (msg: string, ...args: unknown[]) => {
    console.log(`[pipeline:ok] ${msg}`, ...args);
  },
};

