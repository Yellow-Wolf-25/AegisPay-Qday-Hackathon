// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

import {PayeeRegistry} from "./PayeeRegistry.sol";
import {StealthAnnouncer} from "./StealthAnnouncer.sol";

/// @title PolicyVault
/// @notice Guardrailed tUSD8 smart-account vault supporting x402 EIP-712 scoped session keys,
///         Confirmation of Payee enforcement, private stealth settlement, Human-in-the-Loop
///         approval queue, and an instant 1-click Kill Switch on QDay Aevum (Chain ID 44005).
contract PolicyVault is Ownable, ReentrancyGuard, EIP712 {
    using SafeERC20 for IERC20;

    bytes32 public constant PAYMENT_AUTH_TYPEHASH = keccak256(
        "PaymentAuthorization(address sessionSigner,bytes32 payeeHandleHash,address recipient,uint256 amount,bytes32 invoiceRef,bytes32 nonce,uint64 validAfter,uint64 validBefore,bool isStealth,bytes32 ephemeralPubKeyHash,bytes32 metadataHash)"
    );

    bytes32 public constant QUEUE_AUTH_TYPEHASH = keccak256(
        "QueueAuthorization(address sessionSigner,bytes32 payeeHandleHash,address recipient,uint256 amount,bytes32 invoiceRef,bytes32 nonce,uint64 validAfter,uint64 validBefore,bool isStealth,bytes32 ephemeralPubKeyHash,bytes32 metadataHash)"
    );

    struct SessionPolicy {
        uint256 perTxLimit;          // Max tUSD8 (6 decimals) auto-approved per payment
        uint256 totalLimit;          // Cumulative tUSD8 budget for this session
        uint256 spent;               // Amount spent so far
        uint64 expiresAt;            // Session expiration timestamp
        bool requireVerifiedPayee;   // Enforces Confirmation of Payee via PayeeRegistry
        bool active;                 // True if session was created
        bool revoked;                // Instant Kill Switch flag
    }

    struct PaymentAuthorization {
        address sessionSigner;
        bytes32 payeeHandleHash;
        address recipient;           // Standard payoutAddress OR derived 1-time stealthAddress
        uint256 amount;              // tUSD8 amount (6 decimals)
        bytes32 invoiceRef;          // Hash of invoice ID / memo for verifiable audit trail
        bytes32 nonce;               // Single-use 32-byte anti-replay nonce (x402 / EIP-3009 style)
        uint64 validAfter;           // Earliest execution timestamp
        uint64 validBefore;          // Latest execution timestamp
        bool isStealth;              // True if settling to 1-time stealthAddress + announcing
        bytes ephemeralPubKey;       // 33-byte compressed secp256k1 ephemeral pubkey (when isStealth)
        bytes metadata;              // Stealth metadata (view tag + encrypted hint)
    }

    enum QueueStatus {
        None,
        Pending,
        Approved,
        Rejected
    }

    struct QueuedPayment {
        uint256 id;
        address sessionSigner;
        bytes32 payeeHandleHash;
        address recipient;
        uint256 amount;
        bytes32 invoiceRef;
        bool isStealth;
        bytes ephemeralPubKey;
        bytes metadata;
        string reason;
        uint64 queuedAt;
        QueueStatus status;
    }

    IERC20 public immutable token;
    PayeeRegistry public immutable payeeRegistry;
    StealthAnnouncer public immutable stealthAnnouncer;

    /// @notice Optional trusted facilitator (Rust operator) that mathematically validates stealth
    ///         derivations before settling stealth payments. If address(0), any relayer may submit.
    address public trustedFacilitator;

    mapping(address => SessionPolicy) public sessions;
    mapping(bytes32 => bool) public usedNonces;
    mapping(bytes32 => bool) public settledInvoices;
    mapping(uint256 => QueuedPayment) private _queuedPayments;
    uint256 public nextQueueId = 1;

    error ZeroAddress();
    error ZeroAmount();
    error InvalidPolicy();
    error SessionNotFound();
    error SessionRevokedError();
    error SessionExpired();
    error AuthorizationNotYetValid();
    error AuthorizationExpired();
    error NonceAlreadyUsed(bytes32 nonce);
    error DuplicateInvoice(bytes32 payeeHandleHash, bytes32 invoiceRef);
    error InvalidSignature();
    error UnauthorizedFacilitator();
    error ExceedsPerTxLimit(uint256 amount, uint256 limit);
    error ExceedsTotalBudget(uint256 requested, uint256 remaining);
    error PayeeNotVerified(bytes32 handleHash);
    error PayeeRecipientMismatch(address provided, address expected);
    error PayeeStealthNotEnabled(bytes32 handleHash);
    error InvalidStealthPayload();
    error InsufficientVaultBalance(uint256 requested, uint256 available);
    error QueueItemNotPending(uint256 queueId);

    event VaultDeposited(address indexed from, uint256 amount);
    event VaultWithdrawn(address indexed to, uint256 amount);
    event TrustedFacilitatorUpdated(address indexed facilitator);

    event SessionConfigured(
        address indexed signer,
        uint256 perTxLimit,
        uint256 totalLimit,
        uint64 expiresAt,
        bool requireVerifiedPayee
    );
    event SessionRevoked(address indexed signer, uint64 revokedAt);

    event PaymentExecuted(
        bytes32 indexed nonce,
        address indexed sessionSigner,
        bytes32 indexed payeeHandleHash,
        address recipient,
        uint256 amount,
        bytes32 invoiceRef,
        bool isStealth
    );
    event PaymentQueued(
        uint256 indexed queueId,
        address indexed sessionSigner,
        bytes32 indexed payeeHandleHash,
        address recipient,
        uint256 amount,
        bytes32 invoiceRef,
        bool isStealth,
        string reason
    );
    event QueuedPaymentApproved(
        uint256 indexed queueId,
        bytes32 indexed payeeHandleHash,
        address recipient,
        uint256 amount,
        bool isStealth
    );
    event QueuedPaymentRejected(uint256 indexed queueId, string reason);

    constructor(
        address initialOwner,
        address tokenAddress,
        address payeeRegistryAddress,
        address stealthAnnouncerAddress,
        address initialFacilitator
    ) Ownable(initialOwner) EIP712("AegisPayPolicyVault", "1") {
        if (
            tokenAddress == address(0) ||
            payeeRegistryAddress == address(0) ||
            stealthAnnouncerAddress == address(0) ||
            initialFacilitator == address(0)
        ) {
            revert ZeroAddress();
        }
        token = IERC20(tokenAddress);
        payeeRegistry = PayeeRegistry(payeeRegistryAddress);
        stealthAnnouncer = StealthAnnouncer(stealthAnnouncerAddress);
        trustedFacilitator = initialFacilitator;
    }

    // -------------------------------------------------------------------------
    // Vault Treasury Management (Owner Only)
    // -------------------------------------------------------------------------

    /// @notice Deposit tUSD8 into the PolicyVault (caller must approve first).
    function deposit(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        token.safeTransferFrom(msg.sender, address(this), amount);
        emit VaultDeposited(msg.sender, amount);
    }

    /// @notice Withdraw tUSD8 from the PolicyVault (owner only — session keys can NEVER call this).
    function withdraw(address to, uint256 amount) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();
        uint256 bal = token.balanceOf(address(this));
        if (amount > bal) revert InsufficientVaultBalance(amount, bal);

        token.safeTransfer(to, amount);
        emit VaultWithdrawn(to, amount);
    }

    /// @notice Set the trusted facilitator address (e.g. AegisPay Rust Operator).
    function setTrustedFacilitator(address facilitator) external onlyOwner {
        if (facilitator == address(0)) revert ZeroAddress();
        trustedFacilitator = facilitator;
        emit TrustedFacilitatorUpdated(facilitator);
    }

    // -------------------------------------------------------------------------
    // Scoped Session Key Management & Instant Kill Switch (Owner Only)
    // -------------------------------------------------------------------------

    /// @notice Configure or replace a scoped session key for an AI Copilot or ops manager.
    function configureSession(
        address signer,
        uint256 perTxLimit,
        uint256 totalLimit,
        uint64 expiresAt,
        bool requireVerifiedPayee
    ) external onlyOwner {
        if (signer == address(0)) revert ZeroAddress();
        if (perTxLimit == 0 || totalLimit == 0 || perTxLimit > totalLimit) revert InvalidPolicy();
        if (expiresAt <= block.timestamp) revert InvalidPolicy();

        sessions[signer] = SessionPolicy({
            perTxLimit: perTxLimit,
            totalLimit: totalLimit,
            spent: 0,
            expiresAt: expiresAt,
            requireVerifiedPayee: requireVerifiedPayee,
            active: true,
            revoked: false
        });

        emit SessionConfigured(signer, perTxLimit, totalLimit, expiresAt, requireVerifiedPayee);
    }

    /// @notice 1-Click Kill Switch: immediately and permanently revokes a session key on-chain.
    function revokeSession(address signer) external onlyOwner {
        SessionPolicy storage s = sessions[signer];
        if (!s.active) revert SessionNotFound();
        s.revoked = true;
        emit SessionRevoked(signer, uint64(block.timestamp));
    }

    // -------------------------------------------------------------------------
    // Guardrailed x402 Agent Execution (EIP-712 Signed by Scoped Session Key)
    // -------------------------------------------------------------------------

    /// @notice Execute an x402-compatible, EIP-712 signed tUSD8 payment under strict on-chain guardrails.
    function executeAgentPaymentWithSig(
        PaymentAuthorization calldata auth,
        bytes calldata signature
    ) external nonReentrant {
        // 1. Validate basic payload & authorization time window
        if (auth.recipient == address(0)) revert ZeroAddress();
        if (auth.amount == 0) revert ZeroAmount();
        if (block.timestamp < auth.validAfter) revert AuthorizationNotYetValid();
        if (block.timestamp > auth.validBefore) revert AuthorizationExpired();
        if (usedNonces[auth.nonce]) revert NonceAlreadyUsed(auth.nonce);
        bytes32 invoiceKey = keccak256(abi.encode(auth.payeeHandleHash, auth.invoiceRef));
        if (settledInvoices[invoiceKey]) revert DuplicateInvoice(auth.payeeHandleHash, auth.invoiceRef);

        // 2. Validate session key status & guardrails
        SessionPolicy storage s = sessions[auth.sessionSigner];
        if (!s.active) revert SessionNotFound();
        if (s.revoked) revert SessionRevokedError();
        if (block.timestamp > s.expiresAt) revert SessionExpired();

        // 3. Verify EIP-712 signature matches declared sessionSigner
        bytes32 digest = hashPaymentAuthorization(auth);
        address recovered = ECDSA.recover(digest, signature);
        if (recovered != auth.sessionSigner) revert InvalidSignature();

        // 4. Enforce spend caps
        if (auth.amount > s.perTxLimit) {
            revert ExceedsPerTxLimit(auth.amount, s.perTxLimit);
        }
        uint256 remaining = s.totalLimit - s.spent;
        if (auth.amount > remaining) {
            revert ExceedsTotalBudget(auth.amount, remaining);
        }

        // 5. Enforce Confirmation of Payee & stealth safety
        if (auth.isStealth) {
            if (msg.sender != trustedFacilitator) {
                revert UnauthorizedFacilitator();
            }
            if (
                auth.ephemeralPubKey.length != 33 ||
                (uint8(auth.ephemeralPubKey[0]) != 0x02 && uint8(auth.ephemeralPubKey[0]) != 0x03)
            ) {
                revert InvalidStealthPayload();
            }
        }

        if (s.requireVerifiedPayee) {
            if (!payeeRegistry.isVerifiedPayee(auth.payeeHandleHash)) {
                revert PayeeNotVerified(auth.payeeHandleHash);
            }
            PayeeRegistry.Payee memory payee = payeeRegistry.getPayee(auth.payeeHandleHash);
            if (auth.isStealth) {
                if (payee.spendingPubKey.length != 33 || payee.viewingPubKey.length != 33) {
                    revert PayeeStealthNotEnabled(auth.payeeHandleHash);
                }
            } else {
                // Hard on-chain recipient binding: prevents compromised agent from redirecting payout
                if (auth.recipient != payee.payoutAddress) {
                    revert PayeeRecipientMismatch(auth.recipient, payee.payoutAddress);
                }
            }
        }

        // 6. Check vault balance
        uint256 bal = token.balanceOf(address(this));
        if (auth.amount > bal) revert InsufficientVaultBalance(auth.amount, bal);

        // 7. Effects BEFORE Interactions (CEI)
        usedNonces[auth.nonce] = true;
        settledInvoices[invoiceKey] = true;
        s.spent += auth.amount;

        // 8. Interactions: transfer tUSD8 and emit stealth announcement if stealth
        token.safeTransfer(auth.recipient, auth.amount);
        if (auth.isStealth) {
            stealthAnnouncer.announce(
                stealthAnnouncer.SCHEME_SECP256K1_VIEW_TAG(),
                auth.recipient,
                auth.ephemeralPubKey,
                auth.metadata
            );
        }

        emit PaymentExecuted(
            auth.nonce,
            auth.sessionSigner,
            auth.payeeHandleHash,
            auth.recipient,
            auth.amount,
            auth.invoiceRef,
            auth.isStealth
        );
    }

    // -------------------------------------------------------------------------
    // Human-in-the-Loop Approval Queue (Over-Limit or Unverified Payments)
    // -------------------------------------------------------------------------

    /// @notice Queue an out-of-policy payment for manual owner approval (requires valid active session sig).
    function queuePaymentWithSig(
        PaymentAuthorization calldata auth,
        string calldata reason,
        bytes calldata signature
    ) external nonReentrant returns (uint256 queueId) {
        if (auth.recipient == address(0)) revert ZeroAddress();
        if (auth.amount == 0) revert ZeroAmount();
        if (block.timestamp < auth.validAfter) revert AuthorizationNotYetValid();
        if (block.timestamp > auth.validBefore) revert AuthorizationExpired();
        if (usedNonces[auth.nonce]) revert NonceAlreadyUsed(auth.nonce);
        if (
            auth.isStealth &&
            (auth.ephemeralPubKey.length != 33 ||
                (uint8(auth.ephemeralPubKey[0]) != 0x02 && uint8(auth.ephemeralPubKey[0]) != 0x03))
        ) {
            revert InvalidStealthPayload();
        }

        SessionPolicy storage s = sessions[auth.sessionSigner];
        if (!s.active) revert SessionNotFound();
        if (s.revoked) revert SessionRevokedError();
        if (block.timestamp > s.expiresAt) revert SessionExpired();

        bytes32 digest = hashQueueAuthorization(auth);
        address recovered = ECDSA.recover(digest, signature);
        if (recovered != auth.sessionSigner) revert InvalidSignature();

        usedNonces[auth.nonce] = true;

        queueId = nextQueueId++;
        _queuedPayments[queueId] = QueuedPayment({
            id: queueId,
            sessionSigner: auth.sessionSigner,
            payeeHandleHash: auth.payeeHandleHash,
            recipient: auth.recipient,
            amount: auth.amount,
            invoiceRef: auth.invoiceRef,
            isStealth: auth.isStealth,
            ephemeralPubKey: auth.ephemeralPubKey,
            metadata: auth.metadata,
            reason: reason,
            queuedAt: uint64(block.timestamp),
            status: QueueStatus.Pending
        });

        emit PaymentQueued(
            queueId,
            auth.sessionSigner,
            auth.payeeHandleHash,
            auth.recipient,
            auth.amount,
            auth.invoiceRef,
            auth.isStealth,
            reason
        );
    }

    /// @notice Owner approves and settles a queued payment.
    function approveQueuedPayment(uint256 queueId) external onlyOwner nonReentrant {
        QueuedPayment storage item = _queuedPayments[queueId];
        if (item.status != QueueStatus.Pending) revert QueueItemNotPending(queueId);

        uint256 bal = token.balanceOf(address(this));
        if (item.amount > bal) revert InsufficientVaultBalance(item.amount, bal);

        item.status = QueueStatus.Approved;

        token.safeTransfer(item.recipient, item.amount);
        if (item.isStealth) {
            stealthAnnouncer.announce(
                stealthAnnouncer.SCHEME_SECP256K1_VIEW_TAG(),
                item.recipient,
                item.ephemeralPubKey,
                item.metadata
            );
        }

        emit QueuedPaymentApproved(queueId, item.payeeHandleHash, item.recipient, item.amount, item.isStealth);
    }

    /// @notice Owner rejects a queued payment (no funds move).
    function rejectQueuedPayment(uint256 queueId, string calldata reason) external onlyOwner {
        QueuedPayment storage item = _queuedPayments[queueId];
        if (item.status != QueueStatus.Pending) revert QueueItemNotPending(queueId);

        item.status = QueueStatus.Rejected;
        emit QueuedPaymentRejected(queueId, reason);
    }

    // -------------------------------------------------------------------------
    // View Helpers & EIP-712 Hashing
    // -------------------------------------------------------------------------

    function getQueuedPayment(uint256 queueId) external view returns (QueuedPayment memory) {
        return _queuedPayments[queueId];
    }

    function vaultBalance() external view returns (uint256) {
        return token.balanceOf(address(this));
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    function hashPaymentAuthorization(PaymentAuthorization calldata auth) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                PAYMENT_AUTH_TYPEHASH,
                auth.sessionSigner,
                auth.payeeHandleHash,
                auth.recipient,
                auth.amount,
                auth.invoiceRef,
                auth.nonce,
                auth.validAfter,
                auth.validBefore,
                auth.isStealth,
                keccak256(auth.ephemeralPubKey),
                keccak256(auth.metadata)
            )
        );
        return _hashTypedDataV4(structHash);
    }

    function hashQueueAuthorization(PaymentAuthorization calldata auth) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                QUEUE_AUTH_TYPEHASH,
                auth.sessionSigner,
                auth.payeeHandleHash,
                auth.recipient,
                auth.amount,
                auth.invoiceRef,
                auth.nonce,
                auth.validAfter,
                auth.validBefore,
                auth.isStealth,
                keccak256(auth.ephemeralPubKey),
                keccak256(auth.metadata)
            )
        );
        return _hashTypedDataV4(structHash);
    }
}
