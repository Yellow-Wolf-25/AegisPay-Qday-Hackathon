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

interface EthereumProvider {
  request: (args: { method: string; params?: unknown[] | Record<string, unknown> }) => Promise<unknown>;
  on?: (event: string, cb: (...args: unknown[]) => void) => void;
}

function getEthereum(): EthereumProvider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { ethereum?: EthereumProvider };
  return w.ethereum ?? null;
}

export async function connectWallet(): Promise<{ address: string; chainId: number }> {
  const eth = getEthereum();
  if (!eth) {
    throw new Error("No EVM wallet detected. Install MetaMask or Rabby, or continue in AegisPay Testnet Demo Mode.");
  }
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts || accounts.length === 0) {
    throw new Error("Wallet connection was rejected.");
  }
  const chainHex = (await eth.request({ method: "eth_chainId" })) as string;
  return {
    address: accounts[0],
    chainId: parseInt(chainHex, 16),
  };
}

export async function switchOrAddAevumNetwork(): Promise<void> {
  const eth = getEthereum();
  if (!eth) {
    throw new Error("No browser wallet found. Install MetaMask or Rabby to add QDay Aevum Testnet.");
  }
  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: AEVUM_NETWORK.chainIdHex }],
    });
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
    } else {
      throw err;
    }
  }
}

export async function watchTusd8Asset(): Promise<void> {
  const eth = getEthereum();
  if (!eth) throw new Error("No browser wallet detected.");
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
}

export function shortAddr(addr: string): string {
  if (!addr || addr.length < 12) return addr;
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}
