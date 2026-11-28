# AegisPay — Day-by-Day Safe Build Roadmap (Rust + x402 + PolicyVault + Stealth Privacy)

> **Target Network:** QDay Aevum Testnet (`Chain ID: 44005`, RPC: `https://rpc-test.qday.info`)  
> **Official `tUSD8` Token (6 decimals):** `0x456569838f1d43009A91ebA4263147Afd7233483`  
> **Faucet:** `https://faucet.qday.info/en` | **Explorer:** `https://explorer-test.qday.info`

---

## Architecture Split
- **`contracts/` (Solidity + Foundry):** `PayeeRegistry.sol`, `StealthAnnouncer.sol`, `PolicyVault.sol` (deployed on QDay Aevum EVM `44005`).
- **`rust-engine/` (Rust — `axum`, `tokio`, `alloy`, `k256`, `serde`):**
  - Custom x402 Invoice Server (`HTTP 402` + `X-PAYMENT-REQUIRED` / `X-PAYMENT` / `X-PAYMENT-RESPONSE`, scheme `"aegis-vault-stealth"`)
  - AegisPay Facilitator (verifies EIP-712 payloads & settles gaslessly on Aevum)
  - Stealth Crypto Engine (`k256` secp256k1 derivation, announcement scanning, read-only Auditor View Key decryption)
  - Private Claim Operator Relayer (gasless `tUSD8` stealth sweeps)
  - AI Invoice Copilot API (LLM API + deterministic fallback parser + strict validator)
- **`web/` (Next.js + Tailwind CSS + `wagmi`/`viem`):** Fintech dashboard, Live x402 Protocol Inspector, Shareable Private Pay Link (`/pay/[handle]` + QR), and Read-Only Auditor View Key Mode.

---

## Security-First Rulebook (Applies to Every Day)

- **Smart Contracts First, UI Second:** Lock down and attack-test the on-chain vault before wiring UI screens.
- **6-Decimal Discipline:** `tUSD8` uses **6 decimals** (like USDC), not 18.
- **EIP-712 + Replay Protection:** Every signed payment/claim binds `chainId (44005)`, `verifyingContract`, unique `bytes32 nonce`, and `validAfter`/`validBefore` timestamps.
- **CEI + ReentrancyGuard + SafeERC20:** Update state (`spent`, `usedNonces`) *before* every token transfer.
- **Non-Custodial Stealth Keys:** A receiver's spending private key **never** leaves the browser. The Rust Relayer only forwards a cryptographically signed transfer to the receiver's chosen destination.
- **Clean Secret Hygiene:** `.env` / `.env.local` always gitignored; dedicated low-balance testnet burner keys for deployer & facilitator.

---

## 7-Day Careful Build Plan

### Day 1 — Workspace Setup & Smart Contracts (`contracts/`)
- [ ] Verify local toolchain (`forge`, `cargo`, `rustc`, `node`, `git`).
- [ ] Scaffold monorepo (`contracts/`, `rust-engine/`, `web/`) with strict `.gitignore`.
- [ ] Write `PayeeRegistry.sol`, `StealthAnnouncer.sol`, `PolicyVault.sol`, and `MockTUSD8.sol` (6 decimals).
- [ ] Compile with zero warnings and run initial smoke tests.

### Day 2 — Security Testing, Fuzzing & Attack Simulations
- [ ] Write comprehensive Foundry unit + fuzz tests covering:
  - Within-policy stealth payment + announcement emission
  - Over per-tx cap → blocked (`ExceedsPerTxLimit`) & routed to Approval Queue
  - Cumulative budget exhaustion → blocked (`ExceedsTotalBudget`)
  - Unverified / attacker payee → blocked (`PayeeNotVerified`)
  - Replay attack (reused x402 `nonce`) → blocked (`NonceAlreadyUsed`)
  - Expired authorization (`validBefore`) & expired session → blocked
  - Kill Switch (`revokeSession`) → instant revocation
  - Privilege escalation tests (agent cannot withdraw, alter policy, or self-approve)

### Day 3 — Deploy & Verify on QDay Aevum Testnet (`44005`)
- [ ] Fund dedicated testnet deployer + operator wallets via `https://faucet.qday.info/en`.
- [ ] Deploy `PayeeRegistry`, `StealthAnnouncer`, and `PolicyVault` targeting official `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`).
- [ ] Seed sample verified payees (`acme-cloud`, `alex-design`) and verify transactions on `https://explorer-test.qday.info`.
- [ ] Export ABIs & deployed addresses to `rust-engine/` and `web/`.

### Day 4 — Rust Core Engine (`rust-engine/`: Axum + Alloy + k256)
- [ ] Implement secp256k1 stealth derivation, scanning, and read-only **Auditor View Key** decryption (`k256`).
- [ ] Implement real **x402 Invoice Endpoint** (`POST /api/x402/invoice`) returning `HTTP 402` + `X-PAYMENT-REQUIRED` and verifying `X-PAYMENT`.
- [ ] Implement **AegisPay Facilitator** (`POST /api/facilitator/settle`) settling EIP-712 authorizations via `alloy` on Aevum (`44005`).
- [ ] Implement **Private Stealth Claim Relayer** (`POST /api/relayer/claim`) for gasless sweeps.

### Day 5 — Rust AI Invoice Copilot & Prompt-Injection Defense
- [ ] Build `POST /api/copilot/parse` (LLM API + deterministic fallback parser + strict schema validator).
- [ ] Wire 3 reproducible live demo scenarios:
  1. *Routine Invoice* (`35 tUSD8` → auto-settled via x402 to one-time stealth address)
  2. *High-Value Invoice* (`120 tUSD8` → queued for human approval)
  3. *Prompt-Injection Attack* (`500 tUSD8` to attacker → blocked on-chain by `PolicyVault.sol`)

### Day 6 — Fintech Website / Dashboard (`web/`: Next.js + Tailwind + wagmi/viem)
- [ ] Confirm brand palette & visual theme with founder before styling!
- [ ] Build Onboarding Header (Connect Wallet + 1-click "Add QDay Aevum 44005" + Faucet link + `tUSD8` balance).
- [ ] Build 5 core views + 3 high-impact extras:
  - Vault & Guardrails (sliders + prominent **Kill Switch**)
  - AI Copilot + collapsible **Live x402 Protocol Inspector**
  - Human Approval Queue
  - Payees, Private Stealth Inbox & **Read-Only Auditor View Key Mode**
  - On-Chain Audit Trail (with `explorer-test.qday.info` links)
  - Shareable Private Pay Link (`/pay/[handle]` + QR Code)

### Day 7 — End-to-End QA, Security Checklist, Docs & Demo Video
- [ ] Full live testnet QA (desktop + mobile).
- [ ] Final security hygiene check (no secrets, all caps/nonces/revocations verified).
- [ ] Write polished `README.md` with architecture diagrams & deployed contract addresses.
- [ ] Record 2.5-minute demo video and prepare live finalist pitch slides.
