// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {StealthAnnouncer} from "../src/StealthAnnouncer.sol";
import {PolicyVault} from "../src/PolicyVault.sol";

/// @title DeployAegisPay
/// @notice Deploys PayeeRegistry, StealthAnnouncer, and PolicyVault to QDay Aevum Testnet (Chain ID 44005),
///         seeds verified demo payees, configures the scoped AI session key, and funds the vault with tUSD8.
contract DeployAegisPay is Script {
    // Official QDay Aevum Testnet tUSD8 (6 decimals)
    address public constant OFFICIAL_AEVUM_TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;
    // Demo scoped session key matching rust-engine default (holds 0 main funds, capped on-chain)
    uint256 public constant DEMO_SESSION_PK = 0xA11CE;

    function run() external {
        uint256 deployerPk = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address deployer = vm.addr(deployerPk);
        address tusd8 = vm.envOr("TUSD8_ADDRESS", OFFICIAL_AEVUM_TUSD8);
        address facilitator = vm.envOr("FACILITATOR_ADDRESS", deployer);
        address sessionSigner = vm.addr(DEMO_SESSION_PK);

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

        // Seed 2 verified demo payees with 33-byte compressed stealth keys
        bytes memory acmeSpend = abi.encodePacked(uint8(0x02), keccak256("aegispay:spend:acme-cloud"));
        bytes memory acmeView = abi.encodePacked(uint8(0x03), keccak256("aegispay:view:acme-cloud"));
        bytes32 acmeHash = registry.registerPayee(
            "acme-cloud",
            "Acme Cloud Infrastructure Inc.",
            deployer,
            acmeSpend,
            acmeView
        );
        registry.setVerification(acmeHash, true);

        bytes memory alexSpend = abi.encodePacked(uint8(0x02), keccak256("aegispay:spend:alex-design"));
        bytes memory alexView = abi.encodePacked(uint8(0x03), keccak256("aegispay:view:alex-design"));
        bytes32 alexHash = registry.registerPayee(
            "alex-design",
            "Alex Rivera Design Studio",
            deployer,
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

        // Deposit 2.00 tUSD8 into PolicyVault if deployer holds >= 2 tUSD8
        uint256 bal = IERC20(tusd8).balanceOf(deployer);
        if (bal >= 2 * 1e6) {
            IERC20(tusd8).approve(address(vault), 2 * 1e6);
            vault.deposit(2 * 1e6);
        }

        vm.stopBroadcast();

        console2.log("--- DEPLOYED CONTRACT ADDRESSES (AEVUM 44005) ---");
        console2.log("PAYEE_REGISTRY_ADDRESS=", address(registry));
        console2.log("STEALTH_ANNOUNCER_ADDRESS=", address(announcer));
        console2.log("POLICY_VAULT_ADDRESS=", address(vault));
    }
}
