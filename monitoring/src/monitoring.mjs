export const RULE = Object.freeze({ id: 'TXN_COUNT_10M', version: '1.0.0', label: '交易密度', minutes: 10, threshold: 5 });
export const AMOUNT_RULE = Object.freeze({ id: 'TXN_AMOUNT_TEST', version: '1.0.0', label: '單筆金額', thresholdCents: 9_900_000n });
export const WATCH_RULE = Object.freeze({
  id: 'PAYER_WATCHLIST_TEST', version: '1.0.0', label: '測試名單',
  source: 'FinCloud 合成付款帳戶測試名單', listVersion: 'demo-1', accounts: Object.freeze(['DEMO-WATCH-01']),
});
export const TRANSFER_WATCH_RULE = Object.freeze({
  ...WATCH_RULE, id: 'ACCOUNT_WATCHLIST_TEST', source: 'FinCloud 合成帳戶測試名單',
});
export const RAPID_RULE = Object.freeze({
  id: 'RAPID_OUT_TEST', version: '1.0.0', label: '快速進出',
  minimumCents: 8_000_000n, minPercent: 90, seconds: 600,
});
export const FAN_IN_RULE = Object.freeze({
  id: 'FAN_IN_10M_TEST', version: '1.0.0', label: '集中收款', minimumPayers: 3,
});
const EVALUATION_RULES = { density: Object.freeze([RULE]), multi: Object.freeze([RULE, AMOUNT_RULE, WATCH_RULE]) };
const TRANSFER_RULES = Object.freeze([RULE, AMOUNT_RULE, TRANSFER_WATCH_RULE, RAPID_RULE, FAN_IN_RULE]);

export const HISTORY = Object.freeze({ lookback: 30, days: 7, samples: 20 });
export const DEVIATION_RULE = Object.freeze({
  id: 'AMOUNT_DEVIATION_TEST', version: '1.0.0', label: '金額偏離', factor: 5,
});
export const NEW_PAYEE_RULE = Object.freeze({
  id: 'NEW_PAYEE_TEST', version: '1.0.0', label: '新對象大額', minimumCents: 8_000_000n,
});

export function rulesFor(ruleSet, withTransfers = false, withHistory = false) {
  if (!Object.hasOwn(EVALUATION_RULES, ruleSet)) throw new Error('不支援此案件計算模式。');
  const base = ruleSet === 'multi' && withTransfers ? TRANSFER_RULES : EVALUATION_RULES[ruleSet];
  if (ruleSet !== 'multi' || !withHistory) return base;
  return withTransfers ? [...base, DEVIATION_RULE, NEW_PAYEE_RULE] : [...base, DEVIATION_RULE];
}
export const TRANSACTION_FIELDS = ['transaction_id', 'account_id', 'transaction_time', 'amount', 'channel'];
export const STATUSES = { pending: '待覆核', followup: '待追查', reviewed: '已覆核' };
const WINDOW_MS = RULE.minutes * 60_000;
const integerFormat = new Intl.NumberFormat('en-US');

export function* csvRows(text) {
  let row = [];
  let field = '';
  let quoted = false;
  let closed = false;
  let line = 1;
  let rowLine = 1;

  for (let index = text.charCodeAt(0) === 0xfeff ? 1 : 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        if (char === '\n' || (char === '\r' && text[index + 1] !== '\n')) line++;
        field += char;
      }
    } else if (char === ',' || char === '\r' || char === '\n') {
      row.push(field);
      field = '';
      closed = false;
      if (char !== ',') {
        if (char === '\r' && text[index + 1] === '\n') index++;
        yield { values: row, line: rowLine };
        row = [];
        rowLine = ++line;
      }
    } else if (closed || (char === '"' && field)) {
      throw new Error(`第 ${line} 行的 CSV 引號格式錯誤。`);
    } else if (char === '"') {
      quoted = true;
    } else {
      field += char;
    }
  }

  if (quoted) throw new Error(`第 ${rowLine} 行的 CSV 引號未關閉。`);
  if (field || row.length || closed) yield { values: [...row, field], line: rowLine };
}

export function readTaipeiTime(value) {
  const parts = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value);
  if (!parts) return null;
  const [year, month, day, hours, minutes, seconds] = parts.slice(1).map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31 || hours > 23 || minutes > 59 || seconds > 59) return null;

  // Use an arithmetic clock for Taipei wall time so the device timezone cannot shift windows.
  const clock = new Date(0);
  clock.setUTCFullYear(year, month - 1, day);
  clock.setUTCHours(hours, minutes, seconds, 0);
  return clock.getUTCDate() === day ? clock.getTime() : null;
}

function writeTaipeiTime(clock) {
  return new Date(clock).toISOString().replace('T', ' ').replace('.000Z', '');
}

function compareTransactions(a, b) {
  return a.time.localeCompare(b.time) || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1);
}

export function readAmount(value) {
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);
  if (!parts) return null;
  const cents = BigInt(parts[1]) * 100n + BigInt((parts[2] ?? '').padEnd(2, '0'));
  return cents > 0n ? cents : null;
}

export function formatAmount(cents, group = true) {
  const whole = cents / 100n;
  const decimal = (cents % 100n).toString().padStart(2, '0');
  return `${group ? integerFormat.format(whole) : whole}.${decimal}`;
}

function groupFor(groups, account, clock) {
  const startClock = Math.floor(clock / WINDOW_MS) * WINDOW_MS;
  const key = JSON.stringify([account, startClock]);
  if (!groups.has(key)) {
    groups.set(key, { key, account, startClock, outgoing: [], incoming: [], pairs: [] });
  }
  return groups.get(key);
}

// Keep enough history for a rolling comparison across fixed windows. An inbound
// transfer can explain at most one outgoing transfer for this account.
function matchTransfers(groups, transfers) {
  const funding = new Map();
  for (const txn of transfers.sort(compareTransactions)) {
    const { payer, recipient, clock, cents } = txn;
    if (payer === recipient) continue;
    groupFor(groups, recipient, clock).incoming.push(txn);
    const pool = funding.get(payer);
    if (pool) {
      const cutoff = clock - RAPID_RULE.seconds * 1000;
      for (let index = pool.length - 1; index >= 0; index--) {
        const incoming = pool[index];
        if (incoming.clock < cutoff) {
          pool.splice(0, index + 1);
          break;
        }
        if (clock === incoming.clock || cents > incoming.cents ||
            cents * 100n < incoming.cents * BigInt(RAPID_RULE.minPercent)) continue;
        groupFor(groups, payer, clock).pairs.push({ incoming, outgoing: txn });
        pool.splice(index, 1);
        break;
      }
    }
    if (cents >= RAPID_RULE.minimumCents) {
      if (!funding.has(recipient)) funding.set(recipient, []);
      funding.get(recipient).push(txn);
    }
  }
}

const DAY_MS = 86_400_000;

// Only completed Taipei calendar days count toward the baseline. The set of
// previously observed payees covers all earlier rows, including the current day.
function matchHistory(groups, withTransfers) {
  const timelines = new Map();
  for (const group of groups.values()) {
    if (!group.outgoing.length) continue;
    if (!timelines.has(group.account)) timelines.set(group.account, []);
    timelines.get(group.account).push(group);
  }
  let eligible = 0;
  for (const timeline of timelines.values()) {
    const daily = new Map();
    const seen = new Set();
    let priorDay = null, baseline = null, qualified = false;
    for (const group of timeline.sort((a, b) => a.startClock - b.startClock)) {
      const day = Math.floor(group.startClock / DAY_MS);
      if (day !== priorDay) {
        priorDay = day;
        let count = 0, sum = 0n;
        for (const [date, totals] of daily) {
          if (date < day - HISTORY.lookback) { daily.delete(date); continue; }
          count += totals.count;
          sum += totals.sum;
        }
        baseline = null;
        if (count >= HISTORY.samples && daily.size >= HISTORY.days) {
          const n = BigInt(count);
          const threshold = (sum * BigInt(DEVIATION_RULE.factor) + n - 1n) / n;
          baseline = { count, sum, days: daily.size, threshold };
          qualified = true;
        }
        daily.set(day, { count: 0, sum: 0n });
      }
      const today = daily.get(day);
      const deviating = [], firstPayments = [];
      for (const txn of group.outgoing.sort(compareTransactions)) {
        if (baseline && txn.cents >= baseline.threshold) deviating.push(txn);
        if (withTransfers) {
          if (baseline && txn.recipient !== txn.payer && txn.cents >= NEW_PAYEE_RULE.minimumCents &&
              !seen.has(txn.recipient)) firstPayments.push(txn);
          seen.add(txn.recipient);
        }
        today.count++;
        today.sum += txn.cents;
      }
      if (deviating.length || firstPayments.length) group.history = { baseline, deviating, firstPayments };
    }
    if (qualified) eligible++;
  }
  return eligible;
}

export function calculateBatch(text, ruleSet = 'density') {
  const rows = csvRows(text);
  const header = rows.next().value?.values.map(name => name.trim()) ?? [];
  const column = Object.fromEntries(TRANSACTION_FIELDS.map(name => [name, header.indexOf(name)]));
  const missing = TRANSACTION_FIELDS.filter(name => column[name] < 0);
  if (missing.length) throw new Error(`缺少必要欄位 ${missing.join('、')}。`);
  if (new Set(header).size !== header.length || header.includes('')) throw new Error('欄名不得空白或重複。');

  const recipientIndex = header.indexOf('recipient_id');
  const withTransfers = ruleSet === 'multi' && recipientIndex >= 0;
  const transfers = [];
  const transactionIds = new Set();
  const groups = new Map();
  let totalCents = 0n;
  let firstClock = Infinity;
  let lastClock = -Infinity;
  const { transaction_id, account_id, transaction_time, amount, channel } = column;

  for (const { values, line } of rows) {
    if (values.length === 1 && values[0] === '') continue;
    if (values.length !== header.length) throw new Error(`第 ${line} 行欄位數與表頭不符。`);

    const id = values[transaction_id];
    const account = values[account_id];
    const time = values[transaction_time];
    const method = values[channel];
    const recipient = recipientIndex >= 0 ? values[recipientIndex] : null;
    if (recipient !== null && !recipient.trim()) throw new Error('第 ' + line + ' 行缺少 recipient_id。');
    const clock = readTaipeiTime(time);
    const cents = readAmount(values[amount]);
    if (!id.trim()) throw new Error(`第 ${line} 行缺少 transaction_id。`);
    if (transactionIds.has(id)) throw new Error(`第 ${line} 行的 transaction_id 重複（${id}）。`);
    if (!account.trim()) throw new Error(`第 ${line} 行缺少 account_id。`);
    if (clock === null) throw new Error(`第 ${line} 行的 transaction_time 無效，應為 YYYY-MM-DD HH:mm:ss。`);
    if (cents === null) throw new Error(`第 ${line} 行的 amount 無效，應為最多兩位小數的正數。`);
    if (!method.trim()) throw new Error(`第 ${line} 行缺少 channel。`);

    transactionIds.add(id);
    totalCents += cents;
    firstClock = Math.min(firstClock, clock);
    lastClock = Math.max(lastClock, clock);
    const txn = { id, time, cents, channel: method, payer: account, recipient, clock };
    groupFor(groups, account, clock).outgoing.push(txn);
    if (withTransfers) transfers.push(txn);
  }

  if (withTransfers) matchTransfers(groups, transfers);
  const span = Math.floor(lastClock / DAY_MS) - Math.floor(firstClock / DAY_MS);
  const historyAccounts = ruleSet === 'multi' && span >= HISTORY.days ? matchHistory(groups, withTransfers) : 0;
  const rules = rulesFor(ruleSet, withTransfers, historyAccounts > 0);
  const cases = [];
  const involvedAccounts = new Set();
  for (const group of groups.values()) {
    const { key, account, startClock, outgoing, incoming, pairs } = group;
    const triggers = [];
    outgoing.sort(compareTransactions);
    for (const rule of rules) {
      if (rule === RULE && outgoing.length >= rule.threshold) {
        triggers.push({ ...rule, count: outgoing.length });
      } else if (rule === AMOUNT_RULE) {
        const matches = outgoing.filter(transaction => transaction.cents >= rule.thresholdCents);
        if (matches.length) triggers.push({ ...rule, matches });
      } else if (rule === WATCH_RULE && outgoing.length && rule.accounts.includes(account)) {
        triggers.push({ ...rule, matches: outgoing });
      } else if (rule === TRANSFER_WATCH_RULE) {
        // A hit on either endpoint belongs to the payer's case, once per window.
        const payerListed = rule.accounts.includes(account);
        const matches = outgoing.filter(txn => payerListed || rule.accounts.includes(txn.recipient));
        if (matches.length) {
          const matchedFields = matches.map(txn => [
            ...(payerListed ? ['account_id'] : []),
            ...(rule.accounts.includes(txn.recipient) ? ['recipient_id'] : []),
          ]);
          triggers.push({ ...rule, matches, matchedFields });
        }
      } else if (rule === RAPID_RULE && pairs.length) {
        triggers.push({ ...rule, pairs, matches: pairs.flatMap(pair => [pair.incoming, pair.outgoing]) });
      } else if (rule === FAN_IN_RULE) {
        const distinctPayers = new Set(incoming.map(txn => txn.payer)).size;
        if (distinctPayers >= rule.minimumPayers) triggers.push({ ...rule, distinctPayers, matches: incoming });
      } else if (rule === DEVIATION_RULE && group.history?.deviating.length) {
        triggers.push({ ...rule, baseline: group.history.baseline, matches: group.history.deviating });
      } else if (rule === NEW_PAYEE_RULE && group.history?.firstPayments.length) {
        triggers.push({ ...rule, baseline: group.history.baseline, matches: group.history.firstPayments });
      }
    }
    if (!triggers.length) continue;
    // Outgoing transactions remain the basis of the original rules. Add each
    // matched inbound once, keeping earlier evidence outside the window sum.
    const linked = new Set(outgoing);
    for (const trigger of triggers) for (const txn of trigger.matches ?? []) linked.add(txn);
    const transactions = [...linked].filter(txn => txn.clock >= startClock).sort(compareTransactions);
    const context = [...linked].filter(txn => txn.clock < startClock).sort(compareTransactions);
    cases.push({
      key, account, start: writeTaipeiTime(startClock), end: writeTaipeiTime(startClock + WINDOW_MS),
      count: transactions.length, totalCents: transactions.reduce((acc, txn) => acc + txn.cents, 0n),
      transactions, context, triggers,
    });
    involvedAccounts.add(account);
  }
  cases.sort((a, b) => b.start.localeCompare(a.start) || a.account.localeCompare(b.account));

  return {
    ruleSet, withTransfers, historyAccounts, cases, involvedAccounts: involvedAccounts.size, transactionCount: transactionIds.size, totalCents,
    firstTime: transactionIds.size ? writeTaipeiTime(firstClock) : null,
    lastTime: transactionIds.size ? writeTaipeiTime(lastClock) : null,
  };
}

export function filterCases(cases, { query, startDate, endDate, status, ruleId }, getReview) {
  const term = query.trim().toLowerCase();
  return cases.filter(item => {
    const date = item.start.slice(0, 10);
    if ((startDate && date < startDate) || (endDate && date > endDate)) return false;
    if (ruleId && !item.triggers.some(trigger => trigger.id === ruleId)) return false;
    if (status && (getReview(item.key)?.status ?? 'pending') !== status) return false;
    return !term || item.account.toLowerCase().includes(term) ||
      [...item.transactions, ...item.context].some(transaction =>
        transaction.id.toLowerCase().includes(term) || transaction.payer.toLowerCase().includes(term) ||
        transaction.recipient?.toLowerCase().includes(term));
  });
}

// Explain the subset that actually matched. The linked transfers in the
// case may also contain unrelated payments and prior-window evidence.
function ratioText(num, den) {
  const scaled = (num * 100n) / den;
  const value = formatAmount(scaled).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
  return (num * 100n % den ? '約 ' : '') + value;
}

function topPayment(matches) {
  return matches.reduce((top, txn) => txn.cents > top.cents ? txn : top);
}

export function explainTrigger(item, hit) {
  const number = n => integerFormat.format(n);
  const amount = n => formatAmount(n).replace(/\.00$/, '');
  const window = item.start.slice(11, 16) + '–' + item.end.slice(11, 16);
  if (hit.id === RULE.id) {
    return {
      summary: `${hit.minutes} 分鐘內付款 ${number(hit.count)} 筆，門檻 ${hit.threshold} 筆`,
      finding: `${window} 內，同一帳戶付款 ${number(hit.count)} 筆。`,
      basis: `固定 ${hit.minutes} 分鐘內至少付款 ${hit.threshold} 筆，只計付款，不含入帳。`,
      focus: '多筆付款集中在短時間內。請核對是否為例行批次付款，或同一筆款項分次支付。',
    };
  }
  if (hit.id === AMOUNT_RULE.id) {
    const top = topPayment(hit.matches);
    const prefix = hit.matches.length > 1 ? `共 ${number(hit.matches.length)} 筆達門檻，最高一筆 ` : '';
    return {
      summary: `單筆 ${amount(top.cents)} 元，門檻 ${amount(hit.thresholdCents)} 元`,
      finding: `${prefix}${top.id} 付款 ${formatAmount(top.cents)} 元。`,
      basis: `單筆付款達 ${formatAmount(hit.thresholdCents)} 元即入列，不限交易筆數。`,
      focus: '單筆金額達到測試門檻。請比對付款用途及憑證，確認是否為正常的大額支出。',
    };
  }
  if (hit.id === WATCH_RULE.id || hit.id === TRANSFER_WATCH_RULE.id) {
    const endpoints = new Set();
    const roles = new Set();
    for (const [i, txn] of hit.matches.entries()) {
      const fields = hit.matchedFields?.[i] ?? ['account_id'];
      if (fields.includes('account_id')) {
        roles.add('付款方');
        endpoints.add(`付款帳戶 ${txn.payer}（account_id）`);
      }
      if (fields.includes('recipient_id')) {
        roles.add('收款方');
        endpoints.add(`收款帳戶 ${txn.recipient}（recipient_id）`);
      }
    }
    return {
      summary: `${[...roles].join('、')}符合測試名單，涉及 ${number(hit.matches.length)} 筆`,
      finding: `${[...endpoints].join('、')}與名單識別碼相符，共 ${number(hit.matches.length)} 筆。`,
      basis: `逐筆比對「${hit.source}」版本 ${hit.listVersion}，帳號須完全相同。`,
      focus: '交易一方出現在合成測試名單。請核對命中欄位與名單版本，這項示範不涉及真實制裁名單。',
    };
  }
  if (hit.id === RAPID_RULE.id) {
    const pairs = hit.pairs.map(({ incoming, outgoing }) => {
      const elapsed = (outgoing.clock - incoming.clock) / 1000;
      const share = ratioText(outgoing.cents * 100n, incoming.cents);
      return {
        summary: `入帳 ${elapsed} 秒後轉出 ${share}%`,
        finding: `${incoming.id} 入帳 ${formatAmount(incoming.cents)} 元，${elapsed} 秒後 ${outgoing.id} 轉出 ${formatAmount(outgoing.cents)} 元，占入帳的 ${share}%。`,
      };
    });
    return {
      summary: pairs[0].summary + (pairs.length > 1 ? `，共 ${number(pairs.length)} 組` : ''),
      finding: pairs.map(pair => pair.finding).join('\n'),
      basis: `入帳至少 ${formatAmount(hit.minimumCents)} 元，${hit.seconds / 60} 分鐘內單筆轉出該金額的 ${hit.minPercent}% 至 100%。`,
      focus: '前後兩筆金額接近、間隔很短。請核對資金來源、去向與用途，確認兩筆交易是否相關。',
    };
  }
  if (hit.id === FAN_IN_RULE.id) {
    const payers = [...new Set(hit.matches.map(txn => txn.payer))];
    const incoming = hit.matches.reduce((sum, txn) => sum + txn.cents, 0n);
    const sources = payers.slice(0, 3).join('、') + (payers.length > 3 ? ' 等' : '');
    return {
      summary: `${RULE.minutes} 分鐘內有 ${number(hit.distinctPayers)} 戶匯入，門檻 ${hit.minimumPayers} 戶`,
      finding: `${window} 內，${sources} 共 ${number(hit.distinctPayers)} 個付款帳戶匯入 ${number(hit.matches.length)} 筆，合計 ${formatAmount(incoming)} 元。`,
      basis: `同一帳戶在固定 ${RULE.minutes} 分鐘內收到至少 ${hit.minimumPayers} 個不同帳戶的款項，同一付款方只計一次。`,
      focus: '多個來源的款項在短時間內集中到同一帳戶。請核對付款人關係和收款用途，例如是否為商家集中收款。',
    };
  }
  if (hit.id === DEVIATION_RULE.id || hit.id === NEW_PAYEE_RULE.id) {
    const { count, days, sum, threshold } = hit.baseline;
    const top = topPayment(hit.matches);
    const n = BigInt(count);
    const history = `前 ${HISTORY.lookback} 天中有 ${number(days)} 個付款日，共 ${number(count)} 筆付款`;
    const prefix = hit.matches.length > 1 ? `共 ${number(hit.matches.length)} 筆符合，最高一筆 ` : '';
    if (hit.id === DEVIATION_RULE.id) {
      const factor = ratioText(top.cents * n, sum);
      const mean = (sum % n ? '約 ' : '') + formatAmount((sum + n / 2n) / n);
      return {
        summary: `付款為歷史平均的 ${factor} 倍，門檻 ${hit.factor} 倍`,
        finding: `${prefix}${top.id} 付款 ${formatAmount(top.cents)} 元，是同帳戶歷史平均的 ${factor} 倍。`,
        basis: `${history}，平均每筆 ${mean} 元。${hit.factor} 倍門檻為 ${formatAmount(threshold)} 元。`,
        focus: '本次金額高於這個帳戶過去的付款水準。請核對是否有一次性採購或其他合理用途。',
      };
    }
    return {
      summary: `檔內首次付款給 ${top.recipient}，${amount(top.cents)} 元`,
      finding: `${prefix}${top.id} 首次匯給 ${top.recipient}，金額為 ${formatAmount(top.cents)} 元（限本檔紀錄）。`,
      basis: `${history}。檔內首次向該對象付款，且單筆達 ${formatAmount(hit.minimumCents)} 元。`,
      focus: '這筆大額付款的收款方在較早的檔內紀錄中未出現。請核對收款方身分、往來關係與付款依據。',
    };
  }
  throw new Error(`缺少規則 ${hit.id} 的待查原因。`);
}

function transferEvidence(txn) {
  return { transaction_id: txn.id, account_id: txn.payer, recipient_id: txn.recipient,
    transaction_time: txn.time, amount: formatAmount(txn.cents, false) };
}

export function exportCases(cases, batch, getReview) {
  const multi = batch.ruleSet === 'multi';
  const rows = [['account_id', 'window_start', 'window_end', 'rule_id', 'transaction_count', 'total_amount',
    'run_id', 'rule_version', 'review_status', 'review_note', 'review_saved_at_taipei']];
  if (multi) rows[0].push('trigger_details');
  rows[0].push('trigger_reason', 'review_focus');
  for (const item of cases) {
    const review = getReview(item.key);
    const triggers = multi ? item.triggers : [RULE];
    const row = [item.account, item.start, item.end, triggers.map(rule => rule.id).join('|'), item.count,
      formatAmount(item.totalCents, false), batch.runId, triggers.map(rule => rule.version).join('|'),
      STATUSES[review?.status ?? 'pending'], review?.note ?? '', review?.savedAtTaipei ?? ''];
    if (multi) row.push(JSON.stringify(triggers.map(trigger => {
      const evidence = { rule_id: trigger.id, rule_version: trigger.version };
      if (trigger.id === RULE.id) return { ...evidence, count: trigger.count, minimum_count: trigger.threshold };
      if (trigger.id === AMOUNT_RULE.id) return { ...evidence, minimum_amount: formatAmount(trigger.thresholdCents, false),
        transactions: trigger.matches.map(transaction => ({ transaction_id: transaction.id, amount: formatAmount(transaction.cents, false) })) };
      if (trigger.id === RAPID_RULE.id) return { ...evidence, minimum_incoming: formatAmount(trigger.minimumCents, false),
        within_seconds: trigger.seconds, minimum_percent: trigger.minPercent, maximum_percent: 100,
        pairs: trigger.pairs.map(({ incoming, outgoing }) => ({
          incoming: transferEvidence(incoming), outgoing: transferEvidence(outgoing),
          elapsed_seconds: (outgoing.clock - incoming.clock) / 1000,
        })) };
      if (trigger.id === FAN_IN_RULE.id) return { ...evidence, minimum_payers: trigger.minimumPayers,
        distinct_payers: trigger.distinctPayers, transactions: trigger.matches.map(transferEvidence) };
      if (trigger.baseline) {
        const { count, sum, days, threshold } = trigger.baseline;
        const deviation = trigger.id === DEVIATION_RULE.id;
        return { ...evidence, lookback_days: HISTORY.lookback, history_count: count, active_days: days,
          history_total: formatAmount(sum, false), minimum_amount: formatAmount(deviation ? threshold : trigger.minimumCents, false),
          ...(deviation ? { factor: trigger.factor } : { first_in_file: true }),
          transactions: trigger.matches.map(transferEvidence) };
      }
      if (trigger.id === TRANSFER_WATCH_RULE.id) return { ...evidence, list_source: trigger.source,
        list_version: trigger.listVersion, transactions: trigger.matches.map((txn, index) =>
          ({ ...transferEvidence(txn), matched_fields: trigger.matchedFields[index] })) };
      return { ...evidence, list_source: trigger.source, list_version: trigger.listVersion, matched_field: 'account_id',
        matched_value: item.account, transaction_ids: trigger.matches.map(transaction => transaction.id) };
    })));
    const explanations = item.triggers.map(hit => ({ label: hit.label, ...explainTrigger(item, hit) }));
    row.push(
      explanations.map(e => `【${e.label}】${e.finding.replaceAll('\n', ' ')}${e.basis}`).join(' '),
      explanations.map(e => `【${e.label}】${e.focus}`).join(' '),
    );
    rows.push(row);
  }

  return '\uFEFF' + rows.map(row => row.map(value => {
    const field = String(value);
    // Protect untrusted spreadsheet cells while keeping ordinary CSV values intact.
    const safe = /^[\t\r\n]|^\s*[=+@-]/u.test(field) ? "'" + field : field;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n') + '\r\n';
}

export async function processBatch(bytes, ruleSet = 'density') {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { error: '檔案須使用 UTF-8 編碼。', phase: 'validation' };
  }

  let digest;
  try {
    digest = await crypto.subtle.digest('SHA-256', bytes);
  } catch {
    return { error: '無法建立批次識別碼，請使用離線頁面、localhost 或 HTTPS。', phase: 'calculation' };
  }

  const started = performance.now();
  let result;
  try {
    result = calculateBatch(text, ruleSet);
  } catch (error) {
    return { error: error.message, phase: 'validation' };
  }
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return { result, sha256, calculationMs: performance.now() - started };
}
