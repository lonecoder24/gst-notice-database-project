/**
 * utils/security.ts
 * Centralised cryptographic helpers — uses the browser's built-in SubtleCrypto
 * so no extra npm packages are required.
 */

// ── Encoding helpers ────────────────────────────────────────────────────────

function bufToHex(buf: ArrayBuffer | Uint8Array): string {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    return Array.from(bytes)
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}


function hexToBuf(hex: string): Uint8Array {
    const pairs = hex.match(/.{1,2}/g) ?? [];
    return new Uint8Array(pairs.map(b => parseInt(b, 16)));
}

// ── Key generation ──────────────────────────────────────────────────────────

/** Generate a cryptographically-random hex string (default 32 bytes = 64 hex chars) */
export function generateRandomHex(bytes = 32): string {
    const arr = new Uint8Array(bytes);
    crypto.getRandomValues(arr);
    return bufToHex(arr.buffer);
}

/** Alias: 16-byte salt for password hashing */
export const generateSalt = () => generateRandomHex(16);

/** Alias: 32-byte key for LAN sync access */
export const generateAccessKey = () => generateRandomHex(32);

/** Alias: 32-byte opaque session token stored in localStorage instead of User object */
export const generateSessionToken = () => generateRandomHex(32);

// ── Password hashing ────────────────────────────────────────────────────────

/**
 * Pure-JS SHA-256 — used as fallback when crypto.subtle is unavailable
 * (i.e. non-HTTPS, non-localhost contexts such as accessing the Vite dev server
 * via a LAN IP over plain HTTP). The Electron packaged build always has SubtleCrypto.
 * This implementation is RFC 6234 compliant and deterministic, so seed and login
 * always produce the same hash on the same device regardless of context.
 */
function sha256Sync(message: string): string {
    const K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const enc = new TextEncoder().encode(message);
    const len = enc.length;
    const bitLen = len * 8;
    const padLen = ((len + 9 + 63) & ~63);
    const buf = new Uint8Array(padLen);
    buf.set(enc);
    buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 4, bitLen & 0xffffffff, false);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 2 ** 32), false);
    for (let i = 0; i < padLen; i += 64) {
        const W: number[] = [];
        for (let t = 0; t < 16; t++) W[t] = dv.getUint32(i + t * 4, false);
        for (let t = 16; t < 64; t++) {
            const s0 = ((W[t - 15] >>> 7) | (W[t - 15] << 25)) ^ ((W[t - 15] >>> 18) | (W[t - 15] << 14)) ^ (W[t - 15] >>> 3);
            const s1 = ((W[t - 2] >>> 17) | (W[t - 2] << 15)) ^ ((W[t - 2] >>> 19) | (W[t - 2] << 13)) ^ (W[t - 2] >>> 10);
            W[t] = (W[t - 16] + s0 + W[t - 7] + s1) >>> 0;
        }
        let [a, b, c, d, e, f, g, h2] = H;
        for (let t = 0; t < 64; t++) {
            const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
            const ch = (e & f) ^ (~e & g);
            const tmp1 = (h2 + S1 + ch + K[t] + W[t]) >>> 0;
            const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
            const maj = (a & b) ^ (a & c) ^ (b & c);
            const tmp2 = (S0 + maj) >>> 0;
            h2 = g; g = f; f = e; e = (d + tmp1) >>> 0; d = c; c = b; b = a; a = (tmp1 + tmp2) >>> 0;
        }
        H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
        H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h2) >>> 0;
    }
    return H.map(n => n.toString(16).padStart(8, '0')).join('');
}

/** True when SubtleCrypto is available (HTTPS, localhost, or Electron). */
export const isSecureContext = (): boolean =>
    typeof crypto !== 'undefined' && crypto.subtle != null;

/**
 * Hash a plaintext password with a per-user salt.
 * Uses SubtleCrypto (SHA-256) when available (Electron + HTTPS);
 * falls back to a pure-JS SHA-256 for plain-HTTP LAN dev-server access.
 * Format: SHA-256(`${salt}:${password}`) → hex string
 */
export async function hashPassword(password: string, salt: string): Promise<string> {
    const input = `${salt}:${password}`;
    if (isSecureContext()) {
        const data = new TextEncoder().encode(input);
        const hashBuf = await crypto.subtle.digest('SHA-256', data);
        return bufToHex(hashBuf);
    }
    // Non-secure context fallback (Vite dev over LAN HTTP)
    return sha256Sync(input);
}

/**
 * Verify a plaintext password against a stored hash.
 * Returns true if the password matches.
 */
export async function verifyPassword(password: string, salt: string, storedHash: string): Promise<boolean> {
    const computed = await hashPassword(password, salt);
    // Constant-time comparison to prevent timing attacks
    if (computed.length !== storedHash.length) return false;
    let diff = 0;
    for (let i = 0; i < computed.length; i++) {
        diff |= computed.charCodeAt(i) ^ storedHash.charCodeAt(i);
    }
    return diff === 0;
}

// ── AES-GCM encryption (for sensitive data at rest) ────────────────────────

/** Derive an AES-GCM CryptoKey from a hex key string */
async function importAesKey(hexKey: string): Promise<CryptoKey> {
    const keyBytes = hexToBuf(hexKey.slice(0, 64)); // 32 bytes = 256-bit key
    return crypto.subtle.importKey(
        'raw',
        keyBytes.buffer as ArrayBuffer, // cast avoids SharedArrayBuffer overload issue
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt']
    );
}


/**
 * Encrypt a JSON-serialisable value with AES-GCM.
 * Returns a base64-encoded string: `iv:ciphertext` (both base64).
 */
export async function encryptJson(value: unknown, hexKey: string): Promise<string> {
    const key = await importAesKey(hexKey);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(value));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
    const ivB64 = btoa(String.fromCharCode(...iv));
    const dataB64 = btoa(String.fromCharCode(...new Uint8Array(encrypted)));
    return `${ivB64}:${dataB64}`;
}

/**
 * Decrypt a value previously encrypted with `encryptJson`.
 */
export async function decryptJson<T = unknown>(cipher: string, hexKey: string): Promise<T> {
    const [ivB64, dataB64] = cipher.split(':');
    const iv = Uint8Array.from(atob(ivB64), c => c.charCodeAt(0));
    const data = Uint8Array.from(atob(dataB64), c => c.charCodeAt(0));
    const key = await importAesKey(hexKey);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return JSON.parse(new TextDecoder().decode(decrypted)) as T;
}

// ── Login brute-force guard (in-memory, per session) ───────────────────────

const LOCKOUT_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000; // 30 seconds

interface LoginState {
    attempts: number;
    lockedUntil: number; // epoch ms, 0 = not locked
}

const loginState: Record<string, LoginState> = {}; // keyed by username (lowercased)

export function recordFailedAttempt(username: string): { locked: boolean; remainingMs: number } {
    const key = username.toLowerCase();
    if (!loginState[key]) loginState[key] = { attempts: 0, lockedUntil: 0 };
    const state = loginState[key];

    // Already locked?
    if (state.lockedUntil > Date.now()) {
        return { locked: true, remainingMs: state.lockedUntil - Date.now() };
    }

    state.attempts += 1;
    if (state.attempts >= LOCKOUT_ATTEMPTS) {
        state.lockedUntil = Date.now() + LOCKOUT_MS;
        state.attempts = 0;
        return { locked: true, remainingMs: LOCKOUT_MS };
    }
    return { locked: false, remainingMs: 0 };
}

export function isLockedOut(username: string): { locked: boolean; remainingMs: number } {
    const key = username.toLowerCase();
    const state = loginState[key];
    if (!state || state.lockedUntil <= Date.now()) return { locked: false, remainingMs: 0 };
    return { locked: true, remainingMs: state.lockedUntil - Date.now() };
}

export function clearLoginAttempts(username: string): void {
    delete loginState[username.toLowerCase()];
}
