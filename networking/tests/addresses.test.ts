import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { hostProblem, isThisMachine, lanAddresses } from '../host/addresses.ts';

describe('network addresses', () => {
  const nic = (address: string, internal = false, mac = '') =>
    [{ address, internal, family: 'IPv4', netmask: '', mac, cidr: null }] as never;

  test('Wi-Fi is preferred over VPNs, whatever the address looks like', () => {
    const found = lanAddresses({ lo0: nic('127.0.0.1', true), utun4: nic('10.8.0.8'), en5: nic('192.168.7.2'), en0: nic('35.0.0.9') });
    assert.deepEqual(found, ['35.0.0.9', '192.168.7.2']);
  });

  test('the same goes for Windows, where a VPN can have any name', () => {
    const found = lanAddresses({
      office: nic('10.8.0.8', false, '00:00:00:00:00:00'), 'vEthernet (WSL)': nic('172.20.0.1'), 'Local Area Connection* 1': nic('169.254.185.47'),
      'Ethernet 3': nic('192.168.0.248'), 'Wi-Fi': nic('192.168.0.249'),
    });
    assert.deepEqual(found, ['192.168.0.249', '192.168.0.248']);
  });

  test('notices when the public address leads somewhere else', async () => {
    assert.equal(await hostProblem('localhost'), null);
    assert.match((await hostProblem('192.0.2.1'))!, /points to 192\.0\.2\.1, not this computer/);
    assert.match((await hostProblem('nowhere.invalid'))!, /can't be found/);
  });

  test('recognises connections from the same machine', () => {
    const nics = { en0: nic('192.168.1.5') };
    assert.equal(isThisMachine('::ffff:127.0.0.1', nics), true);
    assert.equal(isThisMachine('::ffff:192.168.1.5', nics), true);
    assert.equal(isThisMachine('192.168.1.6', nics), false);
  });
});
