use alloy::{
    network::EthereumWallet,
    primitives::{Address, Bytes, B256, U256},
    providers::{Provider, ProviderBuilder},
    signers::local::PrivateKeySigner,
    sol,
};
use serde::{Deserialize, Serialize};
use std::str::FromStr;
use std::time::Duration;

use crate::chain::EngineConfig;
use crate::stealth::strip_0x;
use crate::x402::{format_base_units_to_tusd8, X402PaymentHeaderPayload};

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
        function vaultBalance() external view returns (uint256);
    }

    #[sol(rpc)]
    contract PayeeRegistryContract {
        function getPayeeCount() external view returns (uint256);
    }

    #[sol(rpc)]
    contract StealthAnnouncerContract {
        function announce(
            uint256 schemeId,
            address stealthAddress,
            bytes calldata ephemeralPubKey,
            bytes calldata metadata
        ) external;

        function announcementCount() external view returns (uint256);
    }

    #[sol(rpc)]
    contract ERC20TokenContract {
        function balanceOf(address account) external view returns (uint256);
        function transfer(address to, uint256 value) external returns (bool);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveChainTelemetry {
    pub chain_id: u64,
    pub rpc_reachable: bool,
    pub block_number: Option<u64>,
    pub on_chain_vault_balance_units: Option<String>,
    pub on_chain_vault_balance_display: Option<String>,
    pub on_chain_payee_count: Option<u64>,
    pub on_chain_announcement_count: Option<u64>,
    pub live_broadcaster_armed: bool,
    pub policy_vault_explorer_url: String,
    pub payee_registry_explorer_url: String,
    pub stealth_announcer_explorer_url: String,
}

/// Read-only live QDay Aevum RPC probe (3s bounded timeout so offline/local testing never blocks).
pub async fn fetch_live_chain_telemetry(config: &EngineConfig) -> LiveChainTelemetry {
    let base = LiveChainTelemetry {
        chain_id: config.chain_id,
        rpc_reachable: false,
        block_number: None,
        on_chain_vault_balance_units: None,
        on_chain_vault_balance_display: None,
        on_chain_payee_count: None,
        on_chain_announcement_count: None,
        live_broadcaster_armed: config.is_live_chain(),
        policy_vault_explorer_url: format!(
            "https://explorer-test.qday.info/address/{}",
            config.policy_vault_address
        ),
        payee_registry_explorer_url: format!(
            "https://explorer-test.qday.info/address/{}",
            config.payee_registry_address
        ),
        stealth_announcer_explorer_url: format!(
            "https://explorer-test.qday.info/address/{}",
            config.stealth_announcer_address
        ),
    };

    let Ok(url) = config.rpc_url.parse() else {
        return base;
    };
    let Ok(vault_addr) = Address::from_str(&config.policy_vault_address) else {
        return base;
    };
    let Ok(reg_addr) = Address::from_str(&config.payee_registry_address) else {
        return base;
    };
    let Ok(ann_addr) = Address::from_str(&config.stealth_announcer_address) else {
        return base;
    };

    let probe = tokio::time::timeout(Duration::from_secs(3), async move {
        let provider = ProviderBuilder::new().connect_http(url);
        let block = provider.get_block_number().await.ok()?;
        let vault = PolicyVaultContract::new(vault_addr, &provider);
        let reg = PayeeRegistryContract::new(reg_addr, &provider);
        let ann = StealthAnnouncerContract::new(ann_addr, &provider);

        let v_bal: u128 = vault.vaultBalance().call().await.ok()?.to::<u128>();
        let p_cnt: u64 = reg.getPayeeCount().call().await.ok()?.to::<u64>();
        let a_cnt: u64 = ann.announcementCount().call().await.ok()?.to::<u64>();
        Some((block, v_bal, p_cnt, a_cnt))
    })
    .await;

    if let Ok(Some((block, v_bal, p_cnt, a_cnt))) = probe {
        LiveChainTelemetry {
            rpc_reachable: true,
            block_number: Some(block),
            on_chain_vault_balance_units: Some(v_bal.to_string()),
            on_chain_vault_balance_display: Some(format_base_units_to_tusd8(v_bal)),
            on_chain_payee_count: Some(p_cnt),
            on_chain_announcement_count: Some(a_cnt),
            ..base
        }
    } else {
        base
    }
}

/// Broadcast a real signed x402 payment to PolicyVault.sol on QDay Aevum Testnet (Chain ID 44005).
/// Pre-checks on-chain vault liquidity so underfunded testnet vaults fall back cleanly without wasting gas.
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

    let requested_amount = U256::from_str(&payload.amount_base_units).map_err(|e| e.to_string())?;
    let live_bal = contract
        .vaultBalance()
        .call()
        .await
        .map_err(|e| format!("Vault balance check failed: {e}"))?;
    if live_bal < requested_amount {
        return Err(format!(
            "On-chain PolicyVault balance ({}) is below invoice amount ({}); fund vault via QDay Faucet for live tx settlement",
            live_bal, requested_amount
        ));
    }

    let ephem_bytes = hex::decode(strip_0x(&payload.ephemeral_pub_key)).unwrap_or_default();
    let meta_bytes = hex::decode(strip_0x(&payload.metadata)).unwrap_or_default();
    let sig_bytes = hex::decode(strip_0x(&payload.eip712_signature))
        .map_err(|e| format!("Invalid signature hex: {e}"))?;

    let auth = PolicyVaultContract::PaymentAuthorization {
        sessionSigner: Address::from_str(&payload.session_signer).map_err(|e| e.to_string())?,
        payeeHandleHash: B256::from_str(&payload.payee_handle_hash).map_err(|e| e.to_string())?,
        recipient: Address::from_str(&payload.recipient).map_err(|e| e.to_string())?,
        amount: requested_amount,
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

/// Broadcast on-chain PolicyVault.revokeSession() when owner/facilitator key is configured.
pub async fn broadcast_kill_switch(
    config: &EngineConfig,
    session_signer_hex: &str,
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
    let target_signer = Address::from_str(session_signer_hex).map_err(|e| e.to_string())?;
    let contract = PolicyVaultContract::new(vault_addr, provider);

    let pending = contract
        .revokeSession(target_signer)
        .send()
        .await
        .map_err(|e| format!("PolicyVault.revokeSession RPC failed: {e}"))?;

    let tx_hash = format!("{:#x}", pending.tx_hash());
    tracing::info!("Live QDay Aevum Kill Switch broadcasted: {tx_hash}");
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

/// Sweep on-chain tUSD8 from a 1-time stealth locker to destination when live chain liquidity exists.
pub async fn broadcast_stealth_erc20_sweep(
    config: &EngineConfig,
    stealth_priv_key_hex: &str,
    destination_hex: &str,
) -> Result<Option<String>, String> {
    if !config.is_live_chain() {
        return Ok(None);
    }

    let stealth_signer: PrivateKeySigner = stealth_priv_key_hex
        .parse()
        .map_err(|e| format!("Invalid stealth signer: {e}"))?;
    let stealth_addr = stealth_signer.address();
    let dest_addr = Address::from_str(destination_hex).map_err(|e| format!("Invalid destination: {e}"))?;
    let token_addr = Address::from_str(&config.tusd8_address).map_err(|e| format!("Invalid tUSD8 addr: {e}"))?;
    let url: reqwest::Url = config.rpc_url.parse().map_err(|e| format!("Invalid RPC URL: {e}"))?;

    let stealth_wallet = EthereumWallet::from(stealth_signer);
    let stealth_provider = ProviderBuilder::new().wallet(stealth_wallet).connect_http(url.clone());
    let token = ERC20TokenContract::new(token_addr, &stealth_provider);

    let on_chain_bal = token
        .balanceOf(stealth_addr)
        .call()
        .await
        .map_err(|e| format!("tUSD8 balance check failed: {e}"))?;
    if on_chain_bal.is_zero() {
        return Ok(None);
    }

    // Sponsor tQDAY native gas from facilitator wallet if the 1-time stealth EOA has 0 gas
    let native_bal = stealth_provider
        .get_balance(stealth_addr)
        .await
        .map_err(|e| format!("Stealth gas balance check failed: {e}"))?;
    let gas_price = stealth_provider.get_gas_price().await.unwrap_or(1_000_000_000);
    let min_gas_wei = U256::from(gas_price) * U256::from(80_000u64);
    if native_bal < min_gas_wei {
        let fac_pk = config
            .facilitator_private_key
            .as_deref()
            .ok_or("Missing FACILITATOR_PRIVATE_KEY for gas sponsorship")?;
        let fac_signer: PrivateKeySigner = fac_pk
            .parse()
            .map_err(|e| format!("Invalid facilitator key: {e}"))?;
        let fac_provider = ProviderBuilder::new()
            .wallet(EthereumWallet::from(fac_signer))
            .connect_http(url);
        let topup_tx = alloy::rpc::types::TransactionRequest::default()
            .with_to(stealth_addr)
            .with_value(min_gas_wei - native_bal);
        use alloy::network::TransactionBuilder;
        let topup_pending = fac_provider
            .send_transaction(topup_tx)
            .await
            .map_err(|e| format!("Operator gas sponsorship top-up failed: {e}"))?;
        let _ = topup_pending
            .get_receipt()
            .await
            .map_err(|e| format!("Operator gas top-up receipt failed: {e}"))?;
    }

    let pending = token
        .transfer(dest_addr, on_chain_bal)
        .send()
        .await
        .map_err(|e| format!("Stealth ERC20 sweep failed: {e}"))?;

    let tx_hash = format!("{:#x}", pending.tx_hash());
    tracing::info!("Live QDay Aevum stealth ERC20 sweep broadcasted: {tx_hash}");
    Ok(Some(tx_hash))
}
