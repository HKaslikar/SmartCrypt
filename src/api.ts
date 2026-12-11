import type { CoinDetail, Currency, MarketCoin } from "./types";

const BASE_URL = import.meta.env.DEV
  ? "/api/coingecko"
  : "https://api.coingecko.com/api/v3";
const responseCache = new Map<string, { expiresAt: number; value: unknown }>();
const pendingRequests = new Map<string, Promise<unknown>>();

async function getCachedJson<T>(url: string, ttlMs: number): Promise<T> {
  const cached = responseCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.value as T;

  let request = pendingRequests.get(url);
  if (!request) {
    request = fetch(url).then(async (response) => {
      if (!response.ok) {
        if (response.status === 429) {
          throw new Error(
            "CoinGecko rate limit reached. Wait a minute, then retry.",
          );
        }
        throw new Error(`CoinGecko request failed (${response.status}).`);
      }
      return response.json();
    });
    pendingRequests.set(url, request);
  }

  try {
    const value = await request;
    responseCache.set(url, { expiresAt: Date.now() + ttlMs, value });
    return value as T;
  } finally {
    if (pendingRequests.get(url) === request) pendingRequests.delete(url);
  }
}

const fallbackMarkets: MarketCoin[] = [
  {
    id: "bitcoin",
    symbol: "btc",
    name: "Bitcoin",
    image: "https://assets.coingecko.com/coins/images/1/large/bitcoin.png",
    current_price: 97240,
    market_cap: 1920000000000,
    market_cap_rank: 1,
    fully_diluted_valuation: 2040000000000,
    total_volume: 48900000000,
    high_24h: 98120,
    low_24h: 95600,
    price_change_24h: 1120,
    price_change_percentage_24h: 1.16,
    circulating_supply: 19740000,
    sparkline_in_7d: { price: [95500, 96100, 95850, 96800, 96450, 97240] },
  },
  {
    id: "ethereum",
    symbol: "eth",
    name: "Ethereum",
    image: "https://assets.coingecko.com/coins/images/279/large/ethereum.png",
    current_price: 3184,
    market_cap: 383000000000,
    market_cap_rank: 2,
    fully_diluted_valuation: 383000000000,
    total_volume: 24800000000,
    high_24h: 3228,
    low_24h: 3105,
    price_change_24h: 31,
    price_change_percentage_24h: 0.98,
    circulating_supply: 120300000,
    sparkline_in_7d: { price: [3080, 3110, 3095, 3140, 3125, 3184] },
  },
  {
    id: "tether",
    symbol: "usdt",
    name: "Tether",
    image: "https://assets.coingecko.com/coins/images/325/large/Tether.png",
    current_price: 1,
    market_cap: 137000000000,
    market_cap_rank: 3,
    fully_diluted_valuation: 137000000000,
    total_volume: 72300000000,
    high_24h: 1.001,
    low_24h: 0.999,
    price_change_24h: 0,
    price_change_percentage_24h: 0.03,
    circulating_supply: 137000000000,
    sparkline_in_7d: { price: [1, 1, 1, 1, 1, 1] },
  },
  {
    id: "xrp",
    symbol: "xrp",
    name: "XRP",
    image:
      "https://assets.coingecko.com/coins/images/44/large/xrp-symbol-white-128.png",
    current_price: 2.18,
    market_cap: 125000000000,
    market_cap_rank: 4,
    fully_diluted_valuation: 218000000000,
    total_volume: 4100000000,
    high_24h: 2.24,
    low_24h: 2.12,
    price_change_24h: -0.02,
    price_change_percentage_24h: -0.92,
    circulating_supply: 57400000000,
    sparkline_in_7d: { price: [2.24, 2.21, 2.26, 2.19, 2.2, 2.18] },
  },
  {
    id: "bnb",
    symbol: "bnb",
    name: "BNB",
    image:
      "https://assets.coingecko.com/coins/images/825/large/bnb-icon2_2x.png",
    current_price: 642,
    market_cap: 93100000000,
    market_cap_rank: 5,
    fully_diluted_valuation: 93100000000,
    total_volume: 1710000000,
    high_24h: 651,
    low_24h: 631,
    price_change_24h: 6.3,
    price_change_percentage_24h: 0.99,
    circulating_supply: 145000000,
    sparkline_in_7d: { price: [631, 636, 634, 640, 638, 642] },
  },
  {
    id: "solana",
    symbol: "sol",
    name: "Solana",
    image: "https://assets.coingecko.com/coins/images/4128/large/solana.png",
    current_price: 188,
    market_cap: 90500000000,
    market_cap_rank: 6,
    fully_diluted_valuation: 110000000000,
    total_volume: 3400000000,
    high_24h: 194,
    low_24h: 182,
    price_change_24h: 2.8,
    price_change_percentage_24h: 1.51,
    circulating_supply: 481000000,
    sparkline_in_7d: { price: [181, 184, 182, 187, 185, 188] },
  },
];

export async function getMarkets(currency: Currency): Promise<MarketCoin[]> {
  try {
    return await getCachedJson<MarketCoin[]>(
      `${BASE_URL}/coins/markets?vs_currency=${currency}&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h`,
      20_000,
    );
  } catch {
    const rate = currency === "inr" ? 83 : 1;
    return fallbackMarkets.map((coin) => ({
      ...coin,
      current_price: coin.current_price * rate,
      market_cap: coin.market_cap * rate,
      total_volume: coin.total_volume * rate,
    }));
  }
}

export async function getCoin(id: string): Promise<CoinDetail> {
  return getCachedJson<CoinDetail>(
    `${BASE_URL}/coins/${id}?localization=false&tickers=false&community_data=false&developer_data=false`,
    60_000,
  );
}

export async function getHistory(
  id: string,
  days: number,
  currency: Currency,
): Promise<[number, number][]> {
  const data = await getCachedJson<{ prices: [number, number][] }>(
    `${BASE_URL}/coins/${id}/market_chart?vs_currency=${currency}&days=${days}`,
    60_000,
  );
  return data.prices;
}

export interface TrendingCoin {
  item: {
    id: string;
    name: string;
    symbol: string;
    small: string;
    market_cap_rank: number;
    data: {
      price: number;
      price_change_percentage_24h: Record<string, number>;
      sparkline: string;
    };
  };
}

export async function getTrending(): Promise<TrendingCoin[]> {
  try {
    const data = await getCachedJson<{ coins?: TrendingCoin[] }>(
      `${BASE_URL}/search/trending`,
      60_000,
    );
    if (data.coins?.length) return data.coins;
  } catch {
    // Use the market fallback below when CoinGecko is unavailable.
  }

  return fallbackMarkets.slice(0, 6).map((coin, index) => ({
    item: {
      id: coin.id,
      name: coin.name,
      symbol: coin.symbol,
      small: coin.image,
      market_cap_rank: coin.market_cap_rank,
      data: {
        price: coin.current_price,
        price_change_percentage_24h: { usd: coin.price_change_percentage_24h },
        sparkline: "",
      },
    },
  }));
}
