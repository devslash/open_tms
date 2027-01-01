import { assertSafeOutboundUrl, UnsafeOutboundUrlError } from '../../security/outboundUrl';

jest.mock('node:dns/promises', () => ({
  lookup: jest.fn(),
}));

import { lookup } from 'node:dns/promises';

const lookupMock = lookup as unknown as jest.Mock;

describe('assertSafeOutboundUrl', () => {
  beforeEach(() => {
    lookupMock.mockReset();
  });

  it('allows a public https hostname that resolves to a public IP', async () => {
    lookupMock.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    const url = await assertSafeOutboundUrl('https://example.com/hook');
    expect(url.toString()).toBe('https://example.com/hook');
  });

  it('rejects non-http(s) protocols', async () => {
    await expect(assertSafeOutboundUrl('file:///etc/passwd')).rejects.toThrow(UnsafeOutboundUrlError);
    await expect(assertSafeOutboundUrl('ftp://example.com/file')).rejects.toThrow(/http/);
  });

  it('rejects localhost and dot-local hostnames', async () => {
    await expect(assertSafeOutboundUrl('https://localhost/admin')).rejects.toThrow(/not allowed/);
    await expect(assertSafeOutboundUrl('https://printer.local/status')).rejects.toThrow(/not allowed/);
  });

  it('rejects private/loopback/link-local IPv4 literals', async () => {
    await expect(assertSafeOutboundUrl('http://127.0.0.1:8080/')).rejects.toThrow(/private or internal/);
    await expect(assertSafeOutboundUrl('http://10.0.0.5/')).rejects.toThrow(/private or internal/);
    await expect(assertSafeOutboundUrl('http://169.254.169.254/latest/meta-data')).rejects.toThrow(/private or internal/);
  });

  it('rejects IPv6 literals for loopback/private/mapped/compatible forms', async () => {
    const blocked = [
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[::ffff:7f00:1]/',
      'http://[0:0:0:0:0:ffff:7f00:1]/',
      'http://[::127.0.0.1]/',
      'http://[::169.254.169.254]/',
      'http://[fc00::1]/',
      'http://[fd12::1]/',
      'http://[fe80::1]/',
      'http://[ff02::1]/',
    ];
    for (const target of blocked) {
      await expect(assertSafeOutboundUrl(target)).rejects.toThrow(/private or internal/);
    }
  });

  it('rejects hostnames that resolve to private IPs (DNS rebinding guard input)', async () => {
    lookupMock.mockResolvedValue([{ address: '127.0.0.1', family: 4 }]);
    await expect(assertSafeOutboundUrl('https://evil.example.com/hook')).rejects.toThrow(/private or internal/);
  });

  it('rejects when DNS resolution fails', async () => {
    lookupMock.mockRejectedValue(new Error('ENOTFOUND'));
    await expect(assertSafeOutboundUrl('https://nope.invalid/hook')).rejects.toThrow(/could not be resolved/);
  });
});
