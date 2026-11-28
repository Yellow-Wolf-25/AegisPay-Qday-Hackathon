# AegisPay — Project & Startup Plan

> **Guardrailed Autonomous Stablecoin Payments with Private Stealth Receiving & Confirmation of Payee on QDay Aevum**

---

## 1. Executive Summary

**AegisPay** combines **AI-powered stablecoin accounts payable (AP)** with **ERC-5564-style Private Stealth Receiving** and **on-chain Confirmation of Payee (CoP)** on the **QDay Aevum Testnet** (Chain ID `44005`, `tUSD8`).

- **For Payers (Businesses / DAOs / Individuals):** Deposit `tUSD8` into an on-chain **Policy Vault**, issue a **scoped session key** to an AI payment copilot with strict cryptographic guardrails (per-tx cap, total budget, expiry, verified-payees-only, and a 1-click **Kill Switch**). Even if the AI is tricked by a **prompt-injection attack**, the smart contract enforces the rules at the EVM level.
- **For Receivers (Vendors / Freelancers):** Register a verified handle + **stealth meta-address** in the on-chain Confirmation of Payee registry. Incoming `tUSD8` lands in a **one-time stealth address** so neither the sender nor the public can see the receiver's main wallet or balance. A lightweight **AegisPay Operator Relayer** lets receivers sweep funds privately without leaking their main wallet for gas — at near-zero cost.

---

## 2. Hackathon Rubric Alignment (Aevum Builder Challenge #1)

| Judging Criterion | How AegisPay Nails It |
|---|---|
| **Technical Quality & Platform Integration** | Native Aevum (`44005`) smart-account `PolicyVault`, scoped ECDSA session keys, spend caps, Confirmation of Payee registry, stealth address announcer, and full Foundry test suite. |
| **Safety, Trust & Controls** | Least-privilege session keys, per-tx & cumulative `tUSD8` caps, session expiry, Human-in-the-Loop approval queue, 1-click on-chain Kill Switch, verifiable audit trail, **live prompt-injection defense**, and **user data privacy** via stealth receiving. |
| **Innovation & Originality** | Unifies 3 tracks (*Invoice Payments + Confirmation of Payee + Native AI Assistants*) plus private stealth receiving into one cohesive fintech product. |
| **User Experience & Presentation** | Clean Stripe/Mercury-style dashboard (desktop + mobile), 1-click "Add Aevum Testnet", plain-language Solidity revert messages, and explorer deep-links (`explorer-test.qday.info`). |
| **Demo Clear & Well-Structured** | 3-scenario live testnet walkthrough (Auto-Pay, Human Approval, Prompt-Injection Attack Blocked) + Private Stealth Claim + Kill Switch. |
| **Real-World Utility & Market Potential** | Solves the two biggest blockers to B2B stablecoin adoption: AI treasury safety and on-chain salary/vendor privacy. |

---

## 3. System Architecture

```mermaid
flowchart LR
    User["Business Owner (CFO)"] -->|"Set Caps / Expiry / Kill Switch"| UI["Next.js Fintech Dashboard"]
    Vendor["Vendor / Freelancer"] -->|"Register Handle + Stealth Meta-Address"| UI

    UI -->|"Invoice / Natural Language"| Copilot["AI AP Copilot API"]
    Copilot -->|"Sign with Scoped Session Key"| Vault["PolicyVault.sol (Aevum 44005)"]

    Vault -->|"Verify Handle & Stealth Meta-Address"| CoP["PayeeRegistry.sol"]
    Vault -->|"Transfer tUSD8 to 1-Time Stealth Addr"| Token["tUSD8 Stablecoin"]
    Vault -->|"Emit Ephemeral PubKey"| Announcer["StealthAnnouncer.sol"]

    Vendor -->|"Scan Announcements & Sign Claim"| Relayer["AegisPay Operator Relayer"]
    Relayer -->|"Sponsor tQDAY Gas & Sweep Privately"| Token
```

### 3.1 Smart Contracts (`contracts/` — Solidity + Foundry)
1. **`PayeeRegistry.sol` (Confirmation of Payee + Stealth Meta-Address Registry)**
   - Maps human-readable handles (e.g., `acme-cloud`, `alex-design`) to:
     - Business/Display Name
     - Verification status & attestation metadata
     - Standard payout address *or* ERC-5564-style Stealth Meta-Address (`spendingPubKey`, `viewingPubKey`)
   - Allows `PolicyVault` to verify payees on-chain before releasing `tUSD8`.

2. **`PolicyVault.sol` (Guardrailed Smart Account)**
   - Holds `tUSD8` deposited by the owner.
   - Manages scoped **Session Keys** with on-chain struct:
     - `address signer` (AI agent session key)
     - `uint256 perTxLimit` (max auto-approved `tUSD8` per payment)
     - `uint256 totalLimit` / `uint256 spent` (cumulative session budget)
     - `uint256 expiresAt` (timestamp)
     - `bool requireVerifiedPayee` (enforces `PayeeRegistry` check)
     - `bool revoked` (instant Kill Switch)
   - **Execution Paths:**
     - `executeAgentPayment(...)`: Verifies session signature, expiry, revocation, CoP status, and spend caps. Transfers `tUSD8` directly to the recipient (or one-time stealth address) and emits `PaymentExecuted` + stealth announcement.
     - `queuePaymentForApproval(...)`: When an invoice exceeds `perTxLimit` or targets an unverified payee, queues it on-chain without moving funds; owner calls `approveQueuedPayment(id)` or `rejectQueuedPayment(id)`.
     - `revokeSession(signer)`: 1-click Kill Switch immediately invalidating the agent key.
   - Custom descriptive errors (`ExceedsPerTxLimit`, `ExceedsTotalBudget`, `SessionExpired`, `SessionRevoked`, `PayeeNotVerified`) mapped to plain-language UI alerts.

3. **`StealthAnnouncer.sol` (Lightweight ERC-5564 Announcer)**
   - Emits `Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata)` whenever a private `tUSD8` payment is made.
   - Enables receivers to scan incoming private payments client-side using their viewing key without exposing their main wallet.

### 3.2 Backend Services (`web/src/app/api/`)
1. **AI Invoice Copilot (`/api/copilot`)**
   - Parses pasted text or uploaded invoice files into structured payment intents (`payeeHandle`, `amount`, `invoiceHash`, `memo`).
   - Checks `PayeeRegistry` and `PolicyVault` state on Aevum Testnet.
   - Executes within-policy payments using the active scoped session key, queues over-limit requests, and transparently surfaces blocked attempts (including prompt-injection tests).
2. **AegisPay Operator Relayer (`/api/relayer/claim`)**
   - Accepts a receiver's signed meta-transaction / permit from a one-time stealth address.
   - Pays the tiny `tQDAY` gas fee on Aevum Testnet and forwards `tUSD8` to the receiver's chosen destination — preventing the receiver from ever leaking their main wallet by funding the stealth address with gas.

### 3.3 Frontend (`web/` — Next.js, Tailwind CSS, wagmi, viem)
- **Onboarding:** One-click "Add QDay Aevum Testnet (`44005`)" via `wallet_addEthereumChain` + `tQDAY`/`tUSD8` faucet helper.
- **Tab 1 — Vault & Guardrails:** `tUSD8` balance, deposit/withdraw, policy sliders (per-tx cap, total budget, expiry, CoP toggle), active session key badge, and prominent **Kill Switch**.
- **Tab 2 — AI Invoice Copilot:** Chat/upload interface + 3 one-click live demo presets:
  1. *Routine Invoice* (`35 tUSD8` to verified stealth vendor → auto-paid)
  2. *High-Value Invoice* (`120 tUSD8` → routed to Approval Queue)
  3. *Prompt-Injection Attack* (hidden instruction to send `500 tUSD8` to attacker → blocked on-chain!)
- **Tab 3 — Approval Queue:** Pending high-value/unverified payments with plain-language risk breakdown and 1-click Approve/Reject.
- **Tab 4 — Payees & Private Stealth Inbox:** Register verified handle + stealth keys; scan incoming stealth payments; 1-click **Private Sweep via Operator**.
- **Tab 5 — On-Chain Audit Trail:** Real-time feed of executed, queued, blocked, and revoked events with direct `explorer-test.qday.info` transaction links.

---

## 4. Build Roadmap

- [ ] **Phase 1 — Repo & Smart Contracts**
  - Initialize workspace (`contracts/` with Foundry, `web/` with Next.js + Tailwind + wagmi/viem).
  - Write `PayeeRegistry.sol`, `StealthAnnouncer.sol`, `PolicyVault.sol`, and a local `MockTUSD8.sol` for unit tests.
  - Write comprehensive Foundry unit & edge-case tests (spend caps, expiry, revocation, unverified payee rejection, stealth announcement, reentrancy).
- [ ] **Phase 2 — Aevum Testnet Deployment**
  - Fund deployer wallet with `tQDAY` & `tUSD8` on Aevum Testnet (`https://rpc-test.qday.info`, Chain ID `44005`).
  - Deploy contracts targeting the real Aevum `tUSD8` token address and verify on `https://explorer-test.qday.info`.
- [ ] **Phase 3 — Stealth Crypto, Relayer & AI Copilot**
  - Implement secp256k1 stealth address derivation & client-side announcement scanner.
  - Build Operator Relayer API for gasless stealth sweeps.
  - Build AI Invoice Copilot API with structured parsing and scoped session-key execution.
- [ ] **Phase 4 — Fintech UI & End-to-End Integration**
  - Build all 5 dashboard tabs with clean fintech styling and mobile responsiveness.
  - Wire up live Aevum Testnet reads/writes, plain-language error handling, and the 3 one-click demo presets.
- [ ] **Phase 5 — Submission Polish**
  - End-to-end QA on live Aevum Testnet.
  - Write comprehensive `README.md` with architecture diagrams, deployed contract addresses, and setup instructions.
  - Record crisp 2.5-minute demo video and prepare live finalist pitch deck.

---

## 5. Live Demo Script (2.5 Minutes)

1. **Hook (20s):** Businesses want AI agents to automate stablecoin invoices, and vendors want private payments — but giving an AI a raw key is dangerous, and public wallets leak every salary and vendor payment.
2. **Setup (25s):** Connect to QDay Aevum (`44005`), show `tUSD8` Vault with `50 tUSD8` per-tx cap, `200 tUSD8` budget, CoP-only ON, and active scoped session key.
3. **Scenario 1 — Auto-Pay + Stealth Privacy (35s):** Submit `35 tUSD8` invoice from verified vendor `acme-cloud`. AI pays automatically to a one-time stealth address. Switch to Vendor Inbox → show funds arrived privately (main wallet never exposed) → 1-click gasless sweep via Operator Relayer.
4. **Scenario 2 — Human-in-the-Loop (25s):** Submit `120 tUSD8` invoice. Agent respects policy and queues it; owner approves with 1 click.
5. **Scenario 3 — Prompt Injection Defense + Kill Switch (35s):** Submit poisoned invoice telling AI to drain `500 tUSD8` to an attacker. Smart contract rejects it on-chain → red alert + audit log → hit **Kill Switch** to revoke the session key instantly.
6. **Close (10s):** Open-source, deployed live on Aevum Testnet, ready for QDay Mainnet.

---

## 6. Post-Hackathon: Turning AegisPay into a Real Company

### Why This Can Be a Real Business
B2B stablecoin volume is exploding, but real companies hesitate because of two unsolved problems:
1. **Radical Transparency Hurts Businesses:** Paying suppliers or employees on public chains leaks payroll, margins, and vendor relationships to competitors.
2. **Autonomous Finance Needs Hard Guardrails:** AI agents are taking over accounts payable, SaaS billing, and API micro-payments, but CFOs will never trust LLM prompts alone to guard company money.

### How to Stand Out in the Market (Your Unfair Advantages)
1. **Compliant Privacy ("Selective Disclosure" via View Keys):**
   - Mixers and pure-privacy tools get blocked by banks and regulators.
   - Stealth addresses with **read-only View Keys** keep payments 100% private from competitors and the public, while letting companies hand a single view key to auditors, accountants, or tax software for instant compliance.
2. **Flat B2B SaaS Pricing Instead of Heavy Protocol Fees:**
   - Competitors charge 0.3%–1% per private transfer. Running your own lightweight operator/paymaster lets you charge a predictable B2B SaaS fee (e.g., `$49–$299/mo` for team policies, AI AP automation, and private payroll) with near-zero transfer markup.
3. **ERP & Accounting Integrations (The Real Moat):**
   - Auto-syncing encrypted invoices, CoP proofs, and view-key audit trails directly into **QuickBooks, Xero, and NetSuite** makes the product sticky for real finance teams.
4. **Post-Quantum + Multi-Chain Distribution:**
   - Leverage QDay's **Mainnet Builder Program** for early grants, liquidity, and the institutional "quantum-safe treasury" narrative — then expand the exact same Policy Vault + Stealth Rail to Base, Arbitrum, and Solana where B2B USDC/USDT volume already lives.
