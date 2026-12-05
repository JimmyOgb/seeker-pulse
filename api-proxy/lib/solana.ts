import { getSeekerGenesisTokens } from '@solana-mobile/skr-genesis-token';
import { address, createSolanaRpc, getBase58Encoder } from '@solana/kit';

export const SGT_GROUP_MINT = 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te';
export const SOL_NATIVE_MINT = 'So11111111111111111111111111111111111111112';

const base58Encoder = getBase58Encoder();

export function isValidSolanaPubkey(value: string): boolean {
  if (!value || typeof value !== 'string') return false;
  // Base58 pubkeys are 32-44 chars and decode to exactly 32 bytes
  if (value.length < 32 || value.length > 44) return false;
  try {
    const decoded = base58Encoder.encode(value);
    return decoded.length === 32;
  } catch {
    return false;
  }
}

export function getMainnetRpc() {
  const url = process.env.SOLANA_MAINNET_RPC_URL || 'https://api.mainnet-beta.solana.com';
  return createSolanaRpc(url);
}

export interface SgtCheckResult {
  verified: boolean;
  status: 'verified' | 'unverified' | 'rpc_error';
  groupMint: string;
  mints: string[];
}

export async function checkSgtOwnership(walletAddress: string): Promise<SgtCheckResult> {
  try {
    const rpc = getMainnetRpc();
    const tokens = await getSeekerGenesisTokens(rpc, address(walletAddress));
    const mints = tokens.map((t) => String(t.mint));
    return {
      verified: mints.length > 0,
      status: mints.length > 0 ? 'verified' : 'unverified',
      groupMint: SGT_GROUP_MINT,
      mints,
    };
  } catch {
    return {
      verified: false,
      status: 'rpc_error',
      groupMint: SGT_GROUP_MINT,
      mints: [],
    };
  }
}

export interface MintAuthorityResult {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  decimals: number | null;
  supply: string | null;
  rpcChecked: boolean;
}

export async function getMintAuthorities(mintAddress: string): Promise<MintAuthorityResult> {
  try {
    const rpc = getMainnetRpc();
    const info = await rpc
      .getAccountInfo(address(mintAddress), { encoding: 'jsonParsed' })
      .send();

    const parsed = (info.value?.data as { parsed?: { info?: Record<string, unknown> } } | undefined)
      ?.parsed?.info;

    if (!parsed) {
      return {
        mintAuthority: null,
        freezeAuthority: null,
        decimals: null,
        supply: null,
        rpcChecked: false,
      };
    }

    return {
      mintAuthority: typeof parsed.mintAuthority === 'string' ? parsed.mintAuthority : null,
      freezeAuthority: typeof parsed.freezeAuthority === 'string' ? parsed.freezeAuthority : null,
      decimals: typeof parsed.decimals === 'number' ? parsed.decimals : null,
      supply: typeof parsed.supply === 'string' ? parsed.supply : null,
      rpcChecked: true,
    };
  } catch {
    return {
      mintAuthority: null,
      freezeAuthority: null,
      decimals: null,
      supply: null,
      rpcChecked: false,
    };
  }
}
