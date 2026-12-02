use k256::{
    elliptic_curve::{
        ops::Reduce,
        sec1::{FromEncodedPoint, ToEncodedPoint},
        PrimeField,
    },
    EncodedPoint, ProjectivePoint, PublicKey, Scalar, SecretKey, U256,
};
use rand::rngs::OsRng;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use tiny_keccak::{Hasher, Keccak};

#[derive(Debug, Error)]
pub enum StealthError {
    #[error("Invalid hex encoding: {0}")]
    InvalidHex(String),
    #[error("Invalid secp256k1 public key: {0}")]
    InvalidPublicKey(String),
    #[error("Invalid secp256k1 private key: {0}")]
    InvalidPrivateKey(String),
    #[error("Derived point is at infinity")]
    PointAtInfinity,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StealthKeyBundle {
    /// Secret spending key (NEVER share — stays on user's device)
    pub spending_priv_key: String,
    /// 33-byte compressed spending pubkey (registered in PayeeRegistry)
    pub spending_pub_key: String,
    /// Secret viewing key (may be exported read-only to an Auditor!)
    pub viewing_priv_key: String,
    /// 33-byte compressed viewing pubkey (registered in PayeeRegistry)
    pub viewing_pub_key: String,
    /// Standard EVM address corresponding to spending key (for reference only)
    pub spending_address: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DerivedStealthPayment {
    /// Brand-new one-time EVM address receiving tUSD8
    pub stealth_address: String,
    /// 33-byte compressed ephemeral pubkey emitted on StealthAnnouncer
    pub ephemeral_pub_key: String,
    /// First byte of keccak256(sharedSecret) for fast ERC-5564 scanning
    pub view_tag: u8,
    /// Packed metadata bytes: [viewTag (1 byte) || invoiceRef (32 bytes)]
    pub metadata: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StealthAnnouncementRecord {
    pub id: String,
    pub stealth_address: String,
    pub ephemeral_pub_key: String,
    pub metadata: String,
    pub amount_tusd8: String,
    pub invoice_ref: String,
    pub payee_handle: String,
    pub tx_hash: String,
    pub is_live_tx: bool,
    pub explorer_url: String,
    pub timestamp: u64,
    pub claimed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScannedStealthMatch {
    pub announcement: StealthAnnouncementRecord,
    /// Shared secret hash hex (used client-side with spending key to claim; never grants spend power alone)
    pub shared_secret_hash: String,
    pub auditor_readable_only: bool,
}

pub fn keccak256(data: &[u8]) -> [u8; 32] {
    let mut hasher = Keccak::v256();
    hasher.update(data);
    let mut out = [0u8; 32];
    hasher.finalize(&mut out);
    out
}

pub fn strip_0x(s: &str) -> &str {
    s.strip_prefix("0x").or_else(|| s.strip_prefix("0X")).unwrap_or(s)
}

pub fn pubkey_to_evm_address(pk: &PublicKey) -> String {
    let uncompressed = pk.to_encoded_point(false);
    // Uncompressed SEC1 is 65 bytes: [0x04 || x (32) || y (32)]
    let hash = keccak256(&uncompressed.as_bytes()[1..]);
    format!("0x{}", hex::encode(&hash[12..]))
}

fn parse_compressed_pubkey(hex_str: &str) -> Result<PublicKey, StealthError> {
    let bytes = hex::decode(strip_0x(hex_str)).map_err(|e| StealthError::InvalidHex(e.to_string()))?;
    PublicKey::from_sec1_bytes(&bytes).map_err(|e| StealthError::InvalidPublicKey(e.to_string()))
}

fn parse_secret_key(hex_str: &str) -> Result<SecretKey, StealthError> {
    let bytes = hex::decode(strip_0x(hex_str)).map_err(|e| StealthError::InvalidHex(e.to_string()))?;
    SecretKey::from_slice(&bytes).map_err(|e| StealthError::InvalidPrivateKey(e.to_string()))
}

fn hash_to_scalar(hash: &[u8; 32]) -> Scalar {
    let uint = U256::from_be_slice(hash);
    <Scalar as Reduce<U256>>::reduce(uint)
}

/// Generate a fresh ERC-5564 secp256k1 stealth key bundle (spending + viewing keypairs).
pub fn generate_stealth_key_bundle() -> StealthKeyBundle {
    let spend_sk = SecretKey::random(&mut OsRng);
    let view_sk = SecretKey::random(&mut OsRng);

    let spend_pk = spend_sk.public_key();
    let view_pk = view_sk.public_key();

    StealthKeyBundle {
        spending_priv_key: format!("0x{}", hex::encode(spend_sk.to_bytes())),
        spending_pub_key: format!("0x{}", hex::encode(spend_pk.to_encoded_point(true).as_bytes())),
        viewing_priv_key: format!("0x{}", hex::encode(view_sk.to_bytes())),
        viewing_pub_key: format!("0x{}", hex::encode(view_pk.to_encoded_point(true).as_bytes())),
        spending_address: pubkey_to_evm_address(&spend_pk),
    }
}

/// Deterministically derive a stealth key bundle from a seed phrase/label (handy for demo vendors).
pub fn derive_demo_stealth_bundle(seed_label: &str) -> StealthKeyBundle {
    let spend_seed = keccak256(format!("aegispay:spend:{seed_label}").as_bytes());
    let view_seed = keccak256(format!("aegispay:view:{seed_label}").as_bytes());

    let spend_sk = SecretKey::from_slice(&spend_seed).expect("valid keccak scalar");
    let view_sk = SecretKey::from_slice(&view_seed).expect("valid keccak scalar");

    let spend_pk = spend_sk.public_key();
    let view_pk = view_sk.public_key();

    StealthKeyBundle {
        spending_priv_key: format!("0x{}", hex::encode(spend_sk.to_bytes())),
        spending_pub_key: format!("0x{}", hex::encode(spend_pk.to_encoded_point(true).as_bytes())),
        viewing_priv_key: format!("0x{}", hex::encode(view_sk.to_bytes())),
        viewing_pub_key: format!("0x{}", hex::encode(view_pk.to_encoded_point(true).as_bytes())),
        spending_address: pubkey_to_evm_address(&spend_pk),
    }
}

/// Sender / Facilitator derives a brand-new 1-time stealth address from a payee's public meta-address.
pub fn derive_stealth_address(
    spending_pub_key_hex: &str,
    viewing_pub_key_hex: &str,
    invoice_ref_hex: &str,
) -> Result<DerivedStealthPayment, StealthError> {
    let ephemeral_sk = SecretKey::random(&mut OsRng);
    derive_stealth_address_with_ephemeral(
        spending_pub_key_hex,
        viewing_pub_key_hex,
        &ephemeral_sk,
        invoice_ref_hex,
    )
}

pub fn derive_stealth_address_with_ephemeral(
    spending_pub_key_hex: &str,
    viewing_pub_key_hex: &str,
    ephemeral_sk: &SecretKey,
    invoice_ref_hex: &str,
) -> Result<DerivedStealthPayment, StealthError> {
    let spend_pk = parse_compressed_pubkey(spending_pub_key_hex)?;
    let view_pk = parse_compressed_pubkey(viewing_pub_key_hex)?;

    let ephemeral_pk = ephemeral_sk.public_key();
    let ephemeral_pub_bytes = ephemeral_pk.to_encoded_point(true);

    // ECDH: S = r * V (compressed 33 bytes)
    let r_scalar: Scalar = *ephemeral_sk.to_nonzero_scalar();
    let shared_point = (ProjectivePoint::from(view_pk.as_affine()) * r_scalar).to_affine();
    let shared_encoded = EncodedPoint::from(PublicKey::from_affine(shared_point).map_err(|_| StealthError::PointAtInfinity)?);
    let shared_compressed = PublicKey::from_encoded_point(&shared_encoded)
        .into_option()
        .ok_or(StealthError::PointAtInfinity)?
        .to_encoded_point(true);

    // h = keccak256(S)
    let h = keccak256(shared_compressed.as_bytes());
    let view_tag = h[0];
    let h_scalar = hash_to_scalar(&h);

    // P_stealth = M + h * G
    let stealth_point = (ProjectivePoint::from(spend_pk.as_affine()) + ProjectivePoint::GENERATOR * h_scalar).to_affine();
    let stealth_pk = PublicKey::from_affine(stealth_point).map_err(|_| StealthError::PointAtInfinity)?;
    let stealth_address = pubkey_to_evm_address(&stealth_pk);

    // Pack metadata: [view_tag (1 byte) || invoice_ref bytes]
    let mut meta_bytes = vec![view_tag];
    if let Ok(inv) = hex::decode(strip_0x(invoice_ref_hex)) {
        meta_bytes.extend_from_slice(&inv);
    }

    Ok(DerivedStealthPayment {
        stealth_address,
        ephemeral_pub_key: format!("0x{}", hex::encode(ephemeral_pub_bytes.as_bytes())),
        view_tag,
        metadata: format!("0x{}", hex::encode(meta_bytes)),
    })
}

/// Read-Only Scanner (works for BOTH the Receiver AND an external Auditor with View Key!).
/// NEVER requires the spending private key — only (viewingPrivKey, spendingPubKey).
pub fn scan_announcements_with_view_key(
    viewing_priv_key_hex: &str,
    spending_pub_key_hex: &str,
    announcements: &[StealthAnnouncementRecord],
) -> Result<Vec<ScannedStealthMatch>, StealthError> {
    let view_sk = parse_secret_key(viewing_priv_key_hex)?;
    let spend_pk = parse_compressed_pubkey(spending_pub_key_hex)?;
    let v_scalar: Scalar = *view_sk.to_nonzero_scalar();

    let mut matches = Vec::new();

    for ann in announcements {
        let ephemeral_pk = match parse_compressed_pubkey(&ann.ephemeral_pub_key) {
            Ok(pk) => pk,
            Err(_) => continue,
        };

        // ECDH: S' = v * R
        let shared_point = (ProjectivePoint::from(ephemeral_pk.as_affine()) * v_scalar).to_affine();
        let shared_pk = match PublicKey::from_affine(shared_point) {
            Ok(pk) => pk,
            Err(_) => continue,
        };
        let shared_compressed = shared_pk.to_encoded_point(true);

        let h = keccak256(shared_compressed.as_bytes());

        // Fast view-tag filter (ERC-5564 optimization)
        if let Ok(meta) = hex::decode(strip_0x(&ann.metadata)) {
            if let Some(&tag) = meta.first() {
                if tag != h[0] {
                    continue;
                }
            }
        }

        // Recompute P'_stealth = M + h * G
        let h_scalar = hash_to_scalar(&h);
        let stealth_point = (ProjectivePoint::from(spend_pk.as_affine()) + ProjectivePoint::GENERATOR * h_scalar).to_affine();
        let stealth_pk = match PublicKey::from_affine(stealth_point) {
            Ok(pk) => pk,
            Err(_) => continue,
        };
        let computed_addr = pubkey_to_evm_address(&stealth_pk);

        if computed_addr.eq_ignore_ascii_case(&ann.stealth_address) {
            matches.push(ScannedStealthMatch {
                announcement: ann.clone(),
                shared_secret_hash: format!("0x{}", hex::encode(h)),
                auditor_readable_only: true,
            });
        }
    }

    Ok(matches)
}

/// Derive the one-time stealth private key p_stealth = (m + h) mod n.
/// Used ONLY by the receiver locally to sign a gasless claim sweep; never exposed to senders or auditors.
pub fn derive_stealth_private_key(
    spending_priv_key_hex: &str,
    viewing_priv_key_hex: &str,
    ephemeral_pub_key_hex: &str,
) -> Result<(String, String), StealthError> {
    let spend_sk = parse_secret_key(spending_priv_key_hex)?;
    let view_sk = parse_secret_key(viewing_priv_key_hex)?;
    let ephemeral_pk = parse_compressed_pubkey(ephemeral_pub_key_hex)?;

    let m_scalar: Scalar = *spend_sk.to_nonzero_scalar();
    let v_scalar: Scalar = *view_sk.to_nonzero_scalar();

    let shared_point = (ProjectivePoint::from(ephemeral_pk.as_affine()) * v_scalar).to_affine();
    let shared_pk = PublicKey::from_affine(shared_point).map_err(|_| StealthError::PointAtInfinity)?;
    let h = keccak256(shared_pk.to_encoded_point(true).as_bytes());
    let h_scalar = hash_to_scalar(&h);

    let stealth_scalar = m_scalar + h_scalar;
    let stealth_bytes = stealth_scalar.to_repr();
    let stealth_sk = SecretKey::from_slice(&stealth_bytes)
        .map_err(|e| StealthError::InvalidPrivateKey(e.to_string()))?;
    let stealth_addr = pubkey_to_evm_address(&stealth_sk.public_key());

    Ok((format!("0x{}", hex::encode(stealth_sk.to_bytes())), stealth_addr))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stealth_roundtrip_and_auditor_view_key_work() {
        let vendor = generate_stealth_key_bundle();
        let inv_ref = format!("0x{}", hex::encode(keccak256(b"INV-1042")));

        // 1. Sender derives 1-time stealth address using ONLY public meta-address
        let derived = derive_stealth_address(
            &vendor.spending_pub_key,
            &vendor.viewing_pub_key,
            &inv_ref,
        )
        .expect("derive stealth");

        // Stealth address must be completely unrelated to vendor's spending address
        assert_ne!(
            derived.stealth_address.to_lowercase(),
            vendor.spending_address.to_lowercase()
        );

        let ann = StealthAnnouncementRecord {
            id: "ann-1".into(),
            stealth_address: derived.stealth_address.clone(),
            ephemeral_pub_key: derived.ephemeral_pub_key.clone(),
            metadata: derived.metadata.clone(),
            amount_tusd8: "35.00".into(),
            invoice_ref: inv_ref,
            payee_handle: "acme-cloud".into(),
            tx_hash: "0xdeadbeef".into(),
            is_live_tx: false,
            explorer_url: "https://explorer-test.qday.info/address/0x67fCdEc4031f85181ef61486a307CE4a17D1f9ff".into(),
            timestamp: 1_700_000_000,
            claimed: false,
        };

        // 2. Read-only Auditor scans using ONLY viewingPrivKey + spendingPubKey (NO spendingPrivKey!)
        let matches = scan_announcements_with_view_key(
            &vendor.viewing_priv_key,
            &vendor.spending_pub_key,
            &[ann],
        )
        .expect("scan");
        assert_eq!(matches.len(), 1);
        assert_eq!(matches[0].announcement.stealth_address, derived.stealth_address);

        // 3. Random stranger cannot detect the payment
        let stranger = generate_stealth_key_bundle();
        let stranger_matches = scan_announcements_with_view_key(
            &stranger.viewing_priv_key,
            &stranger.spending_pub_key,
            &[matches[0].announcement.clone()],
        )
        .expect("stranger scan");
        assert_eq!(stranger_matches.len(), 0);

        // 4. Receiver derives 1-time stealth private key and its EVM address matches identically
        let (_stealth_pk, recovered_addr) = derive_stealth_private_key(
            &vendor.spending_priv_key,
            &vendor.viewing_priv_key,
            &derived.ephemeral_pub_key,
        )
        .expect("derive stealth privkey");
        assert_eq!(
            recovered_addr.to_lowercase(),
            derived.stealth_address.to_lowercase()
        );
    }
}
