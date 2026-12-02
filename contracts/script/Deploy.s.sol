// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {VmSafe} from "forge-std/Vm.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {StealthAnnouncer} from "../src/StealthAnnouncer.sol";
import {PolicyVault} from "../src/PolicyVault.sol";

/// @title DeployAegisPay
/// @notice Deploys PayeeRegistry, StealthAnnouncer, and PolicyVault to QDay Aevum Testnet (Chain ID 44005),
///         seeds verified demo payees with genuine secp256k1 compressed curve points matching rust-engine,
///         configures the scoped AI session key, and funds the vault with tUSD8.
contract DeployAegisPay is Script {
    // Official QDay Aevum Testnet tUSD8 (6 decimals)
    address public constant OFFICIAL_AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;
    // Demo scoped session key matching rust-engine default (holds 0 main funds, capped on-chain)
    uint256 public constant DEMO_SESSION_PK = 0xA11CE;

    /// @dev Deterministically derive genuine 33-byte SEC1 compressed secp256k1 public keys (G * scalar)
    ///      identical byte-for-byte to `derive_demo_stealth_bundle()` in `rust-engine/src/stealth.rs`.
    function _deriveCompressedPubKey(string memory domainSeed)
        internal
        returns (bytes memory compressedPubKey, address derivedAddr)
    {
        uint256 privScalar = uint256(keccak256(bytes(domainSeed)));
        VmSafe.Wallet memory w = vm.createWallet(privScalar);
        uint8 prefix = (w.publicKeyY & 1) == 0 ? 0x02 : 0x03;
        compressedPubKey = abi.encodePacked(prefix, bytes32(w.publicKeyX));
        derivedAddr = w.addr;
    }

    function run() external {
        uint256 deployerPk = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerPk);
        address tusd8 = vm.envOr("TUSD8_ADDRESS", OFFICIAL_AEVUM_TUSD8);
        address facilitator = vm.envOr("FACILITATOR_ADDRESS", deployer);
        address sessionSigner = vm.addr(DEMO_SESSION_PK);

        // Pre-compute real secp256k1 compressed stealth keys before broadcast
        (bytes memory acmeSpend, address acmePayout) = _deriveCompressedPubKey("aegispay:spend:acme-cloud");
        (bytes memory acmeView, ) = _deriveCompressedPubKey("aegispay:view:acme-cloud");
        (bytes memory alexSpend, address alexPayout) = _deriveCompressedPubKey("aegispay:spend:alex-design");
        (bytes memory alexView, ) = _deriveCompressedPubKey("aegispay:view:alex-design");

        console2.log("=== Deploying AegisPay to QDay Aevum Testnet (Chain ID:", block.chainid, ") ===");
        console2.log("Deployer / Owner:   ", deployer);
        console2.log("tUSD8 Token:        ", tusd8);
        console2.log("Trusted Facilitator:", facilitator);
        console2.log("AI Session Signer:  ", sessionSigner);

        vm.startBroadcast(deployerPk);

        PayeeRegistry registry = new PayeeRegistry(deployer);
        StealthAnnouncer announcer = new StealthAnnouncer();
        PolicyVault vault = new PolicyVault(
            deployer,
            tusd8,
            address(registry),
            address(announcer),
            facilitator
        );

        // Seed 2 verified demo payees with genuine 33-byte compressed secp256k1 stealth keys
        bytes32 acmeHash = registry.registerPayee(
            "acme-cloud",
            "Acme Cloud Infrastructure Inc.",
            acmePayout,
            acmeSpend,
            acmeView
        );
        registry.setVerification(acmeHash, true);

        bytes32 alexHash = registry.registerPayee(
            "alex-design",
            "Alex Rivera Design Studio",
            alexPayout,
            alexSpend,
            alexView
        );
        registry.setVerification(alexHash, true);

        // Configure scoped AI session: 50 tUSD8/tx, 200 tUSD8 total, 30-day window, CoP ON
        vault.configureSession(
            sessionSigner,
            50 * 1e6,
            200 * 1e6,
            uint64(block.timestamp + 30 days),
            true
        );

        // Deposit available tUSD8 (up to INITIAL_VAULT_DEPOSIT_UNITS, default 200 tUSD8) so live demo presets settle cleanly
        uint256 targetDeposit = vm.envOr("INITIAL_VAULT_DEPOSIT_UNITS", uint256(200 * 1e6));
        uint256 bal = IERC20(tusd8).balanceOf(deployer);
        uint256 depositAmount = bal < targetDeposit ? bal : targetDeposit;
        if (depositAmount > 0) {
            IERC20(tusd8).approve(address(vault), depositAmount);
            vault.deposit(depositAmount);
        }

        vm.stopBroadcast();

        console2.log("--- DEPLOYED CONTRACT ADDRESSES (AEVUM 44005) ---");
        console2.log("PAYEE_REGISTRY_ADDRESS=", address(registry));
        console2.log("STEALTH_ANNOUNCER_ADDRESS=", address(announcer));
        console2.log("POLICY_VAULT_ADDRESS=", address(vault));
    }
}
