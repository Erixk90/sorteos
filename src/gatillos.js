import { summarizeIndicators } from './indicators.js';
import { combinaciones } from './combinatorics.js';
import { scoreNumbers } from './scoring.js';
import { isPaired, isSmall } from './loader.js';

// ============================================================================
// gatillos.js — Tres "gatillos" independientes que producen combinaciones:
//   1) PÉNDULO      → usa la distribución de sumas (P10/P90 + dirección).
//                     Solo gatilla si la última suma está FUERA de la banda
//                     P10–P90 (extremo alto → baja, extremo bajo → sube).
//   2) INDICADORES  → usa velas + osciladores de trading sobre la serie de
//                     sumas. Solo gatilla si |balance de votos| >= 2.
//   3) COMBINADO    → mezcla péndulo + indicadores. Solo gatilla si AMBOS
//                     tienen señal y coinciden en dirección.
// Si un gatillo no tiene señal devuelve activo=false y combos vacíos.
// Cada gatillo activo devuelve como máximo 2 combinaciones: la mejor por score
// y una segunda diversa (comparte como máximo 1 número con la primera).
// ============================================================================

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const MAX_COMBOS_POR_GATILLO = 2;
export const MIN_IND_NET = 2; // |balance de votos| mínimo para gatillar indicadores

function targetPendulo(dist) {
  const dir = dist.last > dist.p90 ? -1 : dist.last < dist.p10 ? 1 : 0;
  if (dir === 0) {
    return {
      dir,
      target: null,
      explicacion: `La última suma (${dist.last}) está en banda normal (P10–P90: ${dist.p10}–${dist.p90}): el péndulo no tiene señal.`,
    };
  }
  const target = dist.mean + dir * 0.25 * dist.std;
  const explicacion = dir === -1
    ? `La última suma (${dist.last}) > P90 (${dist.p90}): el péndulo apunta a BAJAR hacia la media.`
    : `La última suma (${dist.last}) < P10 (${dist.p10}): el péndulo apunta a SUBIR hacia la media.`;
  return { dir, target, explicacion };
}

function analizarIndicadores(sums) {
  const ind = summarizeIndicators(sums);
  const votos = [];
  const add = (nombre, voto) => { if (voto) votos.push({ nombre, voto }); };

  if (ind.rsi != null) add(`RSI ${ind.rsi.toFixed(0)}`, ind.rsi > 70 ? -1 : ind.rsi < 30 ? 1 : 0);
  if (ind.estocastico) add(`Estocástico %K ${ind.estocastico.k.toFixed(0)}`, ind.estocastico.k > 80 ? -1 : ind.estocastico.k < 20 ? 1 : 0);
  if (ind.ma?.cruce) add(`Medias: ${ind.ma.cruce}`, ind.ma.cruce.startsWith('Alcista') ? 1 : ind.ma.cruce.startsWith('Bajista') ? -1 : 0);
  if (ind.macd?.cruce) add(`MACD: ${ind.macd.cruce}`, ind.macd.cruce.startsWith('Alcista') ? 1 : ind.macd.cruce.startsWith('Bajista') ? -1 : 0);
  if (ind.bollinger) {
    const lo = ind.bollinger.lower;
    const up = ind.bollinger.upper;
    add('Bollinger', sums[sums.length - 1] <= lo ? 1 : sums[sums.length - 1] >= up ? -1 : 0);
  }
  if (ind.pivots) add('Pivots (sobre P=alcista)', sums[sums.length - 1] > ind.pivots.pivot ? 1 : -1);

  const bullish = ['Envolvente alcista', 'Tres soldados blancos', 'Martillo'];
  const bearish = ['Envolvente bajista', 'Tres cuervos negros', 'Estrella fugaz', 'Hombre colgado'];
  for (const p of ind.patronesVela) {
    if (bullish.includes(p)) add(`Vela: ${p}`, 1);
    if (bearish.includes(p)) add(`Vela: ${p}`, -1);
  }

  const net = votos.reduce((a, v) => a + v.voto, 0);
  const activo = Math.abs(net) >= MIN_IND_NET;
  const dir = activo ? Math.sign(net) : 0;
  const target = activo ? sums[sums.length - 1] + net * 0.15 * (ind.atr || 30) : null;
  const base = votos.length
    ? `Señales: ${votos.map((v) => `${v.nombre} ${v.voto > 0 ? '↑' : '↓'}`).join(' · ')}. Balance ${net > 0 ? '+' : ''}${net}.`
    : 'Sin señales claras de los indicadores (mercado lateral).';
  const explicacion = activo
    ? base
    : `${base} Sin señal: se requiere |balance| ≥ ${MIN_IND_NET}.`;
  return { dir, target, net, votos, activo, explicacion, ind };
}

/**
 * Devuelve como máximo 2 combinaciones para una suma objetivo:
 * la mejor por score y una segunda diversa (≤1 número en común con la primera).
 */
export function combosParaTarget(state, target, max = MAX_COMBOS_POR_GATILLO) {
  const cfg = state.game.cfg;
  const d = state.collective.distribution;
  const { rated } = scoreNumbers(state);
  const pool = rated.slice(0, 16);
  const ratedSet = new Map(rated.map((x) => [x.num, x]));
  const t = clamp(target, d.min, d.max);

  const cands = combinaciones(pool.map((x) => x.num), 5).map((nums) => {
    const cand = nums.map((n) => ratedSet.get(n));
    const sum = nums.reduce((a, b) => a + b, 0);
    const pares = nums.filter((n) => isPaired(n, cfg)).length;
    const impares = 5 - pares;
    const pequenos = nums.filter((n) => isSmall(n, cfg)).length;
    const grandes = 5 - pequenos;

    let s = 0;
    s += -Math.abs(sum - t) / d.std * 3.0;
    if (sum >= d.p10 && sum <= d.p90) s += 1.0;
    if (Math.abs(pares - impares) <= 1) s += 1.0;
    if (Math.abs(pequenos - grandes) <= 1) s += 0.8;
    s += cand.reduce((a, x) => a + x.score, 0) * 0.05;
    return { nums, sum, pares, impares, pequenos, grandes, s: +s.toFixed(2) };
  });

  cands.sort((a, b) => b.s - a.s);
  const elegidos = [];
  for (const c of cands) {
    if (elegidos.length === 0) { elegidos.push(c); continue; }
    // La 2.ª (y siguientes) debe ser diversa respecto a la 1.ª: máx. 1 número en común.
    const compartidos = c.nums.filter((n) => elegidos[0].nums.includes(n)).length;
    if (compartidos <= 1) elegidos.push(c);
    if (elegidos.length >= max) break;
  }
  return elegidos;
}

export function analizarGatillos(state) {
  const sums = state.collective.perDraw.map((x) => x.sum);
  const d = state.collective.distribution;

  const pen = targetPendulo(d);
  const ind = analizarIndicadores(sums);
  const penActivo = pen.dir !== 0;
  const indActivo = ind.activo && ind.dir !== 0;
  const combinadoActivo = penActivo && indActivo && pen.dir === ind.dir;
  const combTarget = combinadoActivo ? (pen.target + ind.target) / 2 : null;

  let combExplicacion;
  if (combinadoActivo) {
    combExplicacion = `Mezcla de ambos: objetivo ${combTarget.toFixed(0)} (péndulo ${pen.target.toFixed(0)} + indicadores ${ind.target.toFixed(0)}).`;
  } else if (!penActivo && !indActivo) {
    combExplicacion = 'Sin señal: ni el péndulo ni los indicadores tienen gatillo.';
  } else if (!penActivo) {
    combExplicacion = 'Sin señal: los indicadores tienen gatillo, pero el péndulo está en banda normal.';
  } else if (!indActivo) {
    combExplicacion = 'Sin señal: el péndulo tiene gatillo, pero los indicadores no alcanzan el balance mínimo.';
  } else {
    combExplicacion = `Sin señal: los gatillos se contradicen (péndulo apunta a ${pen.dir < 0 ? 'bajar' : 'subir'} e indicadores a ${ind.dir < 0 ? 'bajar' : 'subir'}).`;
  }

  const mk = (nombre, icono, activo, dir, target, explicacion) => ({
    nombre,
    icono,
    activo,
    dir,
    target: activo && target != null ? +target.toFixed(0) : null,
    explicacion,
    combos: activo ? combosParaTarget(state, target) : [],
  });

  return {
    pendulo: mk('Gatillo 1 · Péndulo', '⚖️', penActivo, pen.dir, pen.target, pen.explicacion),
    indicadores: mk('Gatillo 2 · Indicadores de trading', '📈', indActivo, ind.dir, ind.target, ind.explicacion),
    combinado: mk('Gatillo 3 · Combinado (péndulo + indicadores)', '🎯', combinadoActivo, combinadoActivo ? pen.dir : 0, combTarget, combExplicacion),
  };
}
