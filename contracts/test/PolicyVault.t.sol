// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {MockTUSD8} from "../src/MockTUSD8.sol";
import {PayeeRegistry} from "../src/PayeeRegistry.sol";
import {StealthAnnouncer} from "../src/StealthAnnouncer.sol";
import {PolicyVault} from "../src/PolicyVault.sol";

contract PolicyVaultTest is Test {
    MockTUSD8 public tusd8;
    PayeeRegistry public registry;
    StealthAnnouncer public announcer;
    PolicyVault public vault;

    address public owner = makeAddr("owner");
    address public facilitator = makeAddr("rustFacilitator");
    address public vendorController = makeAddr("acmeController");
    address public vendorPayout = makeAddr("acmePayout");
    address public stealthAddr1 = makeAddr("stealthOneTime1");
    address public stealthAddr2 = makeAddr("stealthOneTime2");
    address public attacker = makeAddr("attacker");

    uint256 public agentPk = 0xA11CE;
    address public agent;

    bytes32 public acmeHandleHash;
    bytes32 public unknownHandleHash;

    // 33-byte dummy compressed secp256k1 pubkeys (0x02 prefix + 32 bytes)
    bytes public spendingPubKey = abi.encodePacked(uint8(0x02), keccak256("acme-spending-pub"));
    bytes public viewingPubKey = abi.encodePacked(uint8(0x03), keccak256("acme-viewing-pub"));
    bytes public ephemeralPubKey = abi.encodePacked(uint8(0x02), keccak256("ephemeral-1"));
    bytes public stealthMeta = abi.encodePacked(uint8(0xAB), bytes32(keccak256("INV-1042")));

    uint256 constant ONE_USD8 = 1e6; // tUSD8 uses 6 decimals

    function setUp() public {
        agent = vm.addr(agentPk);

        vm.startPrank(owner);
        tusd8 = new MockTUSD8();
        registry = new PayeeRegistry(owner);
        announcer = new StealthAnnouncer();
        vault = new PolicyVault(
            owner,
            address(tusd8),
            address(registry),
            address(announcer),
            facilitator
        );

        // Mint 1,000 tUSD8 to owner and deposit into PolicyVault
        tusd8.mint(owner, 1_000 * ONE_USD8);
        tusd8.approve(address(vault), 1_000 * ONE_USD8);
        vault.deposit(1_000 * ONE_USD8);

        // Configure AI Agent session: 50 tUSD8 per-tx, 200 tUSD8 total, 24h expiry, CoP ON
        vault.configureSession(
            agent,
            50 * ONE_USD8,
            200 * ONE_USD8,
            uint64(block.timestamp + 1 days),
            true
        );
        vm.stopPrank();

        // Register verified vendor "acme-cloud" with stealth keys
        vm.prank(vendorController);
        acmeHandleHash = registry.registerPayee(
            "acme-cloud",
            "Acme Cloud Inc.",
            vendorPayout,
            spendingPubKey,
            viewingPubKey
        );

        vm.prank(owner);
        registry.setVerification(acmeHandleHash, true);

        unknownHandleHash = registry.computeHandleHash("evil-vendor");
    }

    function _signPayment(PolicyVault.PaymentAuthorization memory auth, uint256 pk)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = vault.hashPaymentAuthorization(auth);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signQueue(PolicyVault.PaymentAuthorization memory auth, uint256 pk)
        internal
        view
        returns (bytes memory)
    {
        bytes32 digest = vault.hashQueueAuthorization(auth);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _makeAuth(
        bytes32 handleHash,
        address recipient,
        uint256 amount,
        bytes32 nonce,
        bool isStealth
    ) internal view returns (PolicyVault.PaymentAuthorization memory) {
        return PolicyVault.PaymentAuthorization({
            sessionSigner: agent,
            payeeHandleHash: handleHash,
            recipient: recipient,
            amount: amount,
            invoiceRef: keccak256("INV-1042"),
            nonce: nonce,
            validAfter: uint64(block.timestamp),
            validBefore: uint64(block.timestamp + 1 hours),
            isStealth: isStealth,
            ephemeralPubKey: isStealth ? ephemeralPubKey : bytes(""),
            metadata: isStealth ? stealthMeta : bytes("")
        });
    }

    // -------------------------------------------------------------------------
    // Core Happy Paths
    // -------------------------------------------------------------------------

    function test_AutoPayVerifiedStealthPayee() public {
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            35 * ONE_USD8,
            keccak256("nonce-1"),
            true
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.prank(facilitator);
        vault.executeAgentPaymentWithSig(auth, sig);

        assertEq(tusd8.balanceOf(stealthAddr1), 35 * ONE_USD8);
        assertEq(vault.vaultBalance(), 965 * ONE_USD8);
        assertTrue(vault.usedNonces(auth.nonce));
        assertEq(announcer.announcementCount(), 1);

        (, , uint256 spent, , , , ) = vault.sessions(agent);
        assertEq(spent, 35 * ONE_USD8);
    }

    function test_AutoPayVerifiedStandardPayee() public {
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            vendorPayout,
            25 * ONE_USD8,
            keccak256("nonce-std-1"),
            false
        );
        bytes memory sig = _signPayment(auth, agentPk);

        // Non-stealth can be relayed by anyone
        vault.executeAgentPaymentWithSig(auth, sig);

        assertEq(tusd8.balanceOf(vendorPayout), 25 * ONE_USD8);
        assertEq(announcer.announcementCount(), 0);
    }

    // -------------------------------------------------------------------------
    // Security & Prompt-Injection Defense Tests
    // -------------------------------------------------------------------------

    function test_RevertWhen_StandardPayeeRedirectedToAttacker() public {
        // Compromised AI passes verified handle "acme-cloud" but swaps recipient to attacker
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            attacker,
            30 * ONE_USD8,
            keccak256("nonce-hijack"),
            false
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.expectRevert(
            abi.encodeWithSelector(PolicyVault.PayeeRecipientMismatch.selector, attacker, vendorPayout)
        );
        vault.executeAgentPaymentWithSig(auth, sig);
        assertEq(tusd8.balanceOf(attacker), 0);
    }

    function test_RevertWhen_PromptInjectionUnverifiedPayee() public {
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            unknownHandleHash,
            attacker,
            40 * ONE_USD8,
            keccak256("nonce-inject-1"),
            false
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.expectRevert(
            abi.encodeWithSelector(PolicyVault.PayeeNotVerified.selector, unknownHandleHash)
        );
        vault.executeAgentPaymentWithSig(auth, sig);
    }

    function test_RevertWhen_ExceedsPerTxLimit() public {
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            120 * ONE_USD8,
            keccak256("nonce-big"),
            true
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.prank(facilitator);
        vm.expectRevert(
            abi.encodeWithSelector(PolicyVault.ExceedsPerTxLimit.selector, 120 * ONE_USD8, 50 * ONE_USD8)
        );
        vault.executeAgentPaymentWithSig(auth, sig);
    }

    function test_RevertWhen_ExceedsTotalBudget() public {
        // Spend 4 x 50 = 200 tUSD8 (exhausts budget)
        for (uint256 i = 0; i < 4; i++) {
            PolicyVault.PaymentAuthorization memory auth = _makeAuth(
                acmeHandleHash,
                stealthAddr1,
                50 * ONE_USD8,
                keccak256(abi.encodePacked("budget-", i)),
                true
            );
            bytes memory sig = _signPayment(auth, agentPk);
            vm.prank(facilitator);
            vault.executeAgentPaymentWithSig(auth, sig);
        }

        // 5th payment of even 1 tUSD8 must revert
        PolicyVault.PaymentAuthorization memory over = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            1 * ONE_USD8,
            keccak256("budget-over"),
            true
        );
        bytes memory overSig = _signPayment(over, agentPk);
        vm.prank(facilitator);
        vm.expectRevert(
            abi.encodeWithSelector(PolicyVault.ExceedsTotalBudget.selector, 1 * ONE_USD8, 0)
        );
        vault.executeAgentPaymentWithSig(over, overSig);
    }

    function test_RevertWhen_NonceReplayed() public {
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            20 * ONE_USD8,
            keccak256("nonce-replay"),
            true
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.prank(facilitator);
        vault.executeAgentPaymentWithSig(auth, sig);

        // Exact same x402 payload replayed must fail
        vm.prank(facilitator);
        vm.expectRevert(abi.encodeWithSelector(PolicyVault.NonceAlreadyUsed.selector, auth.nonce));
        vault.executeAgentPaymentWithSig(auth, sig);
    }

    function test_RevertWhen_SessionRevokedKillSwitch() public {
        vm.prank(owner);
        vault.revokeSession(agent);

        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            10 * ONE_USD8,
            keccak256("nonce-after-kill"),
            true
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.prank(facilitator);
        vm.expectRevert(PolicyVault.SessionRevokedError.selector);
        vault.executeAgentPaymentWithSig(auth, sig);
    }

    function test_RevertWhen_AuthorizationOrSessionExpired() public {
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            10 * ONE_USD8,
            keccak256("nonce-exp"),
            true
        );
        bytes memory sig = _signPayment(auth, agentPk);

        // Warp past auth.validBefore (1 hour)
        vm.warp(block.timestamp + 2 hours);
        vm.prank(facilitator);
        vm.expectRevert(PolicyVault.AuthorizationExpired.selector);
        vault.executeAgentPaymentWithSig(auth, sig);

        // Warp past session expiry (24 hours) with a fresh auth
        vm.warp(block.timestamp + 2 days);
        PolicyVault.PaymentAuthorization memory auth2 = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            10 * ONE_USD8,
            keccak256("nonce-sess-exp"),
            true
        );
        bytes memory sig2 = _signPayment(auth2, agentPk);
        vm.prank(facilitator);
        vm.expectRevert(PolicyVault.SessionExpired.selector);
        vault.executeAgentPaymentWithSig(auth2, sig2);
    }

    function test_RevertWhen_UnauthorizedStealthFacilitator() public {
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            15 * ONE_USD8,
            keccak256("nonce-unauth-fac"),
            true
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.prank(attacker);
        vm.expectRevert(PolicyVault.UnauthorizedFacilitator.selector);
        vault.executeAgentPaymentWithSig(auth, sig);
    }

    // -------------------------------------------------------------------------
    // Human-in-the-Loop Approval Queue & Privilege Separation
    // -------------------------------------------------------------------------

    function test_HumanInTheLoopQueueApproveAndReject() public {
        // Queue a 120 tUSD8 stealth payment
        PolicyVault.PaymentAuthorization memory auth1 = _makeAuth(
            acmeHandleHash,
            stealthAddr2,
            120 * ONE_USD8,
            keccak256("nonce-q1"),
            true
        );
        bytes memory qSig1 = _signQueue(auth1, agentPk);
        uint256 q1 = vault.queuePaymentWithSig(auth1, "Exceeds 50 tUSD8 auto-pay cap", qSig1);

        // Agent cannot self-approve
        vm.prank(agent);
        vm.expectRevert();
        vault.approveQueuedPayment(q1);

        // Owner approves -> funds settle to stealth address + announced
        vm.prank(owner);
        vault.approveQueuedPayment(q1);
        assertEq(tusd8.balanceOf(stealthAddr2), 120 * ONE_USD8);
        assertEq(announcer.announcementCount(), 1);

        // Queue a suspicious payment and reject it
        PolicyVault.PaymentAuthorization memory auth2 = _makeAuth(
            unknownHandleHash,
            attacker,
            500 * ONE_USD8,
            keccak256("nonce-q2"),
            false
        );
        bytes memory qSig2 = _signQueue(auth2, agentPk);
        uint256 q2 = vault.queuePaymentWithSig(auth2, "Unverified payee", qSig2);

        vm.prank(owner);
        vault.rejectQueuedPayment(q2, "Suspected phishing invoice");
        assertEq(tusd8.balanceOf(attacker), 0);
        assertEq(uint8(vault.getQueuedPayment(q2).status), uint8(PolicyVault.QueueStatus.Rejected));
    }

    function test_RevertWhen_AgentTriesPrivilegeEscalation() public {
        vm.startPrank(agent);
        vm.expectRevert();
        vault.withdraw(attacker, 100 * ONE_USD8);

        vm.expectRevert();
        vault.configureSession(agent, 1_000 * ONE_USD8, 1_000 * ONE_USD8, uint64(block.timestamp + 30 days), false);

        vm.expectRevert();
        vault.setTrustedFacilitator(attacker);
        vm.stopPrank();
    }

    function test_PayeeUpdateResetsVerification() public {
        assertTrue(registry.isVerifiedPayee(acmeHandleHash));

        // Controller changes payout address -> verification automatically resets to false
        vm.prank(vendorController);
        registry.updatePayee(
            acmeHandleHash,
            "Acme Cloud Inc.",
            attacker,
            spendingPubKey,
            viewingPubKey
        );

        assertFalse(registry.isVerifiedPayee(acmeHandleHash));
    }

    // -------------------------------------------------------------------------
    // Fuzz Test: No amount > perTxLimit can ever auto-execute
    // -------------------------------------------------------------------------

    function testFuzz_NeverExceedsPerTxLimit(uint256 amount) public {
        amount = bound(amount, 50 * ONE_USD8 + 1, 1_000 * ONE_USD8);
        PolicyVault.PaymentAuthorization memory auth = _makeAuth(
            acmeHandleHash,
            stealthAddr1,
            amount,
            keccak256(abi.encodePacked("fuzz-", amount)),
            true
        );
        bytes memory sig = _signPayment(auth, agentPk);

        vm.prank(facilitator);
        vm.expectRevert(
            abi.encodeWithSelector(PolicyVault.ExceedsPerTxLimit.selector, amount, 50 * ONE_USD8)
        );
        vault.executeAgentPaymentWithSig(auth, sig);
    }
}
