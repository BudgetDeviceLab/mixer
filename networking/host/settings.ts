/** Reads settings from the environment, explaining what is wrong if they don't make sense. */

export function integer(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}, got "${raw}"`);
  }
  return value;
}

export function url(name: string): URL | null {
  const raw = process.env[name]?.trim();
  if (!raw) return null;
  const parsed = URL.parse(raw);
  if (!parsed || !/^https?:$/.test(parsed.protocol)) {
    throw new Error(`${name} must be a full http(s) URL such as http://192.168.1.100:3000, got "${raw}"`);
  }
  return parsed;
}

export function flag(name: string): boolean {
  const raw = process.env[name]?.trim().toLowerCase() ?? '';
  if (['', 'false', '0', 'no'].includes(raw)) return false;
  if (['true', '1', 'yes'].includes(raw)) return true;
  throw new Error(`${name} must be true or false, got "${raw}"`);
}

export type NetworkSettings = ReturnType<typeof networkSettings>;

/** The settings every game shares. Call after dealing with command line options. */
export const networkSettings = () => ({
  production: process.env.NODE_ENV === 'production',
  port: integer('PORT', 3000, 0, 65535),
  /** Without an explicit PORT we are free to pick another if 3000 is taken. */
  portIsExplicit: Boolean(process.env.PORT?.trim()),
  publicUrl: url('PUBLIC_URL'),
  https: flag('HTTPS_ENABLED')
    ? {
        certPath: process.env.SSL_CERT_PATH?.trim() ?? '',
        keyPath: process.env.SSL_KEY_PATH?.trim() ?? '',
        caPath: process.env.SSL_CA_PATH?.trim() || undefined,
        passphrase: process.env.SSL_KEY_PASSPHRASE || undefined,
      }
    : null,
});
