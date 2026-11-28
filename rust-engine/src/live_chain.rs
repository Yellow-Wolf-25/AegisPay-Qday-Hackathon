use alloy::{
    network::EthereumWallet,
    primitives::{Address, Bytes, B256, U256},
    providers::ProviderBuilder,
    signers::local::PrivateKeySigner,
    sol,
};
use std::str::FromStr;

use crate::chain::EngineConfig;
use crate::stealth::strip_0x;
use crate::x402::X402PaymentHeaderPayload;

// Exact Solidity ABI bindings for live QDay Aevum (44005) contract calls
sol! {
    #[sol(rpc)]
    contract PolicyVaultContract {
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
            bytes ephemeralPubKey;
            bytes metadata;
        }

        function executeAgentPaymentWithSig(
            PaymentAuthorization calldata auth,
            bytes calldata signature
        ) external;

        function revokeSession(address signer) external;
    }

    #[sol(rpc)]
    contract StealthAnnouncerContract {
        function announce(
            uint256 schemeId,
            address stealthAddress,
            bytes calldata ephemeralPubKey,
            bytes calldata metadata
        ) external;
    }
}

/// Broadcast a real signed x402 payment to PolicyVault.sol on QDay Aevum Testnet (Chain ID 44005).
/// Returns Ok(Some(tx_hash)) when live chain mode succeeds, Ok(None) when running in local parity mode.
pub async fn broadcast_x402_settlement(
    config: &EngineConfig,
    payload: &X402PaymentHeaderPayload,
) -> Result<Option<String>, String> {
    if !config.is_live_chain() {
        return Ok(None);
    }

    let pk = config
        .facilitator_private_key
        .as_deref()
        .ok_or("Missing FACILITATOR_PRIVATE_KEY")?;
    let signer: PrivateKeySigner = pk.parse().map_err(|e| format!("Invalid facilitator key: {e}"))?;
    let wallet = EthereumWallet::from(signer);
    let url = config.rpc_url.parse().map_err(|e| format!("Invalid RPC URL: {e}"))?;
    let provider = ProviderBuilder::new().wallet(wallet).connect_http(url);

    let vault_addr =
        Address::from_str(&config.policy_vault_address).map_err(|e| format!("Invalid vault addr: {e}"))?;
    let contract = PolicyVaultContract::new(vault_addr, provider);

    let ephem_bytes = hex::decode(strip_0x(&payload.ephemeral_pub_key)).unwrap_or_default();
    let meta_bytes = hex::decode(strip_0x(&payload.metadata)).unwrap_or_default();
    let sig_bytes = hex::decode(strip_0x(&payload.eip712_signature))
        .map_err(|e| format!("Invalid signature hex: {e}"))?;

    let auth = PolicyVaultContract::PaymentAuthorization {
        sessionSigner: Address::from_str(&payload.session_signer).map_err(|e| e.to_string())?,
        payeeHandleHash: B256::from_str(&payload.payee_handle_hash).map_err(|e| e.to_string())?,
        recipient: Address::from_str(&payload.recipient).map_err(|e| e.to_string())?,
        amount: U256::from_str(&payload.amount_base_units).map_err(|e| e.to_string())?,
        invoiceRef: B256::from_str(&payload.invoice_ref).map_err(|e| e.to_string())?,
        nonce: B256::from_str(&payload.nonce).map_err(|e| e.to_string())?,
        validAfter: payload.valid_after,
        validBefore: payload.valid_before,
        isStealth: payload.is_stealth,
        ephemeralPubKey: Bytes::from(ephem_bytes),
        metadata: Bytes::from(meta_bytes),
    };

    let pending = contract
        .executeAgentPaymentWithSig(auth, Bytes::from(sig_bytes))
        .send()
        .await
        .map_err(|e| format!("Aevum RPC send failed: {e}"))?;

    let tx_hash = format!("{:#x}", pending.tx_hash());
    tracing::info!("Live QDay Aevum x402 settlement broadcasted: {tx_hash}");
    Ok(Some(tx_hash))
}

/// Broadcast a real StealthAnnouncer.announce() tx on QDay Aevum when live chain mode is enabled.
pub async fn broadcast_stealth_announcement(
    config: &EngineConfig,
    stealth_address: &str,
    ephemeral_pub_key: &str,
    metadata: &str,
) -> Result<Option<String>, String> {
    if !config.is_live_chain() {
        return Ok(None);
    }

    let pk = config
        .facilitator_private_key
        .as_deref()
        .ok_or("Missing FACILITATOR_PRIVATE_KEY")?;
    let signer: PrivateKeySigner = pk.parse().map_err(|e| format!("Invalid facilitator key: {e}"))?;
    let wallet = EthereumWallet::from(signer);
    let url = config.rpc_url.parse().map_err(|e| format!("Invalid RPC URL: {e}"))?;
    let provider = ProviderBuilder::new().wallet(wallet).connect_http(url);

    let announcer_addr = Address::from_str(&config.stealth_announcer_address)
        .map_err(|e| format!("Invalid announcer addr: {e}"))?;
    let contract = StealthAnnouncerContract::new(announcer_addr, provider);

    let stealth_addr = Address::from_str(stealth_address).map_err(|e| e.to_string())?;
    let ephem = Bytes::from(hex::decode(strip_0x(ephemeral_pub_key)).map_err(|e| e.to_string())?);
    let meta = Bytes::from(hex::decode(strip_0x(metadata)).unwrap_or_default());

    let pending = contract
        .announce(U256::from(1u64), stealth_addr, ephem, meta)
        .send()
        .await
        .map_err(|e| format!("StealthAnnouncer RPC send failed: {e}"))?;

    let tx_hash = format!("{:#x}", pending.tx_hash());
    tracing::info!("Live QDay Aevum stealth announcement broadcasted: {tx_hash}");
    Ok(Some(tx_hash))
}
