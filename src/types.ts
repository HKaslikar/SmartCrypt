export type Currency = "usd" | "inr";

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  image: string;
  current_price: number;
  market_cap: number;
  market_cap_rank: number;
  fully_diluted_valuation: number | null;
  total_volume: number;
  high_24h: number;
  low_24h: number;
  price_change_24h: number;
  price_change_percentage_24h: number;
  circulating_supply: number;
  sparkline_in_7d?: { price: number[] };
}

export interface CoinDetail {
  id: string;
  name: string;
  symbol: string;
  image: { large: string };
  market_cap_rank: number;
  description: { en: string };
  market_data: {
    current_price: Record<Currency, number>;
    market_cap: Record<Currency, number>;
    total_volume: Record<Currency, number>;
    price_change_percentage_24h: number;
  };
}
