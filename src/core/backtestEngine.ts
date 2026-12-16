import type {
  BacktestConfig,
  BacktestResult,
  EquityPoint,
  MonthlyReturnRow,
  OptimizationCandidate,
  StrategyGlobalConfig,
  StrategyGraph,
  TradeRecord,
  WalkForwardFoldResult,
} from './types';

export interface OhlcvBar {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getSymbolSpec(symbol: string): { startPrice: number; pipSize: number; volatility: number } {
  const s = symbol.toUpperCase();
  if (s.includes('JPY')) return { startPrice: 149.25, pipSize: 0.01, volatility: 0.14 };
  if (s.includes('XAU') || s.includes('GOLD')) return { startPrice: 2640.0, pipSize: 0.1, volatility: 4.8 };
  if (s.includes('BTC')) return { startPrice: 88500.0, pipSize: 1.0, volatility: 380.0 };
  if (s.includes('US30') || s.includes('NAS')) return { startPrice: 20450.0, pipSize: 1.0, volatility: 42.0 };
  return { startPrice: 1.0845, pipSize: 0.0001, volatility: 0.0014 };
}

function timeframeMinutes(tf: string): number {
  switch (tf.toUpperCase()) {
    case 'M1': return 1;
    case 'M5': return 5;
    case 'M15': return 15;
    case 'M30': return 30;
    case 'H1': return 60;
    case 'H4': return 240;
    case 'D1': return 1440;
    default: return 60;
  }
}

export function generateDeterministicOhlcv(
  symbol: string,
  timeframe: string,
  barsCount: number,
  seed: number,
): OhlcvBar[] {
  const rng = createMulberry32(seed);
  const spec = getSymbolSpec(symbol);
  const tfMin = timeframeMinutes(timeframe);
  const startMs = Date.UTC(2025, 0, 2, 0, 0, 0);
  const bars: OhlcvBar[] = [];

  let price = spec.startPrice;
  let regimeDrift = 0;

  for (let i = 0; i < barsCount; i++) {
    if (i % 45 === 0) {
      regimeDrift = (rng() - 0.49) * spec.volatility * 0.42;
    }
    const u1 = Math.max(1e-7, rng());
    const u2 = rng();
    const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);

    const open = price;
    const change = regimeDrift + gauss * spec.volatility;
    const close = Math.max(spec.pipSize * 10, open + change);
    const wickUp = Math.abs(rng() * spec.volatility * 0.85);
    const wickDn = Math.abs(rng() * spec.volatility * 0.85);
    const high = Math.max(open, close) + wickUp;
    const low = Math.max(spec.pipSize * 5, Math.min(open, close) - wickDn);
    const volume = Math.round(400 + rng() * 1800);

    const ts = new Date(startMs + i * tfMin * 60_000).toISOString();
    bars.push({
      time: ts,
      open,
      high,
      low,
      close,
      volume,
    });
    price = close;
  }

  return bars;
}

export function parseCsvOhlcv(csvText: string): OhlcvBar[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 10) {
    throw new Error('CSV must contain at least 10 OHLCV rows.');
  }

  const bars: OhlcvBar[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(/[,\t;]/).map((s) => s.trim());
    if (parts.length < 5) continue;
    if (i === 0 && Number.isNaN(Number(parts[1]))) continue; // header row

    const open = Number(parts[1]);
    const high = Number(parts[2]);
    const low = Number(parts[3]);
    const close = Number(parts[4]);
    const volume = parts[5] ? Number(parts[5]) : 1000;
    if ([open, high, low, close].some((v) => !Number.isFinite(v))) continue;

    const rawTime = parts[0];
    const parsedDate = new Date(rawTime);
    const time = Number.isNaN(parsedDate.getTime())
      ? new Date(Date.UTC(2025, 0, 1) + i * 3600_000).toISOString()
      : parsedDate.toISOString();

    bars.push({ time, open, high, low, close, volume: Number.isFinite(volume) ? volume : 1000 });
  }

  if (bars.length < 10) {
    throw new Error('Could not parse valid OHLCV rows. Expected columns: time,open,high,low,close[,volume].');
  }
  return bars;
}

export function computeEmaSeries(values: number[], period: number): number[] {
  const k = 2 / (Math.max(1, period) + 1);
  const out: number[] = new Array(values.length);
  out[0] = values[0] ?? 0;
  for (let i = 1; i < values.length; i++) {
    out[i] = values[i] * k + out[i - 1] * (1 - k);
  }
  return out;
}

export function computeSmaSeries(values: number[], period: number): number[] {
  const p = Math.max(1, period);
  const out: number[] = new Array(values.length);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= p) sum -= values[i - p];
    out[i] = i >= p - 1 ? sum / p : sum / (i + 1);
  }
  return out;
}

export function computeRsiSeries(closes: number[], period: number): number[] {
  const p = Math.max(2, period);
  const out: number[] = new Array(closes.length).fill(50);
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    if (i <= p) {
      avgGain += gain / p;
      avgLoss += loss / p;
      if (i === p) {
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);
      }
    } else {
      avgGain = (avgGain * (p - 1) + gain) / p;
      avgLoss = (avgLoss * (p - 1) + loss) / p;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);
    }
  }
  return out;
}

export function computeAtrSeries(bars: OhlcvBar[], period: number): number[] {
  const p = Math.max(2, period);
  const out: number[] = new Array(bars.length).fill(0);
  for (let i = 0; i < bars.length; i++) {
    const prevClose = i > 0 ? bars[i - 1].close : bars[i].open;
    const tr = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - prevClose),
      Math.abs(bars[i].low - prevClose),
    );
    if (i === 0) out[i] = tr;
    else out[i] = (out[i - 1] * (p - 1) + tr) / p;
  }
  return out;
}

function computeBollinger(closes: number[], period: number, dev: number) {
  const mid = computeSmaSeries(closes, period);
  const upper: number[] = new Array(closes.length);
  const lower: number[] = new Array(closes.length);
  const p = Math.max(2, period);

  for (let i = 0; i < closes.length; i++) {
    const start = Math.max(0, i - p + 1);
    const slice = closes.slice(start, i + 1);
    const mean = mid[i];
    const variance = slice.reduce((acc, v) => acc + (v - mean) ** 2, 0) / slice.length;
    const sd = Math.sqrt(variance);
    upper[i] = mean + dev * sd;
    lower[i] = mean - dev * sd;
  }
  return { mid, upper, lower };
}

function evaluateStrategySignals(
  bars: OhlcvBar[],
  graph: StrategyGraph,
  config: StrategyGlobalConfig,
  overrideParams?: { fastPeriod?: number; slowPeriod?: number },
): Array<-1 | 0 | 1> {
  const closes = bars.map((b) => b.close);

  // Only evaluate signal nodes that are wired into the graph when edges exist
  const connectedIds = new Set<string>();
  for (const e of graph.edges) {
    connectedIds.add(e.source);
    connectedIds.add(e.target);
  }
  const activeNodes =
    graph.edges.length > 0
      ? graph.nodes.filter((n) => connectedIds.has(n.id))
      : graph.nodes;
  const nodePool = activeNodes.length > 0 ? activeNodes : graph.nodes;

  const emaNode = nodePool.find((n) => n.data.catalogId === 'ind_ema');
  const smaNode = nodePool.find((n) => n.data.catalogId === 'ind_sma');
  const rsiNode = nodePool.find((n) => n.data.catalogId === 'ind_rsi');
  const bbNode = nodePool.find((n) => n.data.catalogId === 'ind_bollinger');
  const macdNode = nodePool.find((n) => n.data.catalogId === 'ind_macd');
  const adxNode = nodePool.find((n) => n.data.catalogId === 'ind_adx');
  const atrNode = nodePool.find((n) => n.data.catalogId === 'ind_atr');
  const vwapNode = nodePool.find((n) => n.data.catalogId === 'ind_vwap');
  const stochNode = nodePool.find((n) => n.data.catalogId === 'ind_stochastic');
  const cciNode = nodePool.find((n) => n.data.catalogId === 'ind_cci');
  const engulfNode = nodePool.find((n) => n.data.catalogId === 'cs_engulfing');
  const pinBarNode = nodePool.find((n) => n.data.catalogId === 'cs_pin_bar');
  const brkNode = nodePool.find((n) => n.data.catalogId === 'cs_breakout');
  const bosNode = nodePool.find((n) => n.data.catalogId === 'ms_bos');
  const fvgNode = nodePool.find((n) => n.data.catalogId === 'ms_fvg');
  const nnNode = nodePool.find((n) => n.data.catalogId === 'ml_neural_net' || n.data.catalogId === 'ml_lstm');
  const useOr = nodePool.some((n) => n.data.catalogId === 'logic_or');

  const fastP = overrideParams?.fastPeriod ?? Number(emaNode?.data.params['period'] ?? 21);
  const slowP = overrideParams?.slowPeriod ?? Number(emaNode?.data.params['slowPeriod'] ?? 55);
  const emaFast = computeEmaSeries(closes, fastP);
  const emaSlow = computeEmaSeries(closes, slowP);
  const sma = smaNode ? computeSmaSeries(closes, Number(smaNode.data.params['period'] ?? 50)) : null;
  const rsi = rsiNode ? computeRsiSeries(closes, Number(rsiNode.data.params['period'] ?? 14)) : null;
  const atr = (atrNode || nnNode) ? computeAtrSeries(bars, Number(atrNode?.data.params['period'] ?? 14)) : null;
  const bb = bbNode
    ? computeBollinger(
        closes,
        Number(bbNode.data.params['period'] ?? 20),
        Number(bbNode.data.params['deviation'] ?? 2.0),
      )
    : null;
  const macdFast = macdNode ? computeEmaSeries(closes, Number(macdNode.data.params['fast'] ?? 12)) : null;
  const macdSlow = macdNode ? computeEmaSeries(closes, Number(macdNode.data.params['slow'] ?? 26)) : null;
  const macdLine = macdFast && macdSlow ? macdFast.map((v, idx) => v - macdSlow[idx]) : null;
  const macdSig = macdLine
    ? computeEmaSeries(macdLine, Number(macdNode?.data.params['signal'] ?? 9))
    : null;

  const hasOtherPrimaryTrigger = Boolean(
    rsiNode || bbNode || macdNode || stochNode || cciNode || brkNode || bosNode || fvgNode || nnNode,
  );

  const signals: Array<-1 | 0 | 1> = new Array(bars.length).fill(0);

  for (let i = 30; i < bars.length; i++) {
    const longVotes: boolean[] = [];
    const shortVotes: boolean[] = [];

    if (emaNode || overrideParams) {
      if (hasOtherPrimaryTrigger && !overrideParams) {
        // Act as a directional trend filter when paired with an oscillator/breakout trigger
        longVotes.push(emaFast[i] > emaSlow[i]);
        shortVotes.push(emaFast[i] < emaSlow[i]);
      } else {
        longVotes.push(emaFast[i] > emaSlow[i] && emaFast[i - 1] <= emaSlow[i - 1]);
        shortVotes.push(emaFast[i] < emaSlow[i] && emaFast[i - 1] >= emaSlow[i - 1]);
      }
    }
    if (sma) {
      longVotes.push(closes[i] > sma[i]);
      shortVotes.push(closes[i] < sma[i]);
    }
    if (adxNode) {
      // Directional trend strength proxy using normalized EMA separation vs recent range
      const recentSlice = bars.slice(Math.max(0, i - 14), i + 1);
      const rangeSum = recentSlice.reduce((acc, b) => acc + Math.max(1e-6, b.high - b.low), 0) / recentSlice.length;
      const slopeProxy = Math.abs(emaFast[i] - emaFast[i - 5]) / rangeSum;
      const minAdx = Number(adxNode.data.params['minAdx'] ?? 24);
      const adxThreshold = Math.min(0.65, minAdx / 100);
      const strongTrend = slopeProxy >= adxThreshold;
      longVotes.push(strongTrend);
      shortVotes.push(strongTrend);
    }
    if (rsi && rsiNode) {
      const os = Number(rsiNode.data.params['oversold'] ?? 30);
      const ob = Number(rsiNode.data.params['overbought'] ?? 70);
      const recentOversold = rsi[i] <= os + 8 || rsi[i - 1] <= os + 6 || rsi[i - 2] <= os + 4;
      const recentOverbought = rsi[i] >= ob - 8 || rsi[i - 1] >= ob - 6 || rsi[i - 2] >= ob - 4;
      longVotes.push(recentOversold && rsi[i] >= rsi[i - 1]);
      shortVotes.push(recentOverbought && rsi[i] <= rsi[i - 1]);
    }
    if (bb) {
      const touchedLower =
        bars[i].low <= bb.lower[i] ||
        bars[i - 1].low <= bb.lower[i - 1] ||
        closes[i] <= bb.lower[i] + (bb.mid[i] - bb.lower[i]) * 0.22;
      const touchedUpper =
        bars[i].high >= bb.upper[i] ||
        bars[i - 1].high >= bb.upper[i - 1] ||
        closes[i] >= bb.upper[i] - (bb.upper[i] - bb.mid[i]) * 0.22;
      longVotes.push(touchedLower && closes[i] >= bars[i].open);
      shortVotes.push(touchedUpper && closes[i] <= bars[i].open);
    }
    if (macdLine && macdSig) {
      longVotes.push(macdLine[i] > macdSig[i] && macdLine[i - 1] <= macdSig[i - 1]);
      shortVotes.push(macdLine[i] < macdSig[i] && macdLine[i - 1] >= macdSig[i - 1]);
    }
    if (atr && atrNode) {
      // Volatility expansion gate: current ATR exceeds 75% of 20-bar mean ATR
      const meanAtr =
        atr.slice(Math.max(0, i - 20), i + 1).reduce((a, b) => a + b, 0) / Math.min(21, i + 1);
      const activeVol = atr[i] >= meanAtr * 0.75;
      longVotes.push(activeVol);
      shortVotes.push(activeVol);
    }
    if (vwapNode) {
      const sessionBars = bars.slice(Math.max(0, i - 23), i + 1);
      const pv = sessionBars.reduce((acc, b) => acc + ((b.high + b.low + b.close) / 3) * b.volume, 0);
      const vv = sessionBars.reduce((acc, b) => acc + b.volume, 0) || 1;
      const vwap = pv / vv;
      longVotes.push(closes[i] > vwap);
      shortVotes.push(closes[i] < vwap);
    }
    if (stochNode) {
      const kP = Number(stochNode.data.params['kPeriod'] ?? 14);
      const os = Number(stochNode.data.params['oversold'] ?? 20);
      const ob = Number(stochNode.data.params['overbought'] ?? 80);
      const slice = bars.slice(Math.max(0, i - kP + 1), i + 1);
      const hh = Math.max(...slice.map((b) => b.high));
      const ll = Math.min(...slice.map((b) => b.low));
      const kVal = hh === ll ? 50 : ((closes[i] - ll) / (hh - ll)) * 100;
      longVotes.push(kVal < os + 18);
      shortVotes.push(kVal > ob - 18);
    }
    if (cciNode) {
      const th = Number(cciNode.data.params['threshold'] ?? 100);
      const slice = closes.slice(Math.max(0, i - 19), i + 1);
      const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
      const mad = slice.reduce((a, b) => a + Math.abs(b - mean), 0) / slice.length || 1e-6;
      const cci = (closes[i] - mean) / (0.015 * mad);
      longVotes.push(cci < -th);
      shortVotes.push(cci > th);
    }
    if (engulfNode) {
      const prev = bars[i - 1];
      const curr = bars[i];
      longVotes.push(prev.close < prev.open && curr.close > curr.open && curr.close > prev.open);
      shortVotes.push(prev.close > prev.open && curr.close < curr.open && curr.close < prev.open);
    }
    if (pinBarNode) {
      const b = bars[i];
      const body = Math.max(1e-6, Math.abs(b.close - b.open));
      const lowerWick = Math.min(b.open, b.close) - b.low;
      const upperWick = b.high - Math.max(b.open, b.close);
      longVotes.push(lowerWick > body * 1.8);
      shortVotes.push(upperWick > body * 1.8);
    }
    if (brkNode) {
      const lb = Number(brkNode.data.params['rangeLookback'] ?? 20);
      const slice = bars.slice(Math.max(0, i - lb), i);
      const hi = Math.max(...slice.map((b) => b.high));
      const lo = Math.min(...slice.map((b) => b.low));
      longVotes.push(closes[i] > hi);
      shortVotes.push(closes[i] < lo);
    }
    if (bosNode) {
      const depth = Math.max(4, Number(bosNode.data.params['swingDepth'] ?? 8));
      const slice = bars.slice(Math.max(0, i - depth), i);
      const swingHi = Math.max(...slice.map((b) => b.high));
      const swingLo = Math.min(...slice.map((b) => b.low));
      longVotes.push(closes[i] > swingHi);
      shortVotes.push(closes[i] < swingLo);
    }
    if (fvgNode) {
      // 3-candle Fair Value Gap imbalance check across recent 3 bars
      const b0 = bars[i - 2];
      const b2 = bars[i];
      const bullFvg = b2.low > b0.high || (bars[i - 1].close > bars[i - 1].open && closes[i] > bars[i - 1].close);
      const bearFvg = b2.high < b0.low || (bars[i - 1].close < bars[i - 1].open && closes[i] < bars[i - 1].close);
      longVotes.push(bullFvg);
      shortVotes.push(bearFvg);
    }
    if (nnNode && atr) {
      const zMomentum = (closes[i] - closes[i - 5]) / Math.max(1e-6, atr[i] * 2);
      const probLong = 1 / (1 + Math.exp(-zMomentum));
      const probShort = 1 / (1 + Math.exp(zMomentum));
      const minConf = Math.min(0.65, Number(nnNode.data.params['confidenceThreshold'] ?? config.aiConfidenceThreshold));
      longVotes.push(probLong >= minConf);
      shortVotes.push(probShort >= minConf);
    }

    if (longVotes.length === 0) {
      longVotes.push(emaFast[i] > emaSlow[i] && emaFast[i - 1] <= emaSlow[i - 1]);
      shortVotes.push(emaFast[i] < emaSlow[i] && emaFast[i - 1] >= emaSlow[i - 1]);
    }

    const combine = (votes: boolean[]) => (useOr ? votes.some(Boolean) : votes.every(Boolean));
    const isLong = config.allowLong && combine(longVotes);
    const isShort = config.allowShort && combine(shortVotes);

    if (isLong && !isShort) signals[i] = 1;
    else if (isShort && !isLong) signals[i] = -1;
  }

  return signals;
}

function simulateBars(
  bars: OhlcvBar[],
  graph: StrategyGraph,
  strategyConfig: StrategyGlobalConfig,
  btConfig: BacktestConfig,
  override?: { fastPeriod?: number; slowPeriod?: number; stopLossPips?: number; takeProfitPips?: number },
): {
  trades: TradeRecord[];
  equityCurve: EquityPoint[];
  finalBalance: number;
  maxDrawdownDollar: number;
  maxDrawdownPct: number;
} {
  const spec = getSymbolSpec(btConfig.symbol);
  const pip = spec.pipSize;
  const spreadPrice = (btConfig.spreadPoints / 10) * pip;
  const slPips = override?.stopLossPips ?? strategyConfig.stopLossPips;
  const tpPips = override?.takeProfitPips ?? strategyConfig.takeProfitPips;
  const trailPips = strategyConfig.trailingStopPips;
  const signals = evaluateStrategySignals(bars, graph, strategyConfig, override);

  let balance = btConfig.initialBalance;
  let peakBalance = balance;
  let maxDdDollar = 0;
  let maxDdPct = 0;

  let openPos: {
    direction: 'LONG' | 'SHORT';
    entryBar: number;
    entryTime: string;
    entryPrice: number;
    sl: number;
    tp: number;
    lots: number;
  } | null = null;

  const trades: TradeRecord[] = [];
  const equityCurve: EquityPoint[] = [
    { time: bars[0]?.time ?? new Date().toISOString(), bar: 0, balance, drawdownPct: 0 },
  ];

  const pipDollarPerLot = 10; // Standard $10/pip per 1.00 lot proxy

  for (let i = 1; i < bars.length; i++) {
    const bar = bars[i];

    if (openPos) {
      // Trailing stop adjustment
      if (trailPips > 0) {
        if (openPos.direction === 'LONG') {
          const candidateSl = bar.high - trailPips * pip;
          if (bar.high - openPos.entryPrice > trailPips * pip && candidateSl > openPos.sl) {
            openPos.sl = candidateSl;
          }
        } else {
          const candidateSl = bar.low + trailPips * pip;
          if (openPos.entryPrice - bar.low > trailPips * pip && candidateSl < openPos.sl) {
            openPos.sl = candidateSl;
          }
        }
      }

      let exitPrice: number | null = null;
      let exitReason: TradeRecord['exitReason'] | null = null;

      if (openPos.direction === 'LONG') {
        if (bar.low <= openPos.sl) {
          exitPrice = openPos.sl;
          exitReason = 'SL';
        } else if (bar.high >= openPos.tp) {
          exitPrice = openPos.tp;
          exitReason = 'TP';
        } else if (signals[i] === -1) {
          exitPrice = bar.close;
          exitReason = 'SIGNAL';
        }
      } else {
        if (bar.high >= openPos.sl) {
          exitPrice = openPos.sl;
          exitReason = 'SL';
        } else if (bar.low <= openPos.tp) {
          exitPrice = openPos.tp;
          exitReason = 'TP';
        } else if (signals[i] === 1) {
          exitPrice = bar.close;
          exitReason = 'SIGNAL';
        }
      }

      if (exitPrice !== null && exitReason !== null) {
        const diffPips =
          openPos.direction === 'LONG'
            ? (exitPrice - openPos.entryPrice) / pip
            : (openPos.entryPrice - exitPrice) / pip;
        const grossPnl = diffPips * pipDollarPerLot * openPos.lots;
        const commission = btConfig.commissionPerLot * openPos.lots;
        const netPnl = Number((grossPnl - commission).toFixed(2));
        const returnPct = Number(((netPnl / Math.max(1, balance)) * 100).toFixed(3));
        balance = Number((balance + netPnl).toFixed(2));

        trades.push({
          id: trades.length + 1,
          direction: openPos.direction,
          entryBar: openPos.entryBar,
          exitBar: i,
          entryTime: openPos.entryTime,
          exitTime: bar.time,
          entryPrice: openPos.entryPrice,
          exitPrice,
          lots: openPos.lots,
          pnl: netPnl,
          returnPct,
          exitReason,
        });
        openPos = null;
      }
    }

    // Track peak & drawdown
    if (balance > peakBalance) peakBalance = balance;
    const ddDollar = Math.max(0, peakBalance - balance);
    const ddPct = peakBalance > 0 ? (ddDollar / peakBalance) * 100 : 0;
    if (ddDollar > maxDdDollar) maxDdDollar = ddDollar;
    if (ddPct > maxDdPct) maxDdPct = ddPct;

    equityCurve.push({
      time: bar.time,
      bar: i,
      balance,
      drawdownPct: Number(ddPct.toFixed(2)),
    });

    // Entry check if flat and below max drawdown guard
    if (!openPos && signals[i] !== 0 && ddPct < strategyConfig.maxDrawdownPercent) {
      const riskAmount = balance * (strategyConfig.riskPercent / 100);
      const rawLots = riskAmount / Math.max(1, slPips * pipDollarPerLot);
      const lots = Math.max(0.01, Math.min(5.0, Math.round(rawLots * 100) / 100));

      if (signals[i] === 1) {
        const entryPrice = bar.close + spreadPrice * 0.5;
        openPos = {
          direction: 'LONG',
          entryBar: i,
          entryTime: bar.time,
          entryPrice,
          sl: entryPrice - slPips * pip,
          tp: entryPrice + tpPips * pip,
          lots,
        };
      } else if (signals[i] === -1) {
        const entryPrice = bar.close - spreadPrice * 0.5;
        openPos = {
          direction: 'SHORT',
          entryBar: i,
          entryTime: bar.time,
          entryPrice,
          sl: entryPrice + slPips * pip,
          tp: entryPrice - tpPips * pip,
          lots,
        };
      }
    }
  }

  // Close open position at end of sample
  if (openPos && bars.length > 0) {
    const last = bars[bars.length - 1];
    const diffPips =
      openPos.direction === 'LONG'
        ? (last.close - openPos.entryPrice) / pip
        : (openPos.entryPrice - last.close) / pip;
    const netPnl = Number((diffPips * pipDollarPerLot * openPos.lots - btConfig.commissionPerLot * openPos.lots).toFixed(2));
    balance = Number((balance + netPnl).toFixed(2));
    trades.push({
      id: trades.length + 1,
      direction: openPos.direction,
      entryBar: openPos.entryBar,
      exitBar: bars.length - 1,
      entryTime: openPos.entryTime,
      exitTime: last.time,
      entryPrice: openPos.entryPrice,
      exitPrice: last.close,
      lots: openPos.lots,
      pnl: netPnl,
      returnPct: Number(((netPnl / Math.max(1, balance)) * 100).toFixed(3)),
      exitReason: 'END',
    });
    equityCurve[equityCurve.length - 1] = {
      time: last.time,
      bar: bars.length - 1,
      balance,
      drawdownPct: maxDdPct,
    };
  }

  return {
    trades,
    equityCurve,
    finalBalance: balance,
    maxDrawdownDollar: Number(maxDdDollar.toFixed(2)),
    maxDrawdownPct: Number(maxDdPct.toFixed(2)),
  };
}

function summarizeMetrics(
  trades: TradeRecord[],
  initialBalance: number,
  finalBalance: number,
  maxDrawdownDollar: number,
  maxDrawdownPct: number,
) {
  const grossProfit = trades.filter((t) => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(trades.filter((t) => t.pnl < 0).reduce((s, t) => s + t.pnl, 0));
  const netProfit = finalBalance - initialBalance;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99.9 : 0;
  const wins = trades.filter((t) => t.pnl > 0).length;
  const winRate = trades.length > 0 ? (wins / trades.length) * 100 : 0;
  const averageTrade = trades.length > 0 ? netProfit / trades.length : 0;
  const recoveryFactor = maxDrawdownDollar > 0 ? netProfit / maxDrawdownDollar : 0;

  const returns = trades.map((t) => t.returnPct / 100);
  const meanRet = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const stdRet =
    returns.length > 1
      ? Math.sqrt(returns.reduce((s, r) => s + (r - meanRet) ** 2, 0) / (returns.length - 1))
      : 0;
  const downReturns = returns.filter((r) => r < 0);
  const downDev =
    downReturns.length > 1
      ? Math.sqrt(downReturns.reduce((s, r) => s + r ** 2, 0) / downReturns.length)
      : 0;
  const annualScale = Math.sqrt(Math.max(1, returns.length));
  const sharpeRatio = stdRet > 0 ? (meanRet / stdRet) * annualScale : 0;
  const sortinoRatio = downDev > 0 ? (meanRet / downDev) * annualScale : 0;

  const longList = trades.filter((t) => t.direction === 'LONG');
  const shortList = trades.filter((t) => t.direction === 'SHORT');

  // Monthly breakdown
  const monthMap = new Map<string, { trades: number; wins: number; netProfit: number }>();
  for (const t of trades) {
    const key = t.exitTime.slice(0, 7);
    const curr = monthMap.get(key) ?? { trades: 0, wins: 0, netProfit: 0 };
    curr.trades += 1;
    if (t.pnl > 0) curr.wins += 1;
    curr.netProfit += t.pnl;
    monthMap.set(key, curr);
  }
  const monthlyPerformance: MonthlyReturnRow[] = Array.from(monthMap.entries()).map(
    ([month, data]) => ({
      month,
      trades: data.trades,
      netProfit: Number(data.netProfit.toFixed(2)),
      winRate: Number(((data.wins / Math.max(1, data.trades)) * 100).toFixed(1)),
    }),
  );

  return {
    netProfit: Number(netProfit.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    grossLoss: Number(grossLoss.toFixed(2)),
    profitFactor: Number(profitFactor.toFixed(2)),
    winRate: Number(winRate.toFixed(1)),
    recoveryFactor: Number(recoveryFactor.toFixed(2)),
    sharpeRatio: Number(sharpeRatio.toFixed(2)),
    sortinoRatio: Number(sortinoRatio.toFixed(2)),
    totalTrades: trades.length,
    averageTrade: Number(averageTrade.toFixed(2)),
    longTrades: longList.length,
    longWinRate:
      longList.length > 0
        ? Number(((longList.filter((t) => t.pnl > 0).length / longList.length) * 100).toFixed(1))
        : 0,
    longNetProfit: Number(longList.reduce((s, t) => s + t.pnl, 0).toFixed(2)),
    shortTrades: shortList.length,
    shortWinRate:
      shortList.length > 0
        ? Number(((shortList.filter((t) => t.pnl > 0).length / shortList.length) * 100).toFixed(1))
        : 0,
    shortNetProfit: Number(shortList.reduce((s, t) => s + t.pnl, 0).toFixed(2)),
    monthlyPerformance,
  };
}

export function runDeterministicBacktest(
  graph: StrategyGraph,
  strategyConfig: StrategyGlobalConfig,
  btConfig: BacktestConfig,
  customBars?: OhlcvBar[],
): BacktestResult {
  const bars =
    customBars && customBars.length >= 30
      ? customBars
      : generateDeterministicOhlcv(
          btConfig.symbol,
          btConfig.timeframe,
          btConfig.barsCount,
          btConfig.seed,
        );

  const sim = simulateBars(bars, graph, strategyConfig, btConfig);
  const summary = summarizeMetrics(
    sim.trades,
    btConfig.initialBalance,
    sim.finalBalance,
    sim.maxDrawdownDollar,
    sim.maxDrawdownPct,
  );

  let walkForward: WalkForwardFoldResult[] | undefined;
  if (btConfig.mode === 'walk_forward') {
    const folds = Math.max(2, Math.min(6, btConfig.walkForwardFolds));
    const chunk = Math.floor(bars.length / folds);
    walkForward = [];
    for (let f = 0; f < folds; f++) {
      const start = f * chunk;
      const mid = Math.min(bars.length, start + Math.floor(chunk * 0.7));
      const end = Math.min(bars.length, start + chunk);
      const isBars = bars.slice(start, mid);
      const oosBars = bars.slice(mid, end);
      if (isBars.length < 20 || oosBars.length < 15) continue;
      const isSim = simulateBars(isBars, graph, strategyConfig, btConfig);
      const oosSim = simulateBars(oosBars, graph, strategyConfig, btConfig);
      const isMetrics = summarizeMetrics(isSim.trades, btConfig.initialBalance, isSim.finalBalance, isSim.maxDrawdownDollar, isSim.maxDrawdownPct);
      const oosMetrics = summarizeMetrics(oosSim.trades, btConfig.initialBalance, oosSim.finalBalance, oosSim.maxDrawdownDollar, oosSim.maxDrawdownPct);
      walkForward.push({
        fold: f + 1,
        inSampleNetProfit: isMetrics.netProfit,
        outOfSampleNetProfit: oosMetrics.netProfit,
        inSampleProfitFactor: isMetrics.profitFactor,
        outOfSampleProfitFactor: oosMetrics.profitFactor,
        outOfSampleTrades: oosMetrics.totalTrades,
      });
    }
  }

  let monteCarlo: BacktestResult['monteCarlo'];
  if (btConfig.mode === 'monte_carlo' && sim.trades.length > 0) {
    const runs = Math.max(20, Math.min(500, btConfig.monteCarloRuns));
    const rng = createMulberry32(btConfig.seed + 99);
    const endings: number[] = [];
    const maxDds: number[] = [];
    let ruinCount = 0;
    const pnls = sim.trades.map((t) => t.pnl);

    for (let r = 0; r < runs; r++) {
      let bal = btConfig.initialBalance;
      let peak = bal;
      let worstDd = 0;
      for (let k = 0; k < pnls.length; k++) {
        const pick = pnls[Math.floor(rng() * pnls.length)];
        bal += pick;
        if (bal > peak) peak = bal;
        const dd = peak > 0 ? ((peak - bal) / peak) * 100 : 0;
        if (dd > worstDd) worstDd = dd;
      }
      if (bal < btConfig.initialBalance * 0.5) ruinCount += 1;
      endings.push(bal);
      maxDds.push(worstDd);
    }
    endings.sort((a, b) => a - b);
    maxDds.sort((a, b) => a - b);
    monteCarlo = {
      runs,
      medianEndingBalance: Number(endings[Math.floor(endings.length * 0.5)].toFixed(2)),
      p5EndingBalance: Number(endings[Math.floor(endings.length * 0.05)].toFixed(2)),
      p95EndingBalance: Number(endings[Math.floor(endings.length * 0.95)].toFixed(2)),
      p95MaxDrawdownPct: Number(maxDds[Math.floor(maxDds.length * 0.95)].toFixed(2)),
      ruinProbabilityPct: Number(((ruinCount / runs) * 100).toFixed(1)),
    };
  }

  let optimizationTop: OptimizationCandidate[] | undefined;
  if (btConfig.mode === 'optimization') {
    const candidates: OptimizationCandidate[] = [];
    const fastList = [9, 14, 21];
    const slowList = [34, 55, 89];
    const slList = [25, 40];
    const tpList = [50, 80, 110];

    for (const fastPeriod of fastList) {
      for (const slowPeriod of slowList) {
        if (fastPeriod >= slowPeriod) continue;
        for (const stopLossPips of slList) {
          for (const takeProfitPips of tpList) {
            const optSim = simulateBars(bars, graph, strategyConfig, btConfig, {
              fastPeriod,
              slowPeriod,
              stopLossPips,
              takeProfitPips,
            });
            const m = summarizeMetrics(
              optSim.trades,
              btConfig.initialBalance,
              optSim.finalBalance,
              optSim.maxDrawdownDollar,
              optSim.maxDrawdownPct,
            );
            candidates.push({
              fastPeriod,
              slowPeriod,
              stopLossPips,
              takeProfitPips,
              netProfit: m.netProfit,
              profitFactor: m.profitFactor,
              maxDrawdownPct: optSim.maxDrawdownPct,
              trades: m.totalTrades,
            });
          }
        }
      }
    }
    candidates.sort((a, b) => b.netProfit - a.netProfit);
    optimizationTop = candidates.slice(0, 8);
  }

  return {
    dataSource: customBars && customBars.length >= 30 ? 'uploaded_csv' : 'synthetic_ohlcv',
    barsProcessed: bars.length,
    initialBalance: btConfig.initialBalance,
    finalBalance: sim.finalBalance,
    maxDrawdownDollar: sim.maxDrawdownDollar,
    maxDrawdownPct: sim.maxDrawdownPct,
    equityCurve: sim.equityCurve,
    trades: sim.trades,
    walkForward,
    monteCarlo,
    optimizationTop,
    ...summary,
  };
}
