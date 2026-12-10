import QRCode from 'qrcode'
import { BPS_INFO } from '@shared/constants'

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export const TOTP_ISSUER = `${BPS_INFO.appName} BPS Kuansing`
export const TOTP_PERIOD_SECONDS = 30

/**
 * Encode raw bytes (e.g. 20 bytes / 160 bits) to RFC 4648 Base32 (no padding).
 * Matches public._sijalur_encode_base32() in supabase/mfa-totp.sql byte-for-byte.
 */
export function encodeBase32(bytes: Uint8Array): string {
  let out = ''
  let bits = 0
  let value = 0

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i]
    bits += 8
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  }
  return out
}

/**
 * Decode an RFC 4648 Base32 string into raw bytes.
 */
export function decodeBase32(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '')
  const out: number[] = []
  let bits = 0
  let value = 0

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i])
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

/**
 * Generate a cryptographically random 160-bit (32-char Base32) TOTP secret.
 */
export function generateRandomBase32Secret(): string {
  const bytes = new Uint8Array(20)
  crypto.getRandomValues(bytes)
  return encodeBase32(bytes)
}

/**
 * Build a standard Google Authenticator otpauth:// URI (SHA1, 6 digits, 30s).
 */
export function buildOtpAuthUri(
  accountLabel: string,
  secretBase32: string,
  issuer: string = TOTP_ISSUER
): string {
  const cleanSecret = secretBase32.toUpperCase().replace(/[^A-Z2-7]/g, '')
  const encodedIssuer = encodeURIComponent(issuer)
  const encodedAccount = encodeURIComponent(accountLabel.trim())
  return `otpauth://totp/${encodedIssuer}:${encodedAccount}?secret=${cleanSecret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=6&period=${TOTP_PERIOD_SECONDS}`
}

/**
 * Format Base32 secret into legible 4-character groups for manual entry fallback.
 */
export function formatSecretForDisplay(secretBase32: string): string {
  const clean = secretBase32.toUpperCase().replace(/[^A-Z2-7]/g, '')
  return clean.replace(/(.{4})/g, '$1 ').trim()
}

/**
 * Generate a crisp, high-contrast QR Code PNG Data URL 100% locally in the browser
 * so TOTP secrets are NEVER sent to any external QR generator API.
 */
export async function generateQrDataUrl(otpauthUri: string): Promise<string> {
  return QRCode.toDataURL(otpauthUri, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0F1B2E',
      light: '#FFFFFF',
    },
  })
}

/**
 * Compute RFC 6238 6-digit TOTP code using Web Crypto HMAC-SHA1 (used for Local Demo Mode
 * fallback and unit verification against PostgreSQL _sijalur_totp_code).
 */
export async function computeTotpCode(
  secretBase32: string,
  timestampMs: number = Date.now(),
  stepOffset: number = 0
): Promise<string> {
  const keyBytes = decodeBase32(secretBase32)
  const counter = BigInt(Math.floor(timestampMs / 1000 / TOTP_PERIOD_SECONDS) + stepOffset)

  const counterBuffer = new ArrayBuffer(8)
  const view = new DataView(counterBuffer)
  view.setBigUint64(0, counter, false) // big-endian 64-bit unsigned

  const keyCopy = new Uint8Array(keyBytes.length)
  keyCopy.set(keyBytes)

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyCopy.buffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  )

  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, counterBuffer))
  const offset = signature[signature.length - 1] & 0x0f
  const binary =
    ((signature[offset] & 0x7f) << 24) |
    ((signature[offset + 1] & 0xff) << 16) |
    ((signature[offset + 2] & 0xff) << 8) |
    (signature[offset + 3] & 0xff)

  return String(binary % 1_000_000).padStart(6, '0')
}

/**
 * Verify a 6-digit TOTP code across [-1, 0, +1] 30-second windows (+-30s clock tolerance).
 */
export async function verifyTotpCodeLocal(
  secretBase32: string,
  code: string,
  timestampMs: number = Date.now()
): Promise<boolean> {
  const cleanCode = code.replace(/\D/g, '')
  if (cleanCode.length !== 6) return false
  for (const offset of [-1, 0, 1]) {
    const expected = await computeTotpCode(secretBase32, timestampMs, offset)
    if (expected === cleanCode) return true
  }
  return false
}
