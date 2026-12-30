/** Loads the HTTPS certificate, explaining clearly what is wrong if it can't. */
import { createPrivateKey, X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';

export interface Credentials {
  cert: string;
  key: string;
  passphrase?: string;
}

interface Paths {
  certPath: string;
  keyPath: string;
  /** Intermediate certificates, if they aren't already in the certificate file. */
  caPath?: string;
  passphrase?: string;
}

export function loadCredentials(paths: Paths, hostname: string | undefined): Credentials {
  const { passphrase } = paths;
  const read = (setting: string, path: string) => {
    if (!path) throw new Error(`HTTPS is enabled, so ${setting} must be set`);
    try {
      return readFileSync(path, 'utf8');
    } catch (error) {
      throw new Error(`Couldn't read ${setting} (${path}): ${(error as Error).message}`);
    }
  };

  const own = read('SSL_CERT_PATH', paths.certPath);
  const key = read('SSL_KEY_PATH', paths.keyPath);
  // Phones reject a certificate that arrives without its intermediates.
  const cert = paths.caPath ? `${own.trimEnd()}\n${read('SSL_CA_PATH', paths.caPath)}` : own;

  const x509 = new X509Certificate(own);
  let privateKey;
  try {
    privateKey = createPrivateKey({ key, passphrase });
  } catch (error) {
    throw new Error(
      `Couldn't open SSL_KEY_PATH. If the key has a password, set SSL_KEY_PASSPHRASE. (${(error as Error).message})`,
    );
  }
  if (!x509.checkPrivateKey(privateKey)) {
    throw new Error('SSL_KEY_PATH is not the private key for the certificate in SSL_CERT_PATH');
  }
  if (new Date(x509.validTo).getTime() < Date.now()) {
    throw new Error(`The certificate in SSL_CERT_PATH expired on ${x509.validTo}`);
  }
  if (!hostname) {
    throw new Error('HTTPS is enabled, so PUBLIC_URL must be set to an address the certificate covers');
  }
  if (!x509.checkHost(hostname)) {
    throw new Error(`The certificate covers ${x509.subjectAltName}, which doesn't include ${hostname} from PUBLIC_URL`);
  }
  return { cert, key, passphrase };
}
