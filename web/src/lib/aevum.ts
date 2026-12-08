import { generateRandomPrivateKey, privateKeyToAddress } from "./crypto";

export const AEVUM_NETWORK = {
  chainIdHex: "0xABE5",
  chainIdDec: 44005,
  chainName: "QDay Aevum Testnet",
  rpcUrl: "https://rpc-test.qday.info",
  explorerUrl: "https://explorer-test.qday.info",
  faucetUrl: "https://faucet.qday.info/en",
  nativeCurrency: {
    name: "Test QDAY",
    symbol: "tQDAY",
    decimals: 18,
  },
  tusd8: {
    address: "0x456569838f1d43009A91ebA4263147Afd7233483",
    symbol: "tUSD8",
    decimals: 6,
  },
  contracts: {
    payeeRegistry: "0x0Cfe36a480C0a8e52fc03b2209615815c78B09B6",
    stealthAnnouncer: "0x67fCdEc4031f85181ef61486a307CE4a17D1f9ff",
    policyVault: "0xda5c50464ADEc71cE4346C77aCB24596541945Bd",
  },
};

export type WalletMode = "browser" | "embedded";

export interface ConnectedWalletSession {
  address: string;
  chainId: number;
  mode: WalletMode;
}

const EMBEDDED_WALLET_KEY = "aegispay-embedded-wallet-v1";
const ACTIVE_SESSION_KEY = "aegispay-active-wallet-v1";
export const WALLET_SYNC_EVENT = "aegispay-wallet-sync";

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
}

function getEthereum(): EthereumProvider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { ethereum?: EthereumProvider };
  return w.ethereum ?? null;
}

function getOrCreateEmbeddedWallet(): { privateKey: string; address: string } {
  if (typeof window === "undefined") {
    const pk = "0x00000000000000000000000000000000000000000000000000000000000b0b01";
    return { privateKey: pk, address: privateKeyToAddress(pk) };
  }
  try {
    const raw = window.localStorage.getItem(EMBEDDED_WALLET_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { privateKey: string; address: string };
      if (parsed?.privateKey && parsed?.address) return parsed;
    }
  } catch {
    // Ignore storage read errors
  }
  const privateKey = generateRandomPrivateKey();
  const address = privateKeyToAddress(privateKey);
  const bundle = { privateKey, address };
  try {
    window.localStorage.setItem(EMBEDDED_WALLET_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors
  }
  return bundle;
}

function saveAndBroadcastWallet(session: ConnectedWalletSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      window.localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(ACTIVE_SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new CustomEvent<ConnectedWalletSession | null>(WALLET_SYNC_EVENT, { detail: session }));
}

export function getSavedWalletSession(): ConnectedWalletSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ConnectedWalletSession;
    return parsed?.address ? parsed : null;
  } catch {
    return null;
  }
}

export function disconnectWallet(): void {
  saveAndBroadcastWallet(null);
}

async function ensureBrowserChainAevum(eth: EthereumProvider): Promise<number> {
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: AEVUM_NETWORK.chainIdHex }],
    });
    return AEVUM_NETWORK.chainIdDec;
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902 || code === -32603) {
      await eth.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: AEVUM_NETWORK.chainIdHex,
            chainName: AEVUM_NETWORK.chainName,
            rpcUrls: [AEVUM_NETWORK.rpcUrl],
            blockExplorerUrls: [AEVUM_NETWORK.explorerUrl],
            nativeCurrency: AEVUM_NETWORK.nativeCurrency,
          },
        ],
      });
      return AEVUM_NETWORK.chainIdDec;
    }
    throw err;
  }
}

export async function connectWallet(): Promise<ConnectedWalletSession> {
  const eth = getEthereum();
  if (eth) {
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      if (accounts && accounts.length > 0) {
        const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
        let chainId = parseInt(chainHex, 16) || AEVUM_NETWORK.chainIdDec;
        if (chainId !== AEVUM_NETWORK.chainIdDec) {
          chainId = await ensureBrowserChainAevum(eth);
        }
        const session: ConnectedWalletSession = {
          address: accounts[0],
          chainId,
          mode: "browser",
        };
        saveAndBroadcastWallet(session);
        return session;
      }
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 4001) {
        throw new Error("Wallet connection or network switch was cancelled.");
      }
    }
  }

  const embedded = getOrCreateEmbeddedWallet();
  const session: ConnectedWalletSession = {
    address: embedded.address,
    chainId: AEVUM_NETWORK.chainIdDec,
    mode: "embedded",
  };
  saveAndBroadcastWallet(session);
  return session;
}

export async function switchOrAddAevumNetwork(): Promise<string> {
  const eth = getEthereum();
  if (!eth) {
    const embedded = getOrCreateEmbeddedWallet();
    const session: ConnectedWalletSession = {
      address: embedded.address,
      chainId: AEVUM_NETWORK.chainIdDec,
      mode: "embedded",
    };
    saveAndBroadcastWallet(session);
    return `Connected built-in demo wallet (${shortAddr(embedded.address)}) on QDay Network.`;
  }
  await ensureBrowserChainAevum(eth);
  const existing = getSavedWalletSession();
  if (existing && existing.mode === "browser") {
    saveAndBroadcastWallet({ ...existing, chainId: AEVUM_NETWORK.chainIdDec });
  }
  return "Switched browser wallet to QDay Aevum Network (44005).";
}

export async function watchTusd8Asset(): Promise<string> {
  const eth = getEthereum();
  if (!eth) {
    const embedded = getOrCreateEmbeddedWallet();
    saveAndBroadcastWallet({
      address: embedded.address,
      chainId: AEVUM_NETWORK.chainIdDec,
      mode: "embedded",
    });
    return `Digital Dollars (${AEVUM_NETWORK.tusd8.symbol}) enabled in built-in demo wallet ${shortAddr(embedded.address)}.`;
  }
  await eth.request({
    method: "wallet_watchAsset",
    params: {
      type: "ERC20",
      options: {
        address: AEVUM_NETWORK.tusd8.address,
        symbol: AEVUM_NETWORK.tusd8.symbol,
        decimals: AEVUM_NETWORK.tusd8.decimals,
      },
    },
  });
  return "Added Digital Dollars (tUSD8) to your browser wallet.";
}

export function shortAddr(addr: string): string {
  if (!addr || addr.length < 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
