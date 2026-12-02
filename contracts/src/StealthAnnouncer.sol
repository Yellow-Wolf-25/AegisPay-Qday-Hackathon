// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title StealthAnnouncer
/// @notice Lightweight ERC-5564-compatible announcer for private stealth tUSD8 payments on QDay Aevum.
/// @dev Receivers (and read-only auditors holding a Viewing Key) scan Announcement events locally
///      to discover incoming stealth payments without exposing the receiver's main wallet on-chain.
contract StealthAnnouncer {
    /// @notice Scheme ID 1 = secp256k1 with view tag (ERC-5564 standard scheme).
    uint256 public constant SCHEME_SECP256K1_VIEW_TAG = 1;

    uint256 public announcementCount;

    error ZeroStealthAddress();
    error InvalidEphemeralPubKey();

    event Announcement(
        uint256 indexed schemeId,
        address indexed stealthAddress,
        address indexed caller,
        bytes ephemeralPubKey,
        bytes metadata
    );

    /// @notice Emit a stealth payment announcement containing the 33-byte compressed ephemeral pubkey
    ///         and optional metadata (byte 0 = view tag, followed by token/amount/invoiceRef hints).
    function announce(
        uint256 schemeId,
        address stealthAddress,
        bytes calldata ephemeralPubKey,
        bytes calldata metadata
    ) external {
        if (stealthAddress == address(0)) revert ZeroStealthAddress();
        if (
            ephemeralPubKey.length != 33 ||
            (uint8(ephemeralPubKey[0]) != 0x02 && uint8(ephemeralPubKey[0]) != 0x03)
        ) {
            revert InvalidEphemeralPubKey();
        }

        unchecked {
            announcementCount += 1;
        }

        emit Announcement(schemeId, stealthAddress, msg.sender, ephemeralPubKey, metadata);
    }
}
