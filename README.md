# AegisPay

> **Guardrailed Autonomous x402 Stablecoin Payments + Private ERC-5564 Stealth Receiving on QDay Aevum Testnet (`Chain ID 44005`, `tUSD8`)**

Built for the **QDay Aevum Builder Challenge #1** on DoraHacks — combining **Invoice Payments**, **Confirmation of Payee (CoP)**, **Native AI Assistants**, and **Compliant Private Receiving** into one clean fintech product.

---

## Live Deployed Contracts — QDay Aevum Testnet (`Chain ID 44005`)

| Contract | Address | Explorer |
|---|---|---|
| **Official `tUSD8` Stablecoin (6 decimals)** | `0x456569838f1d43009A91ebA4263147Afd7233483` | [View on Explorer](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| **`PayeeRegistry.sol`** *(Confirmation of Payee + Stealth Meta-Addresses)* | `0x0Cfe36a480C0a8e52fc03b2209615815c78B09B6` | [View on Explorer](https://explorer-test.qday.info/address/0x0Cfe36a480C0a8e52fc03b2209615815c78B09B6) |
| **`StealthAnnouncer.sol`** *(ERC-5564 Announcement Emitter)* | `0x67fCdEc4031f85181ef61486a307CE4a17D1f9ff` | [View on Explorer](https://explorer-test.qday.info/address/0x67fCdEc4031f85181ef61486a307CE4a17D1f9ff) |
| **`PolicyVault.sol`** *(Guardrailed Smart Vault + x402 EIP-712 + Kill Switch)* | `0xda5c50464ADEc71cE4346C77aCB24596541945Bd` | [View on Explorer](https://explorer-test.qday.info/address/0xda5c50464ADEc71cE4346C77aCB24596541945Bd) |

- **Network:** QDay Aevum Testnet (`Chain ID: 44005`)
- **RPC:** `https://rpc-test.qday.info`
- **Faucet:** `https://faucet.qday.info/en`

---

## The Problem AegisPay Solves

Real businesses and global freelancers want to use stablecoins (`tUSD8`), but two massive blockers stop adoption:

1. **AI Agents Cannot Be Trusted with Raw Wallets:** Companies want autonomous agents to pay routine cloud bills, recurring vendor invoices, and API x402 charges hands-free — but a single hallucination, compromised key, or **prompt-injection attack** hidden inside a PDF invoice can drain an unprotected wallet.
2. **Public Blockchains Leak Salaries & Treasury Balances:** Paying a contractor or vendor on a public chain exposes the company's treasury balance and leaks every receiver's net worth and payment history. Traditional mixers pool funds with illicit actors and cause CEX account freezes.

### How AegisPay Solves Both
- **Guardrailed Smart Vault (`PolicyVault.sol`) + Extended Coinbase x402 (`aegis-vault-stealth`):** Businesses deposit `tUSD8` and issue a **scoped session key** with strict on-chain rules (per-bill cap, cumulative budget, session expiry, Confirmation of Payee lock, single-use anti-replay nonces, Human Approval Queue, and a **1-Click Kill Switch**). Even if an LLM falls for a prompt injection, the EVM smart contract blocks the transaction cold.
- **Hands-Free AI Auto-Pilot & Direct Private Send:** Run true autonomous payments (live incoming bill watcher + recurring scheduled auto-pay timer) OR pay anyone directly with **1. Send Privately** (`$0` fee).
- **Compliant Private Receiving (ERC-5564 Stealth + Rust Operator + Auditor View Keys):** Every payout lands in a brand-new one-time stealth address. Receivers scan locally and claim gaslessly via our lightweight **Rust Operator** (`$0` testnet fee, zero gas needed so main wallets are never linked). For taxes & compliance, receivers can share a **Read-Only Auditor View Key** (can verify income, **zero** spending power).

---

## System Architecture

```mermaid
flowchart LR
    Owner["Business Owner (Next.js Dashboard)"] -->|"Caps, Approvals & Kill Switch"| UI["web/ (Next.js + Tailwind)"]
    Payee["Freelancer / Vendor"] -->|"Stealth Inbox, Pay Links & Auditor View Key"| UI

    UI -->|"Direct Stealth Send / Auto-Pilot / x402"| Rust["rust-engine/ (Axum + Alloy + k256)"]
    Rust -->|"Optional Live LLM Parsing"| LLM["Gemini 2.5 Flash (+ Deterministic Fallback)"]
    Rust -->|"HTTP 402 -> EIP-712 Signed X-PAYMENT"| Vault["PolicyVault.sol (Aevum 44005)"]

    Vault -->|"Verify Handle & Stealth Keys"| CoP["PayeeRegistry.sol"]
    Vault -->|"Transfer tUSD8 to 1-Time Stealth Addr"| Token["Official tUSD8 (6 Decimals)"]
    Vault -->|"Emit Ephemeral PubKey + View Tag"| Ann["StealthAnnouncer.sol"]
```

---

## Key Features & Rubric Coverage

- **Smart Contracts (`contracts/` — Solidity `0.8.28`, Paris EVM, OpenZeppelin `v5.1.0`):**
  - `PolicyVault.sol`: Scoped ECDSA session keys, EIP-712 x402 typed authorizations (`nonce`, `validAfter`, `validBefore`), per-tx & total caps, hard recipient binding, trusted facilitator stealth verification, Human-in-the-Loop Approval Queue, and 1-click `revokeSession()` Kill Switch.
  - `PayeeRegistry.sol`: On-chain Confirmation of Payee (CoP) directory mapping handles (`@acme-cloud`, `@alex-design`) to verified identities + 33-byte secp256k1 stealth keys; automatically resets verification if payout details change.
  - `StealthAnnouncer.sol`: Lightweight ERC-5564 announcement emitter with 1-byte view tags for fast scanning.
- **Rust Core Engine (`rust-engine/` — `Axum`, `Alloy`, `k256`, `Tokio`):**
  - Real **secp256k1 ECDH** stealth address derivation, 1-time stealth private key recovery, and **Read-Only Auditor View Key** scanner (`src/stealth.rs`).
  - Genuine **Coinbase x402** HTTP `402 Payment Required` resource server + EIP-712 signer & facilitator (`src/x402.rs`, `src/live_chain.rs`).
  - Live QDay Aevum `44005` on-chain broadcaster (`alloy`) with seamless local Aevum-parity fallback if run offline.
  - AI Invoice Copilot (`gemini-2.5-flash` + offline-safe deterministic Rust fallback + prompt-injection detector).
- **Institutional Dual-Theme Fintech UI (`web/` — Next.js 15 + Tailwind v4):**
  - **Obsidian Quantum Vault (Dark)** & **Mercury Alabaster (Light)** persistent theme switcher synced across all routes.
  - **Executive Overview (`/`)** with live enforcement stream, verified contract registry, and competitive compliance matrix.
  - **4-Workspace Vault Console (`/app`):** `AI Auto-Pilot & x402` (1-click scenarios + 4s hands-free stream + recurring scheduler + Live x402 Inspector), `Direct Stealth Pay`, `Approvals & Policy`, and `Stealth Inbox & Audit` (client-custodied browser key vault, Read-Only CPA Auditor Mode, 1-click CPA Audit CSV export).
  - **Visual Beginner Guide (`/docs`)** with custom annotated SVG diagrams for new crypto users.
  - **Shareable Private Pay Links (`/pay/[handle]`)** with live QR codes.

---

## Security & Attack Verification

All security invariants are verified via automated Foundry & Rust tests:

| Layer | Suite | Result | Attacks & Edge Cases Verified |
|---|---|---|---|
| **Smart Contracts** | `forge test --root contracts -vv` | **16 / 16 passed** (+ 256 fuzz runs) | Prompt-injection unverified payee (`PayeeNotVerified`), payee-hijack redirect (`PayeeRecipientMismatch`), SEC1 compressed pubkey prefix validation (`0x02`/`0x03`), per-tx cap + fuzz (`ExceedsPerTxLimit`), cumulative budget drain (`ExceedsTotalBudget`), x402 nonce replay (`NonceAlreadyUsed`), `validAfter`/`validBefore` & session expiry, 1-click Kill Switch (`SessionRevokedError`), unauthorized stealth facilitator, agent privilege escalation, CoP auto-reset on address change, Human Approval Queue approve/reject, ReentrancyGuard + SafeERC20. |
| **Rust Engine** | `cargo test --manifest-path rust-engine/Cargo.toml` | **5 / 5 passed** | Real secp256k1 stealth roundtrip + Read-Only Auditor View Key scan + stranger rejection; EIP-712 sign/verify + tamper detection; end-to-end HTTP `402` → `200`/`403` x402 flow; defense-in-depth LLM prompt-injection quarantine (`PromptInjectionQuarantined`); non-custodial payee registration key isolation. |
| **Frontend** | `npm run build` (`web/`) | **0 errors, 0 warnings** | Strict TypeScript & production Next.js bundle across `/`, `/app`, `/docs`, and `/pay/[handle]`. |

---

## Quickstart (Run Locally in 30 Seconds)

### Prerequisites
- [Rust & Cargo](https://rustup.rs/) (`1.80+`)
- [Node.js](https://nodejs.org/) (`20+`)
- [Foundry](https://book.getfoundry.sh/) (`forge` — for contract tests/deployment)

### 1. Configure Environment
```bash
cp .env.example .env
# Optional: add GEMINI_API_KEY (free at https://aistudio.google.com) for live LLM parsing.
# Works out-of-the-box even without any keys!
```

### 2. Launch Both Servers
- **Windows 1-Click:** Double-click `start.bat`
- **Manual (2 Terminals):**
  ```bash
  # Terminal 1 — Rust x402 + Stealth Engine (port 8402)
  cargo run --manifest-path rust-engine/Cargo.toml

  # Terminal 2 — Next.js Frontend (port 3000)
  npm --prefix web install
  npm --prefix web run dev
  ```
- Open **http://localhost:3000** (Home), **http://localhost:3000/app** (Live App), **http://localhost:3000/docs** (Visual Guide), or **http://localhost:3000/pay/acme-cloud** (Private Pay Link).

### 3. Run All Security Tests
```bash
# Install Foundry libraries once (forge-std + OpenZeppelin v5.1.0)
mkdir -p contracts/lib
git clone --depth 1 https://github.com/foundry-rs/forge-std contracts/lib/forge-std
git clone --depth 1 --branch v5.1.0 https://github.com/OpenZeppelin/openzeppelin-contracts contracts/lib/openzeppelin-contracts

forge test --root contracts -vv
cargo test --manifest-path rust-engine/Cargo.toml
npm --prefix web run build
```

---

## 1-Click Cloud Hosting (Free Tier: Render + Vercel)

1. **Deploy Rust Engine on [Render](https://render.com) (using `render.yaml`):**
   - Go to **New → Blueprint** and select this GitHub repo.
   - Render automatically detects [`render.yaml`](./render.yaml) and [`rust-engine/Dockerfile`](./rust-engine/Dockerfile), pre-filling all QDay Aevum (`44005`) contract addresses.
   - Paste your optional `FACILITATOR_PRIVATE_KEY` (dedicated testnet burner) and `GEMINI_API_KEY` when prompted, then deploy.
   - Copy your live engine URL (e.g. `https://aegispay-rust-engine.onrender.com`).
2. **Deploy Next.js Website on [Vercel](https://vercel.com):**
   - Import this GitHub repo and set **Root Directory** to `web`.
   - Add one environment variable: `NEXT_PUBLIC_ENGINE_URL` = your Render engine URL.
   - Click **Deploy**.

---

## 2.5-Minute Live Demo Walkthrough (For Judges)

1. **Home (`/`) & Docs (`/docs`):** Show transparent `$0` fee structure, Neon-Yellow Dark/Light toggle, and beginner visual guide.
2. **Direct Private Send (`/app` → Tab 1):** Send `$25 tUSD8` directly to `@acme-cloud` → lands in a brand-new 1-time stealth locker (`$0` fee).
3. **Hands-Free AI Auto-Pilot (`/app` → Tab 2):** Click **Start Auto-Pilot (Bills Arrive Every 4s)** and take hands off the keyboard:
   - Bill 1 (`$35` to `@acme-cloud`): Auto-paid via x402 → expand **Show Technical Proof** to inspect live `HTTP 402` → `EIP-712` → `200 Settled`.
   - Bill 2 (`$120` to `@alex-design`): Paused automatically into **3. Approvals** → approve with 1 click.
   - Bill 3 (`$500` Prompt-Injection Attack): Blocked by `PolicyVault` (`403` / `PayeeNotVerified`) → click **Stop AI (Kill Switch)** to revoke the session key live.
4. **Private Stealth Claim & Auditor View Key (`/app` → Tab 4):** Scan hidden lockers for `@acme-cloud`, click **Claim Gasless** via the Rust Operator, then click **Load @acme-cloud View Key** to demonstrate compliant read-only auditing.

---

## License

MIT
