// Pure-TypeScript Ethereum Keccak-256, secp256k1 ECDH/ECDSA, ERC-5564 Stealth & EIP-712
// Zero external dependencies — runs identically in Vercel Node Serverless & Browsers.

const KECCAK_ROUNDS = 24;
const ROTC = [
  1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44,
];
const PILN = [
  10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1,
];
const RC: bigint[] = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
const MASK64 = 0xffffffffffffffffn;

function rotl64(x: bigint, n: number): bigint {
  return ((x << BigInt(n)) | (x >> BigInt(64 - n))) & MASK64;
}

function keccakF1600(s: bigint[]): void {
  const bc = new Array<bigint>(5);
  for (let round = 0; round < KECCAK_ROUNDS; round++) {
    for (let i = 0; i < 5; i++) {
      bc[i] = s[i] ^ s[i + 5] ^ s[i + 10] ^ s[i + 15] ^ s[i + 20];
    }
    for (let i = 0; i < 5; i++) {
      const t = bc[(i + 4) % 5] ^ rotl64(bc[(i + 1) % 5], 1);
      for (let j = 0; j < 25; j += 5) {
        s[j + i] = (s[j + i] ^ t) & MASK64;
      }
    }
    let t = s[1];
    for (let i = 0; i < 24; i++) {
      const j = PILN[i];
      const tmp = s[j];
      s[j] = rotl64(t, ROTC[i]);
      t = tmp;
    }
    for (let j = 0; j < 25; j += 5) {
      for (let i = 0; i < 5; i++) bc[i] = s[j + i];
      for (let i = 0; i < 5; i++) {
        s[j + i] = (s[j + i] ^ (~bc[(i + 1) % 5] & bc[(i + 2) % 5])) & MASK64;
      }
    }
    s[0] = (s[0] ^ RC[round]) & MASK64;
  }
}

export function keccak256Bytes(input: Uint8Array): Uint8Array {
  const rate = 136; // (1600 - 512) / 8
  const s = new Array<bigint>(25).fill(0n);
  const paddedLen = Math.ceil((input.length + 1) / rate) * rate;
  const buf = new Uint8Array(paddedLen);
  buf.set(input);
  buf[input.length] = 0x01; // Original Keccak-256 domain padding (Ethereum standard)
  buf[paddedLen - 1] |= 0x80;

  for (let offset = 0; offset < paddedLen; offset += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let lane = 0n;
      for (let b = 0; b < 8; b++) {
        lane |= BigInt(buf[offset + i * 8 + b]) << BigInt(8 * b);
      }
      s[i] = (s[i] ^ lane) & MASK64;
    }
    keccakF1600(s);
  }

  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i++) {
    const lane = s[i];
    for (let b = 0; b < 8; b++) {
      out[i * 8 + b] = Number((lane >> BigInt(8 * b)) & 0xffn);
    }
  }
  return out;
}

export function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

export function strip0x(hex: string): string {
  return hex.startsWith("0x") || hex.startsWith("0X") ? hex.slice(2) : hex;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

export function hexToBytes(hexStr: string): Uint8Array {
  const clean = strip0x(hexStr.trim());
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    throw new Error("Invalid hex string");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function keccak256Hex(data: Uint8Array | string): string {
  const bytes = typeof data === "string" ? utf8ToBytes(data) : data;
  return "0x" + bytesToHex(keccak256Bytes(bytes));
}

export function checksumAddress(addrHex: string): string {
  const lower = strip0x(addrHex).toLowerCase().padStart(40, "0");
  const hash = bytesToHex(keccak256Bytes(utf8ToBytes(lower)));
  let out = "0x";
  for (let i = 0; i < 40; i++) {
    out += parseInt(hash[i], 16) >= 8 ? lower[i].toUpperCase() : lower[i];
  }
  return out;
}

// ============================================================================
// secp256k1 Elliptic Curve Arithmetic (Exact BigInt Field & Group Operations)
// ============================================================================
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
const GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;

interface Point {
  x: bigint;
  y: bigint;
}

function mod(a: bigint, m = P): bigint {
  const r = a % m;
  return r >= 0n ? r : r + m;
}

function modPow(base: bigint, exp: bigint, m = P): bigint {
  let result = 1n;
  let b = mod(base, m);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m;
    b = (b * b) % m;
    e >>= 1n;
  }
  return result;
}

function modInv(a: bigint, m = P): bigint {
  let [oldR, r] = [mod(a, m), m];
  let [oldS, s] = [1n, 0n];
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1n) throw new Error("Modular inverse does not exist");
  return mod(oldS, m);
}

function pointAdd(p1: Point | null, p2: Point | null): Point | null {
  if (!p1) return p2;
  if (!p2) return p1;
  if (p1.x === p2.x && p1.y !== p2.y) return null;
  let lam: bigint;
  if (p1.x === p2.x && p1.y === p2.y) {
    if (p1.y === 0n) return null;
    lam = mod(3n * p1.x * p1.x * modInv(2n * p1.y));
  } else {
    lam = mod((p2.y - p1.y) * modInv(p2.x - p1.x));
  }
  const x3 = mod(lam * lam - p1.x - p2.x);
  const y3 = mod(lam * (p1.x - x3) - p1.y);
  return { x: x3, y: y3 };
}

function pointMul(pt: Point, scalar: bigint): Point {
  let k = mod(scalar, N);
  if (k === 0n) throw new Error("Scalar cannot be zero");
  let result: Point | null = null;
  let addend: Point | null = pt;
  while (k > 0n) {
    if (k & 1n) result = pointAdd(result, addend);
    addend = pointAdd(addend, addend);
    k >>= 1n;
  }
  if (!result) throw new Error("Point at infinity");
  return result;
}

function bigintTo32Bytes(v: bigint): Uint8Array {
  const hex = v.toString(16).padStart(64, "0");
  return hexToBytes(hex);
}

function bytesToBigint(b: Uint8Array): bigint {
  if (b.length === 0) return 0n;
  return BigInt("0x" + bytesToHex(b));
}

export function encodeCompressedPubKey(pt: Point): string {
  const prefix = (pt.y & 1n) === 0n ? "02" : "03";
  return "0x" + prefix + pt.x.toString(16).padStart(64, "0");
}

export function decodePubKey(hexStr: string): Point {
  const bytes = hexToBytes(hexStr);
  if (bytes.length === 33 && (bytes[0] === 0x02 || bytes[0] === 0x03)) {
    const x = bytesToBigint(bytes.slice(1));
    if (x <= 0n || x >= P) throw new Error("Public key x out of range");
    const y2 = mod(modPow(x, 3n) + 7n);
    let y = modPow(y2, (P + 1n) / 4n);
    if (mod(y * y) !== y2) throw new Error("Point is not on secp256k1 curve");
    const isOdd = (y & 1n) === 1n;
    const wantOdd = bytes[0] === 0x03;
    if (isOdd !== wantOdd) y = P - y;
    return { x, y };
  }
  if (bytes.length === 65 && bytes[0] === 0x04) {
    const x = bytesToBigint(bytes.slice(1, 33));
    const y = bytesToBigint(bytes.slice(33, 65));
    if (mod(y * y) !== mod(modPow(x, 3n) + 7n)) {
      throw new Error("Uncompressed point not on curve");
    }
    return { x, y };
  }
  throw new Error("Invalid SEC1 public key length or prefix");
}

export function pointToEvmAddress(pt: Point): string {
  const uncompressedNoPrefix = new Uint8Array(64);
  uncompressedNoPrefix.set(bigintTo32Bytes(pt.x), 0);
  uncompressedNoPrefix.set(bigintTo32Bytes(pt.y), 32);
  const hash = keccak256Bytes(uncompressedNoPrefix);
  return checksumAddress("0x" + bytesToHex(hash.slice(12)));
}

export function privateKeyToAddress(privKeyHex: string): string {
  const sk = bytesToBigint(hexToBytes(privKeyHex));
  if (sk <= 0n || sk >= N) throw new Error("Invalid secp256k1 private key");
  const pt = pointMul({ x: GX, y: GY }, sk);
  return pointToEvmAddress(pt);
}

export function randomBytes32(): Uint8Array {
  const buf = new Uint8Array(32);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  for (let i = 0; i < 32; i++) buf[i] = Math.floor(Math.random() * 256);
  return buf;
}

export function generateRandomPrivateKey(): string {
  while (true) {
    const raw = randomBytes32();
    const k = bytesToBigint(raw);
    if (k > 0n && k < N) return "0x" + bytesToHex(raw);
  }
}

// Deterministic recoverable ECDSA signature (65-byte Ethereum [r || s || v(27/28)])
export function signDigestRecoverable(digest32: Uint8Array, privKeyHex: string): string {
  const d = bytesToBigint(hexToBytes(privKeyHex));
  if (d <= 0n || d >= N) throw new Error("Invalid signing key");
  const z = bytesToBigint(digest32) % N;

  for (let counter = 0; counter < 64; counter++) {
    const entropy = new Uint8Array(65);
    entropy.set(bigintTo32Bytes(d), 0);
    entropy.set(digest32, 32);
    entropy[64] = counter;
    const k = mod(bytesToBigint(keccak256Bytes(entropy)), N);
    if (k === 0n) continue;

    const R = pointMul({ x: GX, y: GY }, k);
    const r = R.x % N;
    if (r === 0n) continue;

    let s = mod(modInv(k, N) * (z + r * d), N);
    if (s === 0n) continue;
    let recId = Number(R.y & 1n);
    if (R.x >= N) recId |= 2;

    // EIP-2 low-S normalization
    if (s > N / 2n) {
      s = N - s;
      recId ^= 1;
    }

    const sig = new Uint8Array(65);
    sig.set(bigintTo32Bytes(r), 0);
    sig.set(bigintTo32Bytes(s), 32);
    sig[64] = recId + 27;
    return "0x" + bytesToHex(sig);
  }
  throw new Error("Failed to sign digest");
}

// ============================================================================
// ERC-5564 Stealth Address & Read-Only View-Key Operations
// ============================================================================
export interface StealthBundle {
  spendingPrivKey: string;
  spendingPubKey: string;
  viewingPrivKey: string;
  viewingPubKey: string;
  spendingAddress: string;
}

export function generateStealthBundle(): StealthBundle {
  const spendPriv = generateRandomPrivateKey();
  const viewPriv = generateRandomPrivateKey();
  const spendPt = pointMul({ x: GX, y: GY }, bytesToBigint(hexToBytes(spendPriv)));
  const viewPt = pointMul({ x: GX, y: GY }, bytesToBigint(hexToBytes(viewPriv)));
  return {
    spendingPrivKey: spendPriv,
    spendingPubKey: encodeCompressedPubKey(spendPt),
    viewingPrivKey: viewPriv,
    viewingPubKey: encodeCompressedPubKey(viewPt),
    spendingAddress: pointToEvmAddress(spendPt),
  };
}

export function deriveDemoStealthBundle(seedLabel: string): StealthBundle {
  const spendSeed = keccak256Bytes(utf8ToBytes(`aegispay:spend:${seedLabel}`));
  const viewSeed = keccak256Bytes(utf8ToBytes(`aegispay:view:${seedLabel}`));
  const spendPriv = "0x" + bytesToHex(spendSeed);
  const viewPriv = "0x" + bytesToHex(viewSeed);
  const spendPt = pointMul({ x: GX, y: GY }, bytesToBigint(spendSeed));
  const viewPt = pointMul({ x: GX, y: GY }, bytesToBigint(viewSeed));
  return {
    spendingPrivKey: spendPriv,
    spendingPubKey: encodeCompressedPubKey(spendPt),
    viewingPrivKey: viewPriv,
    viewingPubKey: encodeCompressedPubKey(viewPt),
    spendingAddress: pointToEvmAddress(spendPt),
  };
}

export function deriveStealthAddress(
  spendingPubKeyHex: string,
  viewingPubKeyHex: string,
  invoiceRefHex: string,
  ephemeralPrivHex?: string
): { stealthAddress: string; ephemeralPubKey: string; viewTag: number; metadata: string } {
  const spendPt = decodePubKey(spendingPubKeyHex);
  const viewPt = decodePubKey(viewingPubKeyHex);
  const ephemPriv = ephemeralPrivHex || generateRandomPrivateKey();
  const r = bytesToBigint(hexToBytes(ephemPriv));
  const ephemPt = pointMul({ x: GX, y: GY }, r);

  // ECDH shared secret: S = r * V_pub (33-byte compressed SEC1)
  const sharedPt = pointMul(viewPt, r);
  const sharedCompressed = hexToBytes(encodeCompressedPubKey(sharedPt));
  const hBytes = keccak256Bytes(sharedCompressed);
  const viewTag = hBytes[0];
  const hScalar = mod(bytesToBigint(hBytes), N);

  // P_stealth = M_pub + h * G
  const hG = pointMul({ x: GX, y: GY }, hScalar);
  const stealthPt = pointAdd(spendPt, hG);
  if (!stealthPt) throw new Error("Derived stealth point at infinity");

  const invBytes = hexToBytes(invoiceRefHex);
  const meta = new Uint8Array(1 + invBytes.length);
  meta[0] = viewTag;
  meta.set(invBytes, 1);

  return {
    stealthAddress: pointToEvmAddress(stealthPt),
    ephemeralPubKey: encodeCompressedPubKey(ephemPt),
    viewTag,
    metadata: "0x" + bytesToHex(meta),
  };
}

export function scanStealthWithViewKey<
  T extends { stealthAddress: string; ephemeralPubKey: string; metadata: string }
>(
  viewingPrivKeyHex: string,
  spendingPubKeyHex: string,
  announcements: T[]
): Array<{ announcement: T; sharedSecretHash: string; auditorReadableOnly: boolean }> {
  const v = bytesToBigint(hexToBytes(viewingPrivKeyHex));
  if (v <= 0n || v >= N) throw new Error("Invalid viewing private key");
  const spendPt = decodePubKey(spendingPubKeyHex);

  const matches: Array<{ announcement: T; sharedSecretHash: string; auditorReadableOnly: boolean }> = [];
  for (const ann of announcements) {
    try {
      const ephemPt = decodePubKey(ann.ephemeralPubKey);
      const sharedPt = pointMul(ephemPt, v);
      const hBytes = keccak256Bytes(hexToBytes(encodeCompressedPubKey(sharedPt)));

      const metaBytes = hexToBytes(ann.metadata);
      if (metaBytes.length > 0 && metaBytes[0] !== hBytes[0]) continue;

      const hScalar = mod(bytesToBigint(hBytes), N);
      const stealthPt = pointAdd(spendPt, pointMul({ x: GX, y: GY }, hScalar));
      if (!stealthPt) continue;
      const addr = pointToEvmAddress(stealthPt);
      if (addr.toLowerCase() === ann.stealthAddress.toLowerCase()) {
        matches.push({
          announcement: ann,
          sharedSecretHash: "0x" + bytesToHex(hBytes),
          auditorReadableOnly: true,
        });
      }
    } catch {
      continue;
    }
  }
  return matches;
}

export function deriveStealthPrivateKey(
  spendingPrivKeyHex: string,
  viewingPrivKeyHex: string,
  ephemeralPubKeyHex: string
): { stealthPrivKey: string; stealthAddress: string } {
  const m = bytesToBigint(hexToBytes(spendingPrivKeyHex));
  const v = bytesToBigint(hexToBytes(viewingPrivKeyHex));
  if (m <= 0n || m >= N || v <= 0n || v >= N) {
    throw new Error("Invalid stealth key scalar");
  }
  const ephemPt = decodePubKey(ephemeralPubKeyHex);
  const sharedPt = pointMul(ephemPt, v);
  const hBytes = keccak256Bytes(hexToBytes(encodeCompressedPubKey(sharedPt)));
  const hScalar = mod(bytesToBigint(hBytes), N);
  const pStealth = mod(m + hScalar, N);
  if (pStealth === 0n) throw new Error("Derived zero stealth scalar");

  const privHex = "0x" + bytesToHex(bigintTo32Bytes(pStealth));
  return {
    stealthPrivKey: privHex,
    stealthAddress: privateKeyToAddress(privHex),
  };
}

// ============================================================================
// EIP-712 PaymentAuthorization Signing (Matches PolicyVault.sol Byte-for-Byte)
// ============================================================================
function abiWordAddress(addr: string): Uint8Array {
  const out = new Uint8Array(32);
  out.set(hexToBytes(addr.padStart(40, "0")), 12);
  return out;
}

function abiWordUint(val: bigint | number | string): Uint8Array {
  return bigintTo32Bytes(BigInt(val));
}

function abiWordBytes32(hex32: string): Uint8Array {
  const b = hexToBytes(hex32);
  if (b.length !== 32) {
    const padded = new Uint8Array(32);
    padded.set(b.slice(0, 32), 32 - Math.min(32, b.length));
    return padded;
  }
  return b;
}

function concatBytes(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

export function signEip712PaymentAuth(
  sessionPrivKeyHex: string,
  vaultAddress: string,
  chainId: number,
  auth: {
    sessionSigner: string;
    payeeHandleHash: string;
    recipient: string;
    amountBaseUnits: string;
    invoiceRef: string;
    nonce: string;
    validAfter: number;
    validBefore: number;
    isStealth: boolean;
    ephemeralPubKey: string;
    metadata: string;
  }
): string {
  const domainTypeHash = keccak256Bytes(
    utf8ToBytes(
      "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    )
  );
  const domainSep = keccak256Bytes(
    concatBytes([
      domainTypeHash,
      keccak256Bytes(utf8ToBytes("AegisPayPolicyVault")),
      keccak256Bytes(utf8ToBytes("1")),
      abiWordUint(chainId),
      abiWordAddress(vaultAddress),
    ])
  );

  const authTypeHash = keccak256Bytes(
    utf8ToBytes(
      "PaymentAuthorization(address sessionSigner,bytes32 payeeHandleHash,address recipient,uint256 amount,bytes32 invoiceRef,bytes32 nonce,uint64 validAfter,uint64 validBefore,bool isStealth,bytes32 ephemeralPubKeyHash,bytes32 metadataHash)"
    )
  );

  const ephemBytes = auth.ephemeralPubKey ? hexToBytes(auth.ephemeralPubKey) : new Uint8Array(0);
  const metaBytes = auth.metadata ? hexToBytes(auth.metadata) : new Uint8Array(0);

  const structHash = keccak256Bytes(
    concatBytes([
      authTypeHash,
      abiWordAddress(auth.sessionSigner),
      abiWordBytes32(auth.payeeHandleHash),
      abiWordAddress(auth.recipient),
      abiWordUint(auth.amountBaseUnits),
      abiWordBytes32(auth.invoiceRef),
      abiWordBytes32(auth.nonce),
      abiWordUint(auth.validAfter),
      abiWordUint(auth.validBefore),
      abiWordUint(auth.isStealth ? 1 : 0),
      keccak256Bytes(ephemBytes),
      keccak256Bytes(metaBytes),
    ])
  );

  const preimage = new Uint8Array(66);
  preimage[0] = 0x19;
  preimage[1] = 0x01;
  preimage.set(domainSep, 2);
  preimage.set(structHash, 34);

  const digest = keccak256Bytes(preimage);
  return signDigestRecoverable(digest, sessionPrivKeyHex);
}
