import { lookup } from 'dns/promises';
import { isIP } from 'net';

export class UnsafeOutboundUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeOutboundUrlError';
  }
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'host.docker.internal',
]);

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 0) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 192 && b === 0 && (parts[2] === 0 || parts[2] === 2)) return true;
  if (a === 198 && b === 18) return true; // benchmark range (198.18.0.0/15)
  if (a === 198 && b === 19) return true;
  if (a >= 224) return true; // multicast/reserved
  return false;
}

function expandIpv6(address: string): string[] | null {
  const lower = address.toLowerCase();
  if (lower.includes('.')) {
    // Handle embedded IPv4 (dotted quad) by converting last 32 bits to two hextets.
    const lastColon = lower.lastIndexOf(':');
    if (lastColon === -1) return null;
    const ipv4 = lower.slice(lastColon + 1);
    if (isIP(ipv4) !== 4) return null;
    const [a,b,c,d] = ipv4.split('.').map((n) => Number(n));
    const h1 = ((a << 8) | b).toString(16);
    const h2 = ((c << 8) | d).toString(16);
    return expandIpv6(lower.slice(0, lastColon) + ':' + h1 + ':' + h2);
  }
  const parts = lower.split('::');
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  if (parts.length === 1 && head.length !== 8) return null;
  const fill = 8 - (head.length + tail.length);
  if (fill < 0) return null;
  const full = parts.length === 2 ? [...head, ...Array(fill).fill('0'), ...tail] : head;
  if (full.length !== 8) return null;
  return full.map((p) => p || '0');
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fe80:')) return true; // link-local fe80::/10 (common form)
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local fc00::/7
  if (normalized.startsWith('ff')) return true; // multicast ff00::/8

  const hextets = expandIpv6(normalized);
  if (!hextets) return true; // unparsable => block
  const nums = hextets.map((h) => parseInt(h, 16));
  if (nums.some((n) => !Number.isFinite(n) || n < 0 || n > 0xffff)) return true;

  const isAllZeroExceptLast = nums.slice(0, 7).every((n) => n === 0);
  if (isAllZeroExceptLast && nums[7] <= 1) return true; // :: / ::1

  const isIpv4Mapped = nums.slice(0, 5).every((n) => n === 0) && nums[5] === 0xffff;
  const isIpv4Compatible = nums.slice(0, 6).every((n) => n === 0) && (nums[6] !== 0 || nums[7] !== 0);
  if (isIpv4Mapped || isIpv4Compatible) {
    const a = (nums[6] >> 8) & 0xff;
    const b = nums[6] & 0xff;
    const c = (nums[7] >> 8) & 0xff;
    const d = nums[7] & 0xff;
    return isPrivateIpv4(`${a}.${b}.${c}.${d}`);
  }
  return false;
}

function isBlockedIp(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

export interface ValidateOutboundUrlOptions {
  allowHttp?: boolean;
  allowPrivate?: boolean;
}

/**
 * Validates an outbound URL before server-side fetch to reduce SSRF risk.
 * Blocks non-http(s), credentials, localhost/internal names, and private/reserved IPs.
 */
export async function assertSafeOutboundUrl(
  rawUrl: string,
  options: ValidateOutboundUrlOptions = {},
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new UnsafeOutboundUrlError('Invalid URL');
  }

  const allowHttp = options.allowHttp ?? process.env.NODE_ENV !== 'production';
  const allowedProtocols = allowHttp ? new Set(['http:', 'https:']) : new Set(['https:']);
  if (!allowedProtocols.has(url.protocol)) {
    throw new UnsafeOutboundUrlError(`URL protocol not allowed: ${url.protocol}`);
  }

  if (url.username || url.password) {
    throw new UnsafeOutboundUrlError('URL credentials are not allowed');
  }

  const hostname = url.hostname.toLowerCase().trim();
  if (!hostname) throw new UnsafeOutboundUrlError('URL hostname is required');
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new UnsafeOutboundUrlError('URL hostname is not allowed');
  }

  if (options.allowPrivate) return url;

  const ipVersion = isIP(hostname);
  if (ipVersion) {
    if (isBlockedIp(hostname)) throw new UnsafeOutboundUrlError('URL target IP is not allowed');
    return url;
  }

  let records: Array<{ address: string }>;
  try {
    records = await Promise.race([
      lookup(hostname, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('DNS timeout')), 2000)),
    ]);
  } catch {
    throw new UnsafeOutboundUrlError('URL hostname could not be resolved');
  }

  if (!records.length) throw new UnsafeOutboundUrlError('URL hostname could not be resolved');
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new UnsafeOutboundUrlError('URL resolves to a blocked IP address');
    }
  }

  return url;
}
