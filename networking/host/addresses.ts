import { lookup } from 'node:dns/promises';
import os from 'node:os';

type Interfaces = ReturnType<typeof os.networkInterfaces>;

/** VPN tunnels, virtual machines and Apple peer-to-peer links. */
const UNREACHABLE = /^(lo|utun|tun|tap|ppp|ipsec|wg|awdl|llw|anpi|bridge|vmnet|vnic|vboxnet|docker|veth|vEthernet|VMware|VirtualBox)/;

/**
 * Tunnels have no hardware address. Windows needs this, because there a VPN's
 * interface can have any name at all.
 */
const NO_HARDWARE = '00:00:00:00:00:00';

/**
 * IPv4 addresses phones on the same network could reach, best guess first.
 *
 * Interfaces are judged by name and not by whether the address is in a private
 * range: a VPN's 10.x address looks private but phones can't reach it, and some
 * routers hand out addresses from public ranges.
 */
export function lanAddresses(interfaces: Interfaces = os.networkInterfaces()): string[] {
  const rank = (name: string) => {
    // Windows names: "Wi-Fi", "Wi-Fi 2", "Ethernet 3".
    if (/^Wi-?Fi/i.test(name)) return 0;
    if (/^Ethernet/.test(name)) return 1;
    const en = /^(?:en|eth|wlan|wl)(\d*)/.exec(name);
    return en ? Number(en[1] || 0) : 100;
  };
  return Object.entries(interfaces)
    .filter(([name]) => !UNREACHABLE.test(name))
    .sort(([a], [b]) => rank(a) - rank(b))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && a.mac !== NO_HARDWARE && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
}

/**
 * True if a connection comes from the computer the server runs on, whether it
 * used localhost or the machine's own network address.
 */
export function isThisMachine(remote: string, interfaces: Interfaces = os.networkInterfaces()): boolean {
  const address = remote.replace(/^::ffff:/, '');
  if (address === '::1' || address.startsWith('127.')) return true;
  return Object.values(interfaces).some((list) => list?.some((a) => a.address === address));
}

/**
 * Explains what is wrong if a host name doesn't lead to this computer, or
 * returns null if all is well. The usual cause is having changed Wi-Fi since the
 * DNS record was made.
 */
export async function hostProblem(hostname: string): Promise<string | null> {
  const fix = `Its DNS A record should be ${lanAddresses()[0] ?? "this computer's Wi-Fi address"}`;
  let found: string[];
  try {
    found = (await lookup(hostname, { all: true })).map((a) => a.address);
  } catch {
    return `${hostname} can't be found, so phones won't connect. ${fix}`;
  }
  if (found.some((address) => isThisMachine(address))) return null;
  return `${hostname} points to ${found.join(', ')}, not this computer, so phones won't connect. ${fix}`;
}
