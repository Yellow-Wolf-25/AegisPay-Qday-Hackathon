use alloy::primitives::{Address, B256, U256};
use alloy::signers::{local::PrivateKeySigner, SignerSync};
use alloy::sol;
use alloy::sol_types::{eip712_domain, SolStruct};
use base64::{engine::general_purpose::STANDARD as B64, Engine};
use serde::{Deserialize, Serialize};
use std::str::FromStr;

use crate::stealth::{keccak256, strip_0x};

/// Standard QDay Aevum Testnet identifiers
pub const AEVUM_CHAIN_ID: u64 = 44005;
pub const OFFICIAL_TUSD8_ADDRESS: &str = "0x456569838f1d43009A91ebA4263147Afd7233483";
pub const X402_SCHEME_AEGIS_STEALTH: &str = "aegis-vault-stealth";

// Exact EIP-712 struct definitions matching PolicyVault.sol byte-for-byte
sol! {
    #[derive(Debug, Serialize, Deserialize)]
    struct PaymentAuthorization {
        address sessionSigner;
        bytes32 payeeHandleHash;
        address recipient;
        uint256 amount;
        bytes32 invoiceRef;
        bytes32 nonce;
        uint64 validAfter;
        uint64 validBefore;
        bool isStealth;
        bytes32 ephemeralPubKeyHash;
        bytes32 metadataHash;
    }

    #[derive(Debug, Serialize, Deserialize)]
    struct QueueAuthorization {
        address sessionSigner;
        bytes32 payeeHandleHash;
        address recipient;
        uint256 amount;
        bytes32 invoiceRef;
        bytes32 nonce;
        uint64 validAfter;
        uint64 validBefore;
        bool isStealth;
        bytes32 ephemeralPubKeyHash;
        bytes32 metadataHash;
    }
}

/// Payload embedded in the `X-PAYMENT-REQUIRED` header on HTTP 402 responses (Coinbase x402 compatible).
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct X402PaymentRequirement {
    pub x402_version: u8,
    pub scheme: String,
    pub network: String,
    pub chain_id: u64,
    pub asset: String,
    pub asset_symbol: String,
    pub asset_decimals: u8,
    pub max_amount_required: String,
    pub amount_display: String,
    pub payee_handle: String,
    pub payee_display_name: String,
    pub policy_vault: String,
    pub invoice_ref: String,
    pub resource: String,
    pub description: String,
    pub expires_at: u64,
}

/// Payload embedded in the client's `X-PAYMENT` header when retrying the HTTP 402 request.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct X402PaymentHeaderPayload {
    pub x402_version: u8,
    pub scheme: String,
    pub network: String,
    pub session_signer: String,
    pub payee_handle: String,
    pub payee_handle_hash: String,
    pub recipient: String,
    pub amount_base_units: String,
    pub invoice_ref: String,
    pub nonce: String,
    pub valid_after: u64,
    pub valid_before: u64,
    pub is_stealth: bool,
    pub ephemeral_pub_key: String,
    pub metadata: String,
    pub eip712_signature: String,
}

/// Payload embedded in the `X-PAYMENT-RESPONSE` header on HTTP 200 settlement confirmation.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct X402SettlementResponse {
    pub success: bool,
    pub scheme: String,
    pub network: String,
    pub tx_hash: String,
    pub is_live_on_chain: bool,
    pub explorer_url: String,
    pub recipient_stealth_address: String,
    pub amount_display: String,
    pub settled_via: String,
    pub gas_sponsored_by_operator: bool,
}

/// Captures each step of the real HTTP 402 protocol exchange for the Live x402 Protocol Inspector UI.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct X402ProtocolTrace {
    pub step1_http_status: u16,
    pub step1_header_payment_required_b64: String,
    pub step1_requirement: X402PaymentRequirement,
    pub step2_header_x_payment_b64: String,
    pub step2_signed_payload: X402PaymentHeaderPayload,
    pub step3_http_status: u16,
    pub step3_header_payment_response_b64: Option<String>,
    pub step3_settlement: Option<X402SettlementResponse>,
    pub step3_error_code: Option<String>,
    pub step3_error_message: Option<String>,
}

pub fn encode_b64_json<T: Serialize>(value: &T) -> Result<String, String> {
    let json = serde_json::to_vec(value).map_err(|e| e.to_string())?;
    Ok(B64.encode(json))
}

pub fn decode_b64_json<T: for<'de> Deserialize<'de>>(encoded: &str) -> Result<T, String> {
    let raw = B64.decode(encoded.trim()).map_err(|e| format!("Invalid base64: {e}"))?;
    serde_json::from_slice(&raw).map_err(|e| format!("Invalid JSON payload: {e}"))
}

pub fn compute_handle_hash_hex(handle: &str) -> String {
    format!("0x{}", hex::encode(keccak256(handle.as_bytes())))
}

/// Parse a decimal tUSD8 string (e.g. "35.50") into 6-decimal base units (35_500_000).
pub fn parse_tusd8_to_base_units(amount_str: &str) -> Result<u128, String> {
    let trimmed = amount_str.trim();
    if trimmed.is_empty() || trimmed.starts_with('-') {
        return Err("Amount must be a positive number".into());
    }
    let parts: Vec<&str> = trimmed.split('.').collect();
    if parts.len() > 2 {
        return Err("Invalid decimal amount".into());
    }
    let whole: u128 = if parts[0].is_empty() {
        0
    } else {
        parts[0].parse().map_err(|_| "Invalid whole number part".to_string())?
    };
    let frac: u128 = if parts.len() == 2 {
        let mut f = parts[1].to_string();
        if f.len() > 6 {
            f.truncate(6);
        }
        while f.len() < 6 {
            f.push('0');
        }
        f.parse().map_err(|_| "Invalid fractional part".to_string())?
    } else {
        0
    };
    whole
        .checked_mul(1_000_000)
        .and_then(|v| v.checked_add(frac))
        .ok_or_else(|| "Amount overflow".to_string())
}

pub fn format_base_units_to_tusd8(units: u128) -> String {
    let whole = units / 1_000_000;
    let frac = (units % 1_000_000) / 10_000; // 2 decimal display precision
    format!("{whole}.{frac:02}")
}

/// Sign an EIP-712 PaymentAuthorization identically to PolicyVault.sol's domain & typehash.
pub fn sign_payment_authorization(
    session_signer: &PrivateKeySigner,
    vault_address: &str,
    chain_id: u64,
    payload: &X402PaymentHeaderPayload,
) -> Result<String, String> {
    let domain = eip712_domain! {
        name: "AegisPayPolicyVault",
        version: "1",
        chain_id: chain_id,
        verifying_contract: Address::from_str(vault_address).map_err(|e| e.to_string())?,
    };

    let ephem_bytes = hex::decode(strip_0x(&payload.ephemeral_pub_key)).map_err(|e| e.to_string())?;
    let meta_bytes = hex::decode(strip_0x(&payload.metadata)).map_err(|e| e.to_string())?;

    let auth = PaymentAuthorization {
        sessionSigner: Address::from_str(&payload.session_signer).map_err(|e| e.to_string())?,
        payeeHandleHash: B256::from_str(&payload.payee_handle_hash).map_err(|e| e.to_string())?,
        recipient: Address::from_str(&payload.recipient).map_err(|e| e.to_string())?,
        amount: U256::from_str(&payload.amount_base_units).map_err(|e| e.to_string())?,
        invoiceRef: B256::from_str(&payload.invoice_ref).map_err(|e| e.to_string())?,
        nonce: B256::from_str(&payload.nonce).map_err(|e| e.to_string())?,
        validAfter: payload.valid_after,
        validBefore: payload.valid_before,
        isStealth: payload.is_stealth,
        ephemeralPubKeyHash: B256::from_slice(&keccak256(&ephem_bytes)),
        metadataHash: B256::from_slice(&keccak256(&meta_bytes)),
    };

    let digest = auth.eip712_signing_hash(&domain);
    let sig = session_signer
        .sign_hash_sync(&digest)
        .map_err(|e| e.to_string())?;
    Ok(format!("0x{}", hex::encode(sig.as_bytes())))
}

/// Verify an EIP-712 PaymentAuthorization signature matches the declared sessionSigner.
pub fn verify_payment_authorization_sig(
    vault_address: &str,
    chain_id: u64,
    payload: &X402PaymentHeaderPayload,
) -> Result<bool, String> {
    let domain = eip712_domain! {
        name: "AegisPayPolicyVault",
        version: "1",
        chain_id: chain_id,
        verifying_contract: Address::from_str(vault_address).map_err(|e| e.to_string())?,
    };

    let ephem_bytes = hex::decode(strip_0x(&payload.ephemeral_pub_key)).map_err(|e| e.to_string())?;
    let meta_bytes = hex::decode(strip_0x(&payload.metadata)).map_err(|e| e.to_string())?;

    let auth = PaymentAuthorization {
        sessionSigner: Address::from_str(&payload.session_signer).map_err(|e| e.to_string())?,
        payeeHandleHash: B256::from_str(&payload.payee_handle_hash).map_err(|e| e.to_string())?,
        recipient: Address::from_str(&payload.recipient).map_err(|e| e.to_string())?,
        amount: U256::from_str(&payload.amount_base_units).map_err(|e| e.to_string())?,
        invoiceRef: B256::from_str(&payload.invoice_ref).map_err(|e| e.to_string())?,
        nonce: B256::from_str(&payload.nonce).map_err(|e| e.to_string())?,
        validAfter: payload.valid_after,
        validBefore: payload.valid_before,
        isStealth: payload.is_stealth,
        ephemeralPubKeyHash: B256::from_slice(&keccak256(&ephem_bytes)),
        metadataHash: B256::from_slice(&keccak256(&meta_bytes)),
    };

    let digest = auth.eip712_signing_hash(&domain);
    let sig_bytes = hex::decode(strip_0x(&payload.eip712_signature)).map_err(|e| e.to_string())?;
    let sig = alloy::primitives::Signature::try_from(sig_bytes.as_slice())
        .map_err(|e| format!("Invalid signature bytes: {e}"))?;
    let recovered = sig
        .recover_address_from_prehash(&digest)
        .map_err(|e| format!("Signature recovery failed: {e}"))?;
    let expected = Address::from_str(&payload.session_signer).map_err(|e| e.to_string())?;
    Ok(recovered == expected)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn eip712_x402_sign_and_verify_roundtrip() {
        let signer: PrivateKeySigner =
            "0x00000000000000000000000000000000000000000000000000000000000a11ce"
                .parse()
                .unwrap();
        let vault = "0x1111111111111111111111111111111111111111";

        let mut payload = X402PaymentHeaderPayload {
            x402_version: 1,
            scheme: X402_SCHEME_AEGIS_STEALTH.into(),
            network: "eip155:44005".into(),
            session_signer: format!("{:#x}", signer.address()),
            payee_handle: "acme-cloud".into(),
            payee_handle_hash: compute_handle_hash_hex("acme-cloud"),
            recipient: "0x2222222222222222222222222222222222222222".into(),
            amount_base_units: parse_tusd8_to_base_units("35.00").unwrap().to_string(),
            invoice_ref: format!("0x{}", hex::encode(keccak256(b"INV-1042"))),
            nonce: format!("0x{}", hex::encode(keccak256(b"nonce-1"))),
            valid_after: 1_700_000_000,
            valid_before: 1_900_000_000,
            is_stealth: true,
            ephemeral_pub_key: format!("0x02{}", hex::encode(keccak256(b"eph"))),
            metadata: "0xab".into(),
            eip712_signature: String::new(),
        };

        payload.eip712_signature =
            sign_payment_authorization(&signer, vault, AEVUM_CHAIN_ID, &payload).unwrap();

        assert!(verify_payment_authorization_sig(vault, AEVUM_CHAIN_ID, &payload).unwrap());

        // Tampering with amount must fail verification
        payload.amount_base_units = "500000000".into();
        assert!(!verify_payment_authorization_sig(vault, AEVUM_CHAIN_ID, &payload).unwrap());
    }
}
