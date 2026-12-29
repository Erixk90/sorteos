/* eslint-disable no-undef */
const DATA = window.DATA;
const app = document.getElementById('app');

const fmtFecha = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  return `${d} ${meses[m - 1]} ${y}`;
};

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function balls(nums, map) {
  const cls = (n) => {
    if (map && map.farol && map.farol.includes(n)) return 'ball small farol';
    if (map && map.hot && map.hot.includes(n)) return 'ball small hot';
    if (map && map.cold && map.cold.includes(n)) return 'ball small cold';
    return 'ball small';
  };
  return nums.map((n) => `<span class="${cls(n)}">${n}</span>`).join('');
}

function card(title, inner) {
  return `<div class="card"><h3>${esc(title)}</h3>${inner}</div>`;
}

function tagGatillo(icono, x) {
  if (!x.activo) return ` <span class="pill neutral">${icono} sin señal</span>`;
  return ` <span class="pill ${x.count3 ? 'hot' : x.best >= 2 ? 'cold' : ''}">${icono} ${x.best}/5</span>`;
}

function grupoGatillo(nombre, x) {
  if (!x.activo) {
    return `<div class="sig-grupo">
      <h5>${nombre} <span class="muted">· sin señal</span></h5>
      <p class="muted">No hubo gatillo este sorteo.</p>
    </div>`;
  }
  return `<div class="sig-grupo">
    <h5>${nombre} <span class="muted">· mejor ${x.best}/5${x.count3 ? ` · ${x.count3}×≥3` : ''}</span></h5>
    <table>
      <tr><th>#</th><th>Combinación</th><th>Suma</th><th>Aciertos</th></tr>
      ${x.combos.map((c, i) => `<tr class="${c.hits >= 2 ? 'hit' : ''}">
        <td>${i + 1}</td><td>${balls(c.nums, {})}</td><td>${c.sum}</td><td><b>${c.hits}</b></td>
      </tr>`).join('')}
    </table>
  </div>`;
}

function gatillosTable(g) {
  const gs = [g.gatillos.pendulo, g.gatillos.indicadores, g.gatillos.combinado];
  const head = gs
    .map((gt) => `<th>${gt.icono} ${esc(gt.nombre)}<br><span class="muted">${gt.activo ? `objetivo ${gt.target}` : 'sin señal'}</span></th>`)
    .join('');
  const activos = gs.filter((gt) => gt.activo && gt.combos.length);
  const maxN = activos.length ? Math.max(...activos.map((gt) => gt.combos.length)) : 0;
  let body = '';
  for (let i = 0; i < maxN; i++) {
    body += `<tr><td class="num">${i + 1}</td>`;
    for (const gt of gs) {
      const c = gt.activo ? gt.combos[i] : null;
      body += `<td>${c ? balls(c.nums, {}) : '<span class="muted">—</span>'}</td>`;
    }
    body += '</tr>';
  }
  if (!maxN) {
    body = '<tr><td colspan="4" class="muted">Ningún gatillo tiene señal para el próximo sorteo: no hay recomendación.</td></tr>';
  }
  const explain = gs
    .map((gt) => `<div><b>${gt.icono} ${esc(gt.nombre)}</b><p class="muted">${esc(gt.explicacion)}</p></div>`)
    .join('');
  return `<div class="gtabla-wrap"><table class="gtabla">
      <thead><tr><th>#</th>${head}</tr></thead>
      <tbody>${body}</tbody>
    </table></div>
    <div class="grid grid-3" style="margin-top:12px">${explain}</div>`;
}

function resumenSeguimiento(seg) {
  const iconos = { pendulo: '⚖️', indicadores: '📈', combinado: '🎯' };
  const senal = seg.resumen
    .map((r) => `${iconos[r.clave]} ${r.activos}/${seg.sorteos} (${r.pctActivos}%)`)
    .join(' · ');
  const prom = seg.resumen
    .map((r) => `${iconos[r.clave]} ${r.promBest == null ? '—' : `${r.promBest}/5`}`)
    .join(' · ');
  const con2 = seg.resumen.map((r) => `${iconos[r.clave]} ${r.sorteosCon2}`).join(' · ');
  const con3 = seg.resumen.map((r) => `${iconos[r.clave]} ${r.sorteosCon3}`).join(' · ');
  return `<p class="muted" style="margin-top:8px">Sorteos con señal (de ${seg.sorteos}): ${senal}.</p>
    <p class="muted">Cuando hubo señal: promedio del mejor acierto de las 2 → ${prom}. Sorteos con ≥2 aciertos en alguna de las 2 → ${con2}. Con ≥3 → ${con3}.</p>`;
}

function patternsCard(g) {
  const f = g.flags;
  const rows = [
    ['🔥 Calientes', f.hot, 'hot'],
    ['❄️ Fríos', f.cold, 'cold'],
    ['🚨 Faroles — evitar', f.farol, 'farol'],
    ['🚀 Impulso', f.impulso, 'hot'],
    ['🐌 Inercia', f.inercia, 'cold'],
    ['🔁 Doblete', f.doblete, 'hot'],
    ['🔂 Triple', f.triple, 'hot'],
    ['⭐ Estrella', f.estrella, 'cold'],
  ];
  return rows.map(([t, list, c]) => `
    <p class="muted" style="margin-top:10px">${t}</p>
    <div class="numbers">${list.length ? balls(list.map((x) => [x]), { farol: f.farol.includes(list[0]) ? list : [], hot: f.hot, cold: f.cold }) : '<span class="muted">ninguno</span>'}</div>
  `).join('');
}

function stat(icon, label, value) {
  return `<div class="card"><h3>${icon} ${esc(label)}</h3><p style="font-size:20px;font-weight:700">${value}</p></div>`;
}

function renderGame(g, name) {
  const prox = DATA.meta.proximos[name];
  const last = g.ultimo;
  const d = g.distrib;
  const ind = g.indicadores;

  const html = `
  <div class="card destacado">
    <h3>🎯 Recomendaciones — comparación de los 3 gatillos</h3>
    <p class="muted">Cada columna es un gatillo con su propia lógica y su suma objetivo. Solo se muestra recomendación cuando el gatillo tiene señal (máx. 2 combinaciones por gatillo); si no, verás «sin señal».</p>
    ${gatillosTable(g)}
  </div>

  <div class="grid grid-2">
    ${stat('🎱', 'Último sorteo', `#${last.no}<br><span class="muted" style="font-size:12px">${fmtFecha(last.fecha)}</span>`)}
    ${stat('🔢', 'Resultado', balls(last.nums, { hot: [], cold: [], farol: [] }))}
    ${stat('🧮', 'Suma última', `${last.suma}<br><span class="muted" style="font-size:12px">media ${d.mean} · P10 ${d.p10} · P90 ${d.p90}</span>`)}
    ${stat('📅', 'Próximos sorteos', prox.map((p) => `<span class="badge">${fmtFecha(p)}</span>`).join(''))}
  </div>

  <div class="grid grid-2">
    ${card('Patrones de números', patternsCard(g))}
    ${card('Distribución de sumas & péndulo', `
      <p>Media <b>${d.mean}</b> · Mediana <b>${d.median}</b> · P10 <b>${d.p10}</b> · P90 <b>${d.p90}</b> · σ <b>${d.std}</b></p>
      <p>Últimas 3 sumas: ${d.last3.join(', ')}${last.suma > d.p90 ? ' → 🔻 alta, tiende a bajar' : last.suma < d.p10 ? ' → 🔺 baja, tiende a subir' : ' → neutral'}</p>
      <table><tr><th>Banda</th><th>Casos</th><th>Sube</th><th>Baja</th></tr>
      ${g.pendulo.map((p) => `<tr><td>${esc(p.label)}</td><td>${p.casos}</td><td>${p.probSube === null ? '—' : p.probSube + '%'}</td><td>${p.probSube === null ? '—' : (100 - p.probSube) + '%'}</td></tr>`).join('')}
      </table>
      <p class="muted" style="margin-top:8px">Promedios por sorteo: ${g.promedios.pares}P/${g.promedios.impares}I · ${g.promedios.pequenos}Peq/${g.promedios.grandes}Gr · ${g.promedios.calientes}Cal/${g.promedios.frios}Fríos</p>
    `)}
  </div>

  ${card('Ranking de números (score)', `
      <div class="annotations">
      <table>
        <tr><th>#</th><th>Nº</th><th>Score</th><th>Frec%</th><th>Ú50</th><th>Ú10</th><th>Ú5</th><th>Gap</th><th>Señal</th></tr>
        ${g.ranking.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td class="num">${r.num}</td>
            <td>${r.score}</td>
            <td>${r.freq}</td>
            <td><b>${r.last50 ?? '—'}</b></td>
            <td>${r.last10}</td>
            <td>${r.last5}</td>
            <td>${r.gap}</td>
            <td>${r.hot ? '<span class="pill hot">🔥</span>' : ''}${r.cold ? '<span class="pill cold">❄️</span>' : ''}${r.farol ? '<span class="pill farol">🚨</span>' : ''} <span class="muted">${esc(r.razon)}</span></td>
          </tr>`).join('')}
      </table>
      </div>
    `)}

  ${card('Sistemas de combinación', `
    <h4>Sistema proporcional (8 números → 7 apuestas)</h4>
    <div class="numbers" style="margin-bottom:8px">${balls(g.sistemas.proporcional.numeros, { hot: g.flags.hot, cold: g.flags.cold, farol: g.flags.farol })}</div>
    <table><tr><th>#</th><th>Combinación</th></tr>
    ${g.sistemas.proporcional.apuestas.map((a, i) => `<tr><td>${i + 1}</td><td>${balls(a, {})}</td></tr>`).join('')}
    </table>
    <h4 style="margin-top:14px">Sistema número fijo (fijo ${g.sistemas.numFijo.fijo})</h4>
    <table><tr><th>#</th><th>Combinación</th></tr>
    ${g.sistemas.numFijo.apuestas.map((a, i) => `<tr><td>${i + 1}</td><td>${balls(a, {})}</td></tr>`).join('')}
    </table>
    <h4 style="margin-top:14px">Sistema total (top 8 → mejores 10 por índice)</h4>
    <table><tr><th>#</th><th>Combinación</th><th>Suma</th><th>P/I</th></tr>
    ${g.sistemas.total.map((c, i) => `<tr><td>${i + 1}</td><td>${balls(c.nums, {})}</td><td>${c.sum}</td><td>${c.pares}P/${c.impares}I</td></tr>`).join('')}
    </table>
  `)}

  <div class="grid grid-2">
    ${card('Indicadores de trading (serie de sumas)', `
      <table>
        <tr><td>Velas</td><td>${ind.ultimaVelaBody > 0 ? '🟢' : '🔴'} cuerpo ${Math.abs(ind.ultimaVelaBody)} · patrones: ${ind.velas.length ? ind.velas.join(', ') : 'ninguno'}</td></tr>
        <tr><td>RSI(14)</td><td>${ind.rsi ?? '—'} · ${esc(ind.rsiSenal ?? '')}</td></tr>
        <tr><td>Bollinger(20)</td><td>${ind.bollinger ? `sup ${ind.bollinger.up} · med ${ind.bollinger.mid} · inf ${ind.bollinger.low}` : '—'}</td></tr>
        <tr><td>Medias</td><td>${ind.ma ? `MA5 ${ind.ma.ma5} · MA20 ${ind.ma.ma20} → ${esc(ind.ma.cruce)}` : '—'}</td></tr>
        <tr><td>MACD</td><td>${ind.macd ? `${ind.macd.macd} vs señal ${ind.macd.senal} → ${esc(ind.macd.cruce)}` : '—'}</td></tr>
        <tr><td>Estocástico</td><td>${ind.estocastico ? `%K ${ind.estocastico.k} · %D ${ind.estocastico.d ?? '—'} → ${esc(ind.estocastico.senal)}` : '—'}</td></tr>
        <tr><td>ATR</td><td>${ind.atr ?? '—'}</td></tr>
        <tr><td>Pivots</td><td>${ind.pivots ? `P ${ind.pivots.pivot.toFixed(1)} · R1 ${ind.pivots.r1.toFixed(1)} · S1 ${ind.pivots.s1.toFixed(1)}` : '—'}</td></tr>
      </table>
    `)}
    ${card('Backtest walk-forward (validación honesta)', `
      <p class="muted">Últimos ${g.backtest.sorteos} sorteos evaluados entrenando solo con datos previos (${g.backtest.apuestas} apuestas probadas, 5 por sorteo).</p>
      <table>
        <tr><th>Umbral</th><th>Modelo</th><th>Azar</th><th></th></tr>
        ${g.backtest.metricas.map((m) => {
          const modelo = typeof m.modelo === 'number' ? m.modelo : parseFloat(m.modelo);
          const azar = typeof m.azar === 'number' ? m.azar : parseFloat(m.azar);
          const morelas = m.label;
          return `<tr>
            <td>${esc(m.label)}</td>
            <td><b>${modelo}%</b></td>
            <td>${m.azar}%</td>
            <td style="width:120px"><div class="progress"><span style="width:${Math.min(100, (modelo / Math.max(azar, 0.001)) * 20)}%;${modelo >= azar ? 'background:var(--ok)' : 'background:var(--farol)'}"></span></div></td>
          </tr>`;
        }).join('')}
      </table>
      <p class="muted" style="margin-top:8px">El modelo tiende a superar al azar en premios menores (≥2 y ≥3), no en el premio mayor: es un juego aleatorio, estas son combinaciones «razonables», no una garantía.</p>
    `)}
  </div>

  ${g.seguimiento ? card('Seguimiento · qué recomendó cada gatillo en cada sorteo (walk-forward)', `
    <p class="muted">Para cada uno de los últimos ${g.seguimiento.sorteos} sorteos se calcularon los 3 gatillos <b>solo con los datos previos</b>. Cada gatillo muestra hasta 2 combinaciones <b>solo si tuvo señal</b> (verde = dio 2+ aciertos). Haz clic en un sorteo para ver el detalle.</p>
    <div class="sig-lista">
      ${g.seguimiento.filas.map((f) => `
        <details class="sig-item">
          <summary>
            <b>#${f.sorteo}</b> · ${fmtFecha(f.fecha)} · Resultado: ${balls(f.resultado, {})}${f.balota ? ` <span class="muted">S${f.balota}</span>` : ''}
            <span class="sig-tags">${tagGatillo('⚖️', f.pendulo)}${tagGatillo('📈', f.indicadores)}${tagGatillo('🎯', f.combinado)}</span>
          </summary>
          <div class="sig-body">
            ${grupoGatillo('⚖️ Péndulo', f.pendulo)}
            ${grupoGatillo('📈 Indicadores', f.indicadores)}
            ${grupoGatillo('🎯 Combinado', f.combinado)}
          </div>
        </details>`).join('')}
    </div>
    ${resumenSeguimiento(g.seguimiento)}
    <p class="muted">Arriba, en «Recomendaciones — 3 gatillos», está el cálculo actualizado para el próximo sorteo.</p>
  `) : ''}
  `;
  app.innerHTML = html;
  window.scrollTo(0, 0);
}

document.getElementById('generado').textContent =
  `Generado: ${DATA.meta.generado} · ${DATA.juegos.miloto.draws} sorteos del MiLoto (desde ${fmtFecha(DATA.juegos.miloto.desde)}) · ${DATA.juegos.baloto.draws} del Baloto`;

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    renderGame(DATA.juegos[btn.dataset.lot], btn.dataset.lot);
  });
});

renderGame(DATA.juegos.miloto, 'miloto');