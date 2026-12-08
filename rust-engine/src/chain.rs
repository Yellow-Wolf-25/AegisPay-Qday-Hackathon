use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::stealth::{
    derive_demo_stealth_bundle, derive_stealth_address, keccak256, StealthAnnouncementRecord,
    StealthKeyBundle,
};
use crate::x402::{
    compute_handle_hash_hex, format_base_units_to_tusd8, parse_tusd8_to_base_units,
    verify_payment_authorization_sig, X402PaymentHeaderPayload, X402SettlementResponse,
    AEVUM_CHAIN_ID, OFFICIAL_TUSD8_ADDRESS, X402_SCHEME_AEGIS_STEALTH,
};

pub fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PayeeRecord {
    pub handle: String,
    pub handle_hash: String,
    pub display_name: String,
    pub payout_address: String,
    pub spending_pub_key: String,
    pub viewing_pub_key: String,
    pub verified: bool,
    pub active: bool,
    pub is_sandbox_demo: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub demo_viewing_priv_key: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub demo_spending_priv_key: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionPolicyState {
    pub signer: String,
    pub per_tx_limit_units: u128,
    pub total_limit_units: u128,
    pub spent_units: u128,
    pub expires_at: u64,
    pub require_verified_payee: bool,
    pub active: bool,
    pub revoked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QueuedApprovalItem {
    pub id: u64,
    pub payee_handle: String,
    pub payee_display_name: String,
    pub recipient: String,
    pub amount_units: u128,
    pub amount_display: String,
    pub invoice_ref: String,
    pub memo: String,
    pub is_stealth: bool,
    pub ephemeral_pub_key: String,
    pub metadata: String,
    pub reason: String,
    pub status: String,
    pub created_at: u64,
    pub tx_hash: Option<String>,
    pub is_live_tx: bool,
    pub explorer_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditLogEntry {
    pub id: String,
    pub timestamp: u64,
    pub event_type: String,
    pub severity: String,
    pub title: String,
    pub detail: String,
    pub payee_handle: String,
    pub amount_display: String,
    pub tx_hash: Option<String>,
    pub is_live_tx: bool,
    pub explorer_url: Option<String>,
    pub explorer_label: Option<String>,
}

#[derive(Debug, Clone)]
pub struct EngineConfig {
    pub rpc_url: String,
    pub chain_id: u64,
    pub tusd8_address: String,
    pub policy_vault_address: String,
    pub payee_registry_address: String,
    pub stealth_announcer_address: String,
    pub facilitator_private_key: Option<String>,
    pub session_private_key: String,
    pub gemini_api_key: Option<String>,
}

impl EngineConfig {
    pub fn from_env() -> Self {
        let _ = dotenvy::dotenv();
        let _ = dotenvy::from_filename("../.env");
        Self {
            rpc_url: std::env::var("AEVUM_RPC_URL")
                .unwrap_or_else(|_| "https://rpc-test.qday.info".into()),
            chain_id: std::env::var("AEVUM_CHAIN_ID")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(AEVUM_CHAIN_ID),
            tusd8_address: std::env::var("TUSD8_ADDRESS")
                .unwrap_or_else(|_| OFFICIAL_TUSD8_ADDRESS.into()),
            policy_vault_address: std::env::var("POLICY_VAULT_ADDRESS")
                .unwrap_or_else(|_| "0xda5c50464ADEc71cE4346C77aCB24596541945Bd".into()),
            payee_registry_address: std::env::var("PAYEE_REGISTRY_ADDRESS")
                .unwrap_or_else(|_| "0x0Cfe36a480C0a8e52fc03b2209615815c78B09B6".into()),
            stealth_announcer_address: std::env::var("STEALTH_ANNOUNCER_ADDRESS")
                .unwrap_or_else(|_| "0x67fCdEc4031f85181ef61486a307CE4a17D1f9ff".into()),
            facilitator_private_key: std::env::var("FACILITATOR_PRIVATE_KEY")
                .ok()
                .filter(|k| !k.trim().is_empty() && !k.ends_with("0000000000000000")),
            session_private_key: std::env::var("SESSION_PRIVATE_KEY").unwrap_or_else(|_| {
                "0x00000000000000000000000000000000000000000000000000000000000a11ce".into()
            }),
            gemini_api_key: std::env::var("GEMINI_API_KEY")
                .ok()
                .filter(|k| !k.trim().is_empty()),
        }
    }

    pub fn is_live_chain(&self) -> bool {
        self.facilitator_private_key.is_some()
            && self.policy_vault_address != "0x1111111111111111111111111111111111111111"
    }

    pub fn verified_explorer_url(&self, tx_hash: &str, is_live_tx: bool, contract_override: Option<&str>) -> String {
        if is_live_tx {
            format!("https://explorer-test.qday.info/tx/{tx_hash}")
        } else {
            let addr = contract_override.unwrap_or(&self.policy_vault_address);
            format!("https://explorer-test.qday.info/address/{addr}")
        }
    }
}

pub struct VaultEngineState {
    pub config: EngineConfig,
    pub vault_balance_units: u128,
    pub session: SessionPolicyState,
    pub payees: HashMap<String, PayeeRecord>,
    pub used_nonces: HashSet<String>,
    pub settled_invoices: HashSet<String>,
    pub announcements: Vec<StealthAnnouncementRecord>,
    pub queue: Vec<QueuedApprovalItem>,
    pub audit_log: Vec<AuditLogEntry>,
    pub next_queue_id: u64,
}

impl VaultEngineState {
    pub fn new(config: EngineConfig) -> Self {
        let session_signer: alloy::signers::local::PrivateKeySigner = config
            .session_private_key
            .parse()
            .expect("valid session private key");

        let acme_keys: StealthKeyBundle = derive_demo_stealth_bundle("acme-cloud");
        let alex_keys: StealthKeyBundle = derive_demo_stealth_bundle("alex-design");

        let mut payees = HashMap::new();
        payees.insert(
            "acme-cloud".into(),
            PayeeRecord {
                handle: "acme-cloud".into(),
                handle_hash: compute_handle_hash_hex("acme-cloud"),
                display_name: "Acme Cloud Infrastructure Inc.".into(),
                payout_address: acme_keys.spending_address.clone(),
                spending_pub_key: acme_keys.spending_pub_key.clone(),
                viewing_pub_key: acme_keys.viewing_pub_key.clone(),
                verified: true,
                active: true,
                is_sandbox_demo: true,
                demo_viewing_priv_key: Some(acme_keys.viewing_priv_key.clone()),
                demo_spending_priv_key: Some(acme_keys.spending_priv_key.clone()),
            },
        );
        payees.insert(
            "alex-design".into(),
            PayeeRecord {
                handle: "alex-design".into(),
                handle_hash: compute_handle_hash_hex("alex-design"),
                display_name: "Alex Rivera Design Studio".into(),
                payout_address: alex_keys.spending_address.clone(),
                spending_pub_key: alex_keys.spending_pub_key.clone(),
                viewing_pub_key: alex_keys.viewing_pub_key.clone(),
                verified: true,
                active: true,
                is_sandbox_demo: true,
                demo_viewing_priv_key: Some(alex_keys.viewing_priv_key.clone()),
                demo_spending_priv_key: Some(alex_keys.spending_priv_key.clone()),
            },
        );

        let now = now_unix();
        let vault_url = format!(
            "https://explorer-test.qday.info/address/{}",
            config.policy_vault_address
        );
        Self {
            config,
            vault_balance_units: 1_000_000_000,
            session: SessionPolicyState {
                signer: format!("{:#x}", session_signer.address()),
                per_tx_limit_units: 50_000_000,
                total_limit_units: 200_000_000,
                spent_units: 0,
                expires_at: now + 86_400,
                require_verified_payee: true,
                active: true,
                revoked: false,
            },
            payees,
            used_nonces: HashSet::new(),
            settled_invoices: HashSet::new(),
            announcements: Vec::new(),
            queue: Vec::new(),
            audit_log: vec![AuditLogEntry {
                id: "audit-init".into(),
                timestamp: now,
                event_type: "POLICY_READY".into(),
                severity: "info".into(),
                title: "PolicyVault Guardrails Armed".into(),
                detail: "Scoped AI session active: 50.00 tUSD8 per-bill cap, 200.00 tUSD8 budget, Confirmation of Payee enforced.".into(),
                payee_handle: "system".into(),
                amount_display: "1000.00 tUSD8".into(),
                tx_hash: None,
                is_live_tx: false,
                explorer_url: Some(vault_url),
                explorer_label: Some("Inspect PolicyVault".into()),
            }],
            next_queue_id: 1,
        }
    }

    pub fn push_audit(
        &mut self,
        event_type: &str,
        severity: &str,
        title: &str,
        detail: String,
        payee_handle: &str,
        amount_display: String,
        tx_hash: Option<String>,
        is_live_tx: bool,
        contract_override: Option<&str>,
    ) {
        let (explorer_url, explorer_label) = match tx_hash.as_ref() {
            Some(h) if is_live_tx => (
                Some(format!("https://explorer-test.qday.info/tx/{h}")),
                Some("View Live Aevum Tx".into()),
            ),
            Some(_) => {
                let addr = contract_override.unwrap_or(&self.config.policy_vault_address);
                (
                    Some(format!("https://explorer-test.qday.info/address/{addr}")),
                    Some("Inspect Verified Contract".into()),
                )
            }
            None => (None, None),
        };

        self.audit_log.insert(
            0,
            AuditLogEntry {
                id: format!("audit-{}", self.audit_log.len() + 1),
                timestamp: now_unix(),
                event_type: event_type.into(),
                severity: severity.into(),
                title: title.into(),
                detail,
                payee_handle: payee_handle.into(),
                amount_display,
                tx_hash,
                is_live_tx,
                explorer_url,
                explorer_label,
            },
        );
    }

    pub fn verify_and_settle_x402(
        &mut self,
        payload: &X402PaymentHeaderPayload,
        live_tx_hash: Option<String>,
    ) -> Result<X402SettlementResponse, (String, String)> {
        let now = now_unix();
        let amount_units: u128 = payload
            .amount_base_units
            .parse()
            .map_err(|_| ("InvalidAmount".into(), "Payment amount is invalid.".into()))?;
        let amount_display = format!("{} tUSD8", format_base_units_to_tusd8(amount_units));

        if now < payload.valid_after {
            return Err(("AuthorizationNotYetValid".into(), "x402 authorization is not yet valid.".into()));
        }
        if now > payload.valid_before {
            return Err(("AuthorizationExpired".into(), "x402 authorization window has expired.".into()));
        }
        if self.used_nonces.contains(&payload.nonce) {
            return Err(("NonceAlreadyUsed".into(), "Replay attack blocked: x402 nonce was already spent.".into()));
        }
        let invoice_key = format!(
            "{}:{}",
            payload.payee_handle_hash.to_lowercase(),
            payload.invoice_ref.to_lowercase()
        );
        if self.settled_invoices.contains(&invoice_key) {
            return Err((
                "DuplicateInvoice".into(),
                "Duplicate invoice blocked: this invoice reference has already been paid.".into(),
            ));
        }

        if !self.session.active {
            return Err(("SessionNotFound".into(), "No active AI session key configured.".into()));
        }
        if self.session.revoked {
            self.push_audit(
                "BLOCKED",
                "danger",
                "Blocked — Kill Switch Active",
                "Agent attempted payment while session key is permanently revoked.".into(),
                &payload.payee_handle,
                amount_display,
                None,
                false,
                None,
            );
            return Err((
                "SessionRevokedError".into(),
                "Blocked on-chain: AI session key was revoked by the Kill Switch.".into(),
            ));
        }
        if now > self.session.expires_at {
            return Err(("SessionExpired".into(), "AI session key has expired.".into()));
        }

        let sig_ok = verify_payment_authorization_sig(
            &self.config.policy_vault_address,
            self.config.chain_id,
            payload,
        )
        .unwrap_or(false);
        if !sig_ok {
            return Err(("InvalidSignature".into(), "EIP-712 session signature verification failed.".into()));
        }

        if amount_units > self.session.per_tx_limit_units {
            let msg = format!(
                "Blocked by PolicyVault: {} exceeds per-transaction cap of {} tUSD8.",
                amount_display,
                format_base_units_to_tusd8(self.session.per_tx_limit_units)
            );
            self.push_audit(
                "BLOCKED",
                "danger",
                "Blocked — Exceeds Per-Tx Cap",
                msg.clone(),
                &payload.payee_handle,
                amount_display,
                None,
                false,
                None,
            );
            return Err(("ExceedsPerTxLimit".into(), msg));
        }

        let remaining = self.session.total_limit_units.saturating_sub(self.session.spent_units);
        if amount_units > remaining {
            let msg = format!(
                "Blocked by PolicyVault: {} exceeds remaining session budget of {} tUSD8.",
                amount_display,
                format_base_units_to_tusd8(remaining)
            );
            self.push_audit(
                "BLOCKED",
                "danger",
                "Blocked — Exceeds Session Budget",
                msg.clone(),
                &payload.payee_handle,
                amount_display,
                None,
                false,
                None,
            );
            return Err(("ExceedsTotalBudget".into(), msg));
        }

        if self.session.require_verified_payee {
            let payee = self.payees.get(&payload.payee_handle);
            let is_verified = payee.map(|p| p.active && p.verified).unwrap_or(false);
            if !is_verified {
                let msg = format!(
                    "Blocked by Confirmation of Payee: '{}' is NOT a verified payee in PayeeRegistry.",
                    payload.payee_handle
                );
                self.push_audit(
                    "BLOCKED",
                    "danger",
                    "Blocked — Unverified Payee (CoP)",
                    msg.clone(),
                    &payload.payee_handle,
                    amount_display,
                    None,
                    false,
                    None,
                );
                return Err(("PayeeNotVerified".into(), msg));
            }
            if !payload.is_stealth {
                if let Some(p) = payee {
                    if !payload.recipient.eq_ignore_ascii_case(&p.payout_address) {
                        return Err((
                            "PayeeRecipientMismatch".into(),
                            "Recipient address does not match verified PayeeRegistry payout address.".into(),
                        ));
                    }
                }
            }
        }

        if amount_units > self.vault_balance_units {
            return Err((
                "InsufficientVaultBalance".into(),
                "PolicyVault does not have enough tUSD8 balance.".into(),
            ));
        }

        self.used_nonces.insert(payload.nonce.clone());
        self.settled_invoices.insert(invoice_key);
        self.session.spent_units += amount_units;
        self.vault_balance_units -= amount_units;

        let is_live_tx = live_tx_hash.is_some();
        let tx_hash = live_tx_hash.unwrap_or_else(|| {
            format!(
                "0x{}",
                hex::encode(keccak256(
                    format!("aegispay:eip712-receipt:{}:{}:{}", payload.nonce, payload.recipient, now).as_bytes()
                ))
            )
        });
        let explorer_url = self.config.verified_explorer_url(&tx_hash, is_live_tx, None);

        if payload.is_stealth {
            let ann_explorer = self.config.verified_explorer_url(
                &tx_hash,
                is_live_tx,
                Some(&self.config.stealth_announcer_address),
            );
            self.announcements.insert(
                0,
                StealthAnnouncementRecord {
                    id: format!("ann-{}", self.announcements.len() + 1),
                    stealth_address: payload.recipient.clone(),
                    ephemeral_pub_key: payload.ephemeral_pub_key.clone(),
                    metadata: payload.metadata.clone(),
                    amount_tusd8: format_base_units_to_tusd8(amount_units),
                    invoice_ref: payload.invoice_ref.clone(),
                    payee_handle: payload.payee_handle.clone(),
                    tx_hash: tx_hash.clone(),
                    is_live_tx,
                    explorer_url: ann_explorer,
                    timestamp: now,
                    claimed: false,
                },
            );
        }

        let announcer_addr = self.config.stealth_announcer_address.clone();
        self.push_audit(
            "EXECUTED",
            "success",
            "x402 Private Stealth Settlement Confirmed",
            format!(
                "Settled {} to verified payee '@{}' via one-time stealth locker {} ({}).",
                amount_display,
                payload.payee_handle,
                payload.recipient,
                if is_live_tx { "Live QDay Aevum Tx" } else { "Signed EIP-712 Aevum-Parity Proof" }
            ),
            &payload.payee_handle,
            amount_display.clone(),
            Some(tx_hash.clone()),
            is_live_tx,
            Some(&announcer_addr),
        );

        Ok(X402SettlementResponse {
            success: true,
            scheme: X402_SCHEME_AEGIS_STEALTH.into(),
            network: format!("eip155:{}", self.config.chain_id),
            tx_hash,
            is_live_on_chain: is_live_tx,
            explorer_url,
            recipient_stealth_address: payload.recipient.clone(),
            amount_display,
            settled_via: if is_live_tx {
                "QDay Aevum Testnet (Live On-Chain Tx)".into()
            } else {
                "AegisPay Facilitator (Signed EIP-712 Parity Proof)".into()
            },
            gas_sponsored_by_operator: true,
        })
    }

    pub fn queue_over_limit_payment(
        &mut self,
        payee_handle: &str,
        amount_str: &str,
        invoice_ref: &str,
        memo: &str,
        reason: &str,
    ) -> Result<QueuedApprovalItem, String> {
        let amount_units = parse_tusd8_to_base_units(amount_str)?;
        let amount_display = format!("{} tUSD8", format_base_units_to_tusd8(amount_units));

        let (display_name, recipient, is_stealth, ephem, meta) =
            if let Some(payee) = self.payees.get(payee_handle) {
                let derived = derive_stealth_address(
                    &payee.spending_pub_key,
                    &payee.viewing_pub_key,
                    invoice_ref,
                )
                .map_err(|e| e.to_string())?;
                (
                    payee.display_name.clone(),
                    derived.stealth_address,
                    true,
                    derived.ephemeral_pub_key,
                    derived.metadata,
                )
            } else {
                (
                    "Unverified Payee".into(),
                    "0x000000000000000000000000000000000000dEaD".into(),
                    false,
                    String::new(),
                    String::new(),
                )
            };

        let id = self.next_queue_id;
        self.next_queue_id += 1;

        let item = QueuedApprovalItem {
            id,
            payee_handle: payee_handle.into(),
            payee_display_name: display_name,
            recipient,
            amount_units,
            amount_display: amount_display.clone(),
            invoice_ref: invoice_ref.into(),
            memo: memo.into(),
            is_stealth,
            ephemeral_pub_key: ephem,
            metadata: meta,
            reason: reason.into(),
            status: "PENDING".into(),
            created_at: now_unix(),
            tx_hash: None,
            is_live_tx: false,
            explorer_url: None,
        };

        self.queue.insert(0, item.clone());
        self.push_audit(
            "QUEUED",
            "warning",
            "Routed to Human Approval Queue",
            format!("{} to '@{}' paused for CFO review: {}", amount_display, payee_handle, reason),
            payee_handle,
            amount_display,
            None,
            false,
            None,
        );
        Ok(item)
    }
}
