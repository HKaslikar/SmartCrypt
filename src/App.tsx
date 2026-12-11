import { useEffect, useMemo, useRef, useState } from "react";
import { Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownRight, ArrowUpRight, ChevronDown, Search, TrendingUp, WalletCards, Star, X, LogOut } from "lucide-react";
import { getCoin, getHistory, getMarkets, getTrending, type TrendingCoin } from "./api";
import type { CoinDetail, Currency, MarketCoin } from "./types";
import { createContext, useContext } from "react";
import { useAuth } from "./AuthContext";

const RequestAuthContext = createContext<(() => void) | null>(null);

function useRequestAuth() {
  const requestAuth = useContext(RequestAuthContext);
  if (!requestAuth) throw new Error("useRequestAuth must be used inside Layout");
  return requestAuth;
}

function AmbientCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let frame = 0;
    let particles: { x: number; y: number; vx: number; vy: number; radius: number; alpha: number }[] = [];

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = width < 700 ? 28 : Math.min(72, Math.floor(width / 22));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
        radius: Math.random() * 1.25 + 0.35,
        alpha: Math.random() * 0.36 + 0.08,
      }));
    };

    const draw = () => {
      context.clearRect(0, 0, width, height);

      particles.forEach((particle, index) => {
        if (!reduceMotion) {
          particle.x += particle.vx;
          particle.y += particle.vy;
          if (particle.x < -10) particle.x = width + 10;
          if (particle.x > width + 10) particle.x = -10;
          if (particle.y < -10) particle.y = height + 10;
          if (particle.y > height + 10) particle.y = -10;
        }

        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = `rgba(122, 205, 174, ${particle.alpha})`;
        context.fill();

        for (let next = index + 1; next < particles.length; next += 1) {
          const other = particles[next];
          const dx = particle.x - other.x;
          const dy = particle.y - other.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          if (distance < 130) {
            context.beginPath();
            context.moveTo(particle.x, particle.y);
            context.lineTo(other.x, other.y);
            context.strokeStyle = `rgba(104, 174, 152, ${(1 - distance / 130) * 0.055})`;
            context.lineWidth = 0.6;
            context.stroke();
          }
        }
      });

      if (!reduceMotion) frame = window.requestAnimationFrame(draw);
    };

    resize();
    draw();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="ambient-canvas" aria-hidden="true" />;
}

const formatMoney = (value: number, currency: Currency) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
    notation: value >= 1_000_000_000 ? "compact" : "standard",
    maximumFractionDigits: value < 100 ? 2 : 0,
  }).format(value);

function Layout({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const watchlistActive = location.pathname === "/watchlist";
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const { user, loading: authLoading, signInPending, error: authError, clearError, signInWithGoogle, signOutUser } = useAuth();

  useEffect(() => {
    if (!accountMenuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountMenuRef.current?.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [accountMenuOpen]);

  const accountLabel = user?.displayName?.trim() || user?.email?.split("@")[0] || "User";
  const accountInitials = accountLabel
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const openSignIn = () => {
    clearError();
    setAuthMode("signin");
    setAuthOpen(true);
  };

  const handleGoogleSignIn = async () => {
    try {
      await signInWithGoogle();
      setAuthOpen(false);
    } catch {
      // The provider exposes a user-facing error message.
    }
  };

  return (
    <RequestAuthContext.Provider value={openSignIn}>
    <div className="app-shell">
      <AmbientCanvas />
      <div className="ambient-grid" aria-hidden="true" />
      <header className="topbar">
        <button className="brand" onClick={() => navigate("/")} aria-label="Go to dashboard">
          <span className="brand-mark"><TrendingUp size={18} strokeWidth={2.4} /></span>
          <span>SMART<span>CRYPT</span></span>
        </button>
        <nav className="nav-links" aria-label="Primary navigation">
          <button className={watchlistActive ? "nav-link" : "nav-link active"} aria-current={!watchlistActive ? "page" : undefined} onClick={() => navigate("/")}>Markets</button>
          <button className={watchlistActive ? "nav-link active" : "nav-link"} aria-current={watchlistActive ? "page" : undefined} onClick={() => navigate("/watchlist")}>Watchlist</button>
          <span className="nav-indicator" style={{ transform: watchlistActive ? "translateX(100%)" : "translateX(0)" }} aria-hidden="true" />
        </nav>
        {authLoading ? <span className="session-loading">Loading account</span> : user ? (
          <div className="account-menu" ref={accountMenuRef}>
            <button className="account-avatar" aria-label="Open account menu" aria-haspopup="menu" aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen((open) => !open)}>{accountInitials}</button>
            {accountMenuOpen && <div className="account-dropdown" role="menu"><p>Account</p><button role="menuitem" onClick={() => { setAccountMenuOpen(false); void signOutUser(); }}><LogOut size={15} /> Log out</button></div>}
          </div>
        ) : (
          <div className="auth-actions"><button className="signin-button" onClick={() => { setAuthMode("signin"); setAuthOpen(true); }}>Sign in</button><button className="signup-button" onClick={() => { setAuthMode("signup"); setAuthOpen(true); }}>Sign up</button></div>
        )}
      </header>
      {children}

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setAuthOpen(false)}>
          <section className="auth-modal" role="dialog" aria-modal="true" aria-label={authMode === "signin" ? "Sign in" : "Create account"}>
            <button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={18} /></button>
            <div className="auth-brand"><span className="brand-mark"><TrendingUp size={18} /></span><span>SMART<em>CRYPT</em></span></div>
            <p className="auth-kicker">{authMode === "signin" ? "WELCOME BACK" : "JOIN SMARTCRYPT"}</p>
            <h2>{authMode === "signin" ? "Sign in to your portfolio" : "Create your account"}</h2>
            <p className="auth-description">Use your Google account to securely access your portfolio and synced watchlist.</p>
            <button className="google-auth-button" onClick={() => void handleGoogleSignIn()} disabled={signInPending}><span className="google-g">G</span>{signInPending ? "Connecting to Google..." : authMode === "signin" ? "Continue with Google" : "Sign up with Google"}</button>
            {authError && <p className="auth-error" role="alert">{authError}</p>}
            <button className="auth-switch" onClick={() => setAuthMode(authMode === "signin" ? "signup" : "signin")}>{authMode === "signin" ? "New to SmartCrypt? Create an account" : "Already registered? Sign in"}</button>
          </section>
        </div>
      )}
      {authError && !authOpen && <div className="auth-toast" role="status">{authError}<button onClick={clearError} aria-label="Dismiss message"><X size={15} /></button></div>}
    </div>
    </RequestAuthContext.Provider>
  );
}

function Dashboard({ watchlistOnly = false }: { watchlistOnly?: boolean }) {
  const [coins, setCoins] = useState<MarketCoin[]>([]);
  const [currency, setCurrency] = useState<Currency>("usd");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"rank" | "change" | "market">("rank");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [trending, setTrending] = useState<TrendingCoin[]>([]);
  const { user, watchlist, toggleWatchlist, error: authError, clearError } = useAuth();
  const [watchlistError, setWatchlistError] = useState("");
  const openSignIn = useRequestAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    getMarkets(currency)
      .then((data) => active && setCoins(data))
      .catch((reason: Error) => active && setError(reason.message))
      .finally(() => active && setLoading(false));
    getTrending().then((data) => active && setTrending(data)).catch(() => undefined);
    return () => { active = false; };
  }, [currency]);

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    return coins
      .filter((coin) => (!watchlistOnly || watchlist.includes(coin.id)) && (!normalized || coin.name.toLowerCase().includes(normalized) || coin.symbol.toLowerCase().includes(normalized)))
      .sort((a, b) => {
        if (sort === "change") return b.price_change_percentage_24h - a.price_change_percentage_24h;
        if (sort === "market") return b.market_cap - a.market_cap;
        return a.market_cap_rank - b.market_cap_rank;
      });
  }, [coins, search, sort, watchlistOnly, watchlist]);

  const gainers = filtered.filter((coin) => coin.price_change_percentage_24h > 0).length;
  const marketCap = coins.reduce((sum, coin) => sum + coin.market_cap, 0);
  const volume = coins.reduce((sum, coin) => sum + coin.total_volume, 0);
  const topGainers = [...coins].sort((a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h).slice(0, 5);
  const topLosers = [...coins].sort((a, b) => a.price_change_percentage_24h - b.price_change_percentage_24h).slice(0, 5);

  return (
    <main>
      <section className="market-summary">
        <div className="summary-title">
          <div className="eyebrow"><span className="live-dot" /> Live market</div>
          <h1>Cryptocurrency prices</h1>
        </div>
        <div className="summary-metrics">
          <article><span>Global market cap</span><strong>{formatMoney(marketCap, currency)}</strong><small className="positive">Live</small></article>
          <article><span>24h volume</span><strong>{formatMoney(volume, currency)}</strong><small>{coins.length} assets</small></article>
          <article><span>Market gainers</span><strong className="positive">{gainers}</strong><small>24h movement</small></article>
          <article><span>Tracked markets</span><strong>{coins.length}</strong><small>Updated now</small></article>
        </div>
      </section>

      {trending.length > 0 && (
        <section className="trending-section" aria-label="Trending cryptocurrencies">
          <div className="trending-heading">
            <div><p className="section-kicker">DISCOVER</p><h2>Trending assets</h2></div>
          </div>
          <div className="trending-window">
            <div className="trending-track">
              {[...trending, ...trending].map(({ item }, index) => {
                const change = item.data.price_change_percentage_24h?.usd ?? 0;
                const positive = change >= 0;
                return (
                  <button className="trending-card" key={`${item.id}-${index}`} onClick={() => navigate(`/coin/${item.id}`)}>
                    <img src={item.small} alt="" />
                    <div className="trending-name"><strong>{item.name}</strong><span>{item.symbol.toUpperCase()}</span></div>
                    <span className="trending-rank">#{item.market_cap_rank}</span>
                    <span className={positive ? "change positive" : "change negative"}>{positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(change).toFixed(2)}%</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="category-strip" aria-label="Market categories">
        {["All", "DeFi", "Stablecoin", "Layer 1", "Meme", "Gaming", "AI", "RWA"].map((category, index) => (
          <button key={category} className={index === 0 ? "active" : ""}>{category}</button>
        ))}
      </section>

      <section className="insight-grid" aria-label="Market insights">
        <article className="insight-card"><div className="insight-title"><span>Market status</span><b>Live</b></div><strong>{marketCap ? formatMoney(marketCap, currency) : "$0"}</strong><small>Global market cap</small><div className="status-line"><span style={{ width: "68%" }} /></div></article>
        <article className="insight-card"><div className="insight-title"><span>Top mover</span><b>24h</b></div><strong className="positive">{topGainers[0]?.name || "Market"}</strong><small>+{topGainers[0]?.price_change_percentage_24h.toFixed(2) || "0.00"}% gain</small><div className="status-line green"><span style={{ width: `${Math.min(100, Math.abs(topGainers[0]?.price_change_percentage_24h || 0) * 12)}%` }} /></div></article>
        <article className="insight-card"><div className="insight-title"><span>Fear & greed</span><b>Neutral</b></div><strong>58</strong><small>Market sentiment</small><div className="sentiment-bar"><span /><span /><span /><span /><span /></div></article>
        <article className="insight-card"><div className="insight-title"><span>BTC dominance</span><b>Stable</b></div><strong>{coins[0] ? `${((coins[0].market_cap / Math.max(marketCap, 1)) * 100).toFixed(2)}%` : "—"}</strong><small>Bitcoin share</small><div className="status-line orange"><span style={{ width: "54%" }} /></div></article>
      </section>

      <section className="market-panel" id="market-list">
        <div className="panel-toolbar">
          <div>
            <p className="section-kicker">GLOBAL MARKET</p>
            <h2>{watchlistOnly ? "Your watchlist" : "Market overview"}</h2>
          </div>
          <div className="toolbar-controls">
            <label className="search-box">
              <Search size={17} />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search assets" />
            </label>
            <label className="select-wrap">
              <select value={currency} onChange={(event) => setCurrency(event.target.value as Currency)} aria-label="Currency">
                <option value="usd">USD</option>
                <option value="inr">INR</option>
              </select>
              <ChevronDown size={15} />
            </label>
            <label className="select-wrap sort-wrap">
              <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} aria-label="Sort markets">
                <option value="rank">Rank</option>
                <option value="change">24h change</option>
                <option value="market">Market cap</option>
              </select>
              <ChevronDown size={15} />
            </label>
          </div>
        </div>

        {(authError || watchlistError) && <div className="inline-notice" role="status">{watchlistError || authError}<button onClick={() => { setWatchlistError(""); clearError(); }} aria-label="Dismiss message"><X size={14} /></button></div>}
        {watchlistOnly && !user ? (
          <div className="state-card"><strong>Sign in to sync your watchlist</strong><p>Your saved coins will follow you across devices.</p><button className="signup-button" onClick={openSignIn}>Continue with Google</button></div>
        ) : error ? (
          <div className="state-card"><strong>Market unavailable</strong><p>{error}</p></div>
        ) : loading ? (
          <div className="table-loading"><span /><span /><span /><span /><span /></div>
        ) : watchlistOnly && filtered.length === 0 ? (
          <div className="state-card"><strong>No saved coins yet</strong><p>Add coins with the star icon to keep them here.</p></div>
        ) : (
          <div className="market-layout">
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Asset</th><th>Price</th><th>24h</th><th>Market cap</th><th>Volume</th><th>Last 7 days</th></tr>
              </thead>
              <tbody>
                {filtered.slice(0, 20).map((coin) => {
                  const positive = coin.price_change_percentage_24h >= 0;
                  const chartData = (coin.sparkline_in_7d?.price ?? []).filter((_, index) => index % 12 === 0).map((price, index) => ({ index, price }));
                  return (
                    <tr key={coin.id} onClick={() => navigate(`/coin/${coin.id}`)}>
                      <td>
                        <div className="asset-cell">
                          <button className={watchlist.includes(coin.id) ? "watchlist-star active" : "watchlist-star"} onClick={(event) => { event.stopPropagation(); if (!user) { openSignIn(); return; } void toggleWatchlist(coin.id).catch((reason: Error) => setWatchlistError(reason.message)); }} aria-label={watchlist.includes(coin.id) ? "Remove from watchlist" : "Add to watchlist"}><Star size={14} /></button>
                          <span className="rank">{coin.market_cap_rank}</span>
                          <img src={coin.image} alt="" />
                          <div><strong>{coin.name}</strong><span>{coin.symbol.toUpperCase()}</span></div>
                        </div>
                      </td>
                      <td className="price">{formatMoney(coin.current_price, currency)}</td>
                      <td><span className={positive ? "change positive" : "change negative"}>{positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(coin.price_change_percentage_24h).toFixed(2)}%</span></td>
                      <td>{formatMoney(coin.market_cap, currency)}</td>
                      <td>{formatMoney(coin.total_volume, currency)}</td>
                      <td>
                        <div className="mini-chart">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData}>
                              <Area type="monotone" dataKey="price" stroke={positive ? "#58d19a" : "#ff806c"} fill={positive ? "rgba(88,209,154,.12)" : "rgba(255,128,108,.10)"} strokeWidth={2} isAnimationActive={false} />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <aside className="market-side">
            <div className="movers-panel">
              <div className="movers-head"><h3>Top gainers</h3><span>24h</span></div>
              {topGainers.map((coin) => (
                <button key={coin.id} onClick={() => navigate(`/coin/${coin.id}`)}>
                  <img src={coin.image} alt="" />
                  <span><strong>{coin.name}</strong><small>{coin.symbol.toUpperCase()}</small></span>
                  <b className="positive">+{coin.price_change_percentage_24h.toFixed(2)}%</b>
                </button>
              ))}
            </div>
            <div className="movers-panel">
              <div className="movers-head"><h3>Top losers</h3><span>24h</span></div>
              {topLosers.map((coin) => (
                <button key={coin.id} onClick={() => navigate(`/coin/${coin.id}`)}>
                  <img src={coin.image} alt="" />
                  <span><strong>{coin.name}</strong><small>{coin.symbol.toUpperCase()}</small></span>
                  <b className="negative">{coin.price_change_percentage_24h.toFixed(2)}%</b>
                </button>
              ))}
            </div>
          </aside>
          </div>
        )}
      </section>
    </main>
  );
}

function CoinDetailPage() {
  const { id } = useParams();
  const [coin, setCoin] = useState<CoinDetail | null>(null);
  const [history, setHistory] = useState<{ timestamp: number; price: number }[]>([]);
  const [currency, setCurrency] = useState<Currency>("usd");
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [coinError, setCoinError] = useState("");
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const { user, watchlist, toggleWatchlist } = useAuth();
  const openSignIn = useRequestAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const updateViewportWidth = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", updateViewportWidth);
    return () => window.removeEventListener("resize", updateViewportWidth);
  }, []);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setCoin(null);
    setCoinError("");
    getCoin(id)
      .then((coinData) => active && setCoin(coinData))
      .catch((reason: Error) => active && setCoinError(reason.message))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setHistory([]);
    setHistoryError("");
    setHistoryLoading(true);
    getHistory(id, days, currency)
      .then((prices) => {
        if (!active) return;
        setHistory(prices.map(([timestamp, price]) => ({ timestamp, price })));
      })
      .catch((reason: Error) => {
        if (active) setHistoryError(reason.message || "Chart data is temporarily unavailable.");
      })
      .finally(() => active && setHistoryLoading(false));
    return () => { active = false; };
  }, [id, days, currency]);

  const chartTicks = useMemo(() => {
    if (history.length < 2) return history.map((point) => point.timestamp);
    const tickCount = days === 1 || days === 7
      ? 7
      : viewportWidth < 760 ? 6 : 12;
    const intervalCount = tickCount - 1;
    const first = history[0].timestamp;
    const last = history[history.length - 1].timestamp;
    return Array.from({ length: tickCount }, (_, index) =>
      Math.round(first + ((last - first) * index) / intervalCount),
    );
  }, [history, days, viewportWidth]);

  const formatChartDate = (value: number) => {
    const date = new Date(value);
    if (days === 1) return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return date.toLocaleDateString("en-US", days === 365
      ? { month: "short", year: "2-digit" }
      : { month: "short", day: "numeric" });
  };

  if (loading) return <main className="detail-loading"><div className="loader" /></main>;
  if (!coin) return <main className="state-card"><strong>Unable to load this asset</strong><p>{coinError || "Coin details are temporarily unavailable."}</p><button className="signup-button" onClick={() => navigate("/")}>Back to markets</button></main>;
  const positive = coin.market_data.price_change_percentage_24h >= 0;
  const description = coin.description.en.replace(/<[^>]*>/g, "").slice(0, 360);

  return (
    <main className="detail-page">
      <button className="back-button" onClick={() => navigate("/")}><ArrowDownRight size={16} /> Back to markets</button>
      <section className="detail-head">
        <div className="detail-identity"><img src={coin.image.large} alt="" /><div><p>#{coin.market_cap_rank} MARKET RANK</p><h1>{coin.name} <span>{coin.symbol.toUpperCase()}</span></h1></div></div>
        <div className="detail-controls"><button className={watchlist.includes(coin.id) ? "detail-watchlist active" : "detail-watchlist"} onClick={() => { if (!user) { openSignIn(); return; } void toggleWatchlist(coin.id).catch(() => undefined); }}><Star size={16} />{watchlist.includes(coin.id) ? "Watching" : "Watchlist"}</button><label className="select-wrap"><select value={currency} onChange={(event) => setCurrency(event.target.value as Currency)}><option value="usd">USD</option><option value="inr">INR</option></select><ChevronDown size={15} /></label></div>
      </section>

      <section className="detail-grid">
        <article className="chart-panel">
          <div className="chart-head">
            <div><span>Current price</span><strong>{formatMoney(coin.market_data.current_price[currency], currency)}</strong><small className={positive ? "positive" : "negative"}>{positive ? "+" : ""}{coin.market_data.price_change_percentage_24h.toFixed(2)}% 24h</small></div>
            <div className="periods">{[1, 7, 30, 365].map((period) => <button key={period} className={days === period ? "selected" : ""} onClick={() => setDays(period)}>{period === 1 ? "1D" : period === 7 ? "7D" : period === 30 ? "1M" : "1Y"}</button>)}</div>
          </div>
          <div className="main-chart">
            {historyLoading ? (
              <div className="chart-state"><div className="loader" /><span>Loading {days === 1 ? "1 day" : days === 7 ? "7 days" : days === 30 ? "1 month" : "1 year"} of price history…</span></div>
            ) : historyError ? (
              <div className="chart-state chart-error">{historyError}</div>
            ) : history.length === 0 ? (
              <div className="chart-state">No price history available for this period.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={history} margin={{ top: 8, right: 10, bottom: 8, left: 0 }}>
                  <defs><linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#58d19a" stopOpacity={0.28} /><stop offset="100%" stopColor="#58d19a" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="rgba(255,255,255,.055)" vertical={false} />
                  <XAxis dataKey="timestamp" type="number" scale="time" domain={["dataMin", "dataMax"]} ticks={chartTicks} tickFormatter={(value) => formatChartDate(Number(value))} stroke="#687080" tickLine={false} axisLine={false} minTickGap={0} interval={0} padding={{ left: 10, right: 40 }} tickMargin={10} tick={{ fontSize: viewportWidth < 760 ? 10 : 12 }} />
                  <YAxis domain={["auto", "auto"]} orientation="right" stroke="#687080" tickLine={false} axisLine={false} tickFormatter={(value) => formatMoney(value, currency)} width={76} />
                  <Tooltip labelFormatter={(value) => formatChartDate(Number(value))} contentStyle={{ background: "#111720", border: "1px solid #293140", borderRadius: 8 }} formatter={(value) => formatMoney(Number(value), currency)} />
                  <Area type="monotone" dataKey="price" stroke="#58d19a" strokeWidth={2.2} fill="url(#priceFill)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        <aside className="stats-panel">
          <h2>Market stats</h2>
          <dl><div><dt>Market cap</dt><dd>{formatMoney(coin.market_data.market_cap[currency], currency)}</dd></div><div><dt>24h volume</dt><dd>{formatMoney(coin.market_data.total_volume[currency], currency)}</dd></div><div><dt>Rank</dt><dd>#{coin.market_cap_rank}</dd></div></dl>
          <p>{description}{description.length >= 360 ? "…" : ""}</p>
        </aside>
      </section>
    </main>
  );
}

export default function App() {
  return <Layout><Routes><Route path="/" element={<Dashboard />} /><Route path="/watchlist" element={<Dashboard watchlistOnly />} /><Route path="/coin/:id" element={<CoinDetailPage />} /></Routes></Layout>;
}
