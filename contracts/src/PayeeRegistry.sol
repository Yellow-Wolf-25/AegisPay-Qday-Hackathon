// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title PayeeRegistry
/// @notice On-chain Confirmation of Payee (CoP) & ERC-5564-style Stealth Meta-Address registry for AegisPay.
/// @dev Maps human-readable handles (e.g. "acme-cloud") to verified identities, payout addresses,
///      and 33-byte compressed secp256k1 spending/viewing public keys for private stealth receiving.
contract PayeeRegistry is Ownable {
    struct Payee {
        address controller;
        string handle;
        string displayName;
        address payoutAddress;
        bytes spendingPubKey; // 33-byte compressed secp256k1 pubkey (empty if stealth disabled)
        bytes viewingPubKey;  // 33-byte compressed secp256k1 pubkey (used for scanning & read-only Auditor View Key)
        bool verified;
        bool active;
        uint64 registeredAt;
    }

    mapping(bytes32 => Payee) private _payees;
    mapping(address => bool) public verifiers;
    bytes32[] private _handleHashes;

    error EmptyHandle();
    error EmptyDisplayName();
    error ZeroAddress();
    error InvalidStealthPubKeyLength();
    error HandleAlreadyRegistered(bytes32 handleHash);
    error PayeeNotFound(bytes32 handleHash);
    error NotPayeeController();
    error NotVerifier();

    event VerifierUpdated(address indexed verifier, bool allowed);
    event PayeeRegistered(
        bytes32 indexed handleHash,
        string handle,
        string displayName,
        address indexed controller,
        address payoutAddress,
        bool stealthEnabled
    );
    event PayeeUpdated(
        bytes32 indexed handleHash,
        string displayName,
        address payoutAddress,
        bool stealthEnabled
    );
    event PayeeVerificationChanged(bytes32 indexed handleHash, bool verified, address indexed verifier);
    event PayeeDeactivated(bytes32 indexed handleHash);

    modifier onlyVerifier() {
        if (!verifiers[msg.sender] && msg.sender != owner()) revert NotVerifier();
        _;
    }

    constructor(address initialOwner) Ownable(initialOwner) {
        verifiers[initialOwner] = true;
    }

    /// @notice Compute canonical handle hash from a lowercase handle string (e.g., "acme-cloud").
    function computeHandleHash(string calldata handle) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(handle));
    }

    /// @notice Grant or revoke Confirmation of Payee verifier privileges.
    function setVerifier(address verifier, bool allowed) external onlyOwner {
        if (verifier == address(0)) revert ZeroAddress();
        verifiers[verifier] = allowed;
        emit VerifierUpdated(verifier, allowed);
    }

    /// @notice Register a new payee handle with standard payout address and optional stealth meta-address.
    function registerPayee(
        string calldata handle,
        string calldata displayName,
        address payoutAddress,
        bytes calldata spendingPubKey,
        bytes calldata viewingPubKey
    ) external returns (bytes32 handleHash) {
        if (bytes(handle).length == 0) revert EmptyHandle();
        if (bytes(displayName).length == 0) revert EmptyDisplayName();
        if (payoutAddress == address(0)) revert ZeroAddress();

        bool stealthEnabled = _validateStealthKeys(spendingPubKey, viewingPubKey);

        handleHash = computeHandleHash(handle);
        if (_payees[handleHash].controller != address(0)) {
            revert HandleAlreadyRegistered(handleHash);
        }

        _payees[handleHash] = Payee({
            controller: msg.sender,
            handle: handle,
            displayName: displayName,
            payoutAddress: payoutAddress,
            spendingPubKey: spendingPubKey,
            viewingPubKey: viewingPubKey,
            verified: false,
            active: true,
            registeredAt: uint64(block.timestamp)
        });
        _handleHashes.push(handleHash);

        emit PayeeRegistered(handleHash, handle, displayName, msg.sender, payoutAddress, stealthEnabled);
    }

    /// @notice Update payee metadata, payout address, or stealth keys (controller only).
    /// @dev Changing payout address or stealth keys resets verification status for Confirmation of Payee safety.
    function updatePayee(
        bytes32 handleHash,
        string calldata displayName,
        address payoutAddress,
        bytes calldata spendingPubKey,
        bytes calldata viewingPubKey
    ) external {
        Payee storage p = _payees[handleHash];
        if (p.controller == address(0)) revert PayeeNotFound(handleHash);
        if (p.controller != msg.sender) revert NotPayeeController();
        if (bytes(displayName).length == 0) revert EmptyDisplayName();
        if (payoutAddress == address(0)) revert ZeroAddress();

        bool stealthEnabled = _validateStealthKeys(spendingPubKey, viewingPubKey);

        bool destinationChanged = (
            p.payoutAddress != payoutAddress ||
            keccak256(p.spendingPubKey) != keccak256(spendingPubKey) ||
            keccak256(p.viewingPubKey) != keccak256(viewingPubKey)
        );

        p.displayName = displayName;
        p.payoutAddress = payoutAddress;
        p.spendingPubKey = spendingPubKey;
        p.viewingPubKey = viewingPubKey;
        p.active = true;

        if (destinationChanged && p.verified) {
            p.verified = false;
            emit PayeeVerificationChanged(handleHash, false, msg.sender);
        }

        emit PayeeUpdated(handleHash, displayName, payoutAddress, stealthEnabled);
    }

    /// @notice Attest or revoke Confirmation of Payee verification status.
    function setVerification(bytes32 handleHash, bool verified) external onlyVerifier {
        Payee storage p = _payees[handleHash];
        if (p.controller == address(0)) revert PayeeNotFound(handleHash);
        p.verified = verified;
        emit PayeeVerificationChanged(handleHash, verified, msg.sender);
    }

    /// @notice Deactivate a payee handle (controller or verifier).
    function deactivatePayee(bytes32 handleHash) external {
        Payee storage p = _payees[handleHash];
        if (p.controller == address(0)) revert PayeeNotFound(handleHash);
        if (msg.sender != p.controller && !verifiers[msg.sender] && msg.sender != owner()) {
            revert NotPayeeController();
        }
        p.active = false;
        p.verified = false;
        emit PayeeDeactivated(handleHash);
    }

    /// @notice Check if a handle is active and verified for Confirmation of Payee.
    function isVerifiedPayee(bytes32 handleHash) external view returns (bool) {
        Payee storage p = _payees[handleHash];
        return p.active && p.verified;
    }

    /// @notice Check if a handle has valid stealth keys registered and is active.
    function hasStealthMetaAddress(bytes32 handleHash) external view returns (bool) {
        Payee storage p = _payees[handleHash];
        return p.active && p.spendingPubKey.length == 33 && p.viewingPubKey.length == 33;
    }

    /// @notice Get full payee record by handleHash.
    function getPayee(bytes32 handleHash) external view returns (Payee memory) {
        return _payees[handleHash];
    }

    /// @notice Get total count of registered payees.
    function getPayeeCount() external view returns (uint256) {
        return _handleHashes.length;
    }

    /// @notice Get handleHash at index for enumeration.
    function getHandleHashAt(uint256 index) external view returns (bytes32) {
        return _handleHashes[index];
    }

    function _validateStealthKeys(
        bytes calldata spendingPubKey,
        bytes calldata viewingPubKey
    ) internal pure returns (bool stealthEnabled) {
        if (spendingPubKey.length == 0 && viewingPubKey.length == 0) {
            return false;
        }
        if (
            spendingPubKey.length != 33 ||
            viewingPubKey.length != 33 ||
            (uint8(spendingPubKey[0]) != 0x02 && uint8(spendingPubKey[0]) != 0x03) ||
            (uint8(viewingPubKey[0]) != 0x02 && uint8(viewingPubKey[0]) != 0x03)
        ) {
            revert InvalidStealthPubKeyLength();
        }
        return true;
    }
}
