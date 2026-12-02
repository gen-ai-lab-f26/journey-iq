export const localHost = '127.0.0.1';
export const defaultApiPort = 3001;

export function parseApiPort(value?: string) {
  if (!value) return defaultApiPort;
  const port = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535.');
  }
  return port;
}
