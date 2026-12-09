export const RULE = Object.freeze({ id: 'TXN_COUNT_10M', version: '1.0.0', minutes: 10, threshold: 5 });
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

export function calculateBatch(text) {
  const rows = csvRows(text);
  const header = rows.next().value?.values.map(name => name.trim()) ?? [];
  const column = Object.fromEntries(TRANSACTION_FIELDS.map(name => [name, header.indexOf(name)]));
  const missing = TRANSACTION_FIELDS.filter(name => column[name] < 0);
  if (missing.length) throw new Error(`缺少必要欄位 ${missing.join('、')}。`);
  if (new Set(header).size !== header.length || header.includes('')) throw new Error('欄名不得空白或重複。');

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
    const startClock = Math.floor(clock / WINDOW_MS) * WINDOW_MS;
    const key = JSON.stringify([account, startClock]);
    let group = groups.get(key);
    if (!group) {
      group = { key, account, startClock, totalCents: 0n, transactions: [] };
      groups.set(key, group);
    }
    group.totalCents += cents;
    group.transactions.push({ id, time, cents, channel: method });
  }

  const cases = [];
  const involvedAccounts = new Set();
  for (const group of groups.values()) {
    if (group.transactions.length < RULE.threshold) continue;
    const { key, account, startClock, totalCents, transactions } = group;
    transactions.sort((a, b) => a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
    cases.push({
      key, account, start: writeTaipeiTime(startClock), end: writeTaipeiTime(startClock + WINDOW_MS),
      count: transactions.length, totalCents, transactions,
    });
    involvedAccounts.add(account);
  }
  cases.sort((a, b) => b.start.localeCompare(a.start) || a.account.localeCompare(b.account));

  return {
    cases, involvedAccounts: involvedAccounts.size, transactionCount: transactionIds.size, totalCents,
    firstTime: transactionIds.size ? writeTaipeiTime(firstClock) : null,
    lastTime: transactionIds.size ? writeTaipeiTime(lastClock) : null,
  };
}

export function filterCases(cases, { query, startDate, endDate, status }, getReview) {
  const term = query.trim().toLowerCase();
  return cases.filter(item => {
    const date = item.start.slice(0, 10);
    if ((startDate && date < startDate) || (endDate && date > endDate)) return false;
    if (status && (getReview(item.key)?.status ?? 'pending') !== status) return false;
    return !term || item.account.toLowerCase().includes(term) ||
      item.transactions.some(transaction => transaction.id.toLowerCase().includes(term));
  });
}

export function exportCases(cases, batch, getReview) {
  const rows = [['account_id', 'window_start', 'window_end', 'rule_id', 'transaction_count', 'total_amount',
    'run_id', 'rule_version', 'review_status', 'review_note', 'review_saved_at_taipei']];
  for (const item of cases) {
    const review = getReview(item.key);
    rows.push([item.account, item.start, item.end, RULE.id, item.count, formatAmount(item.totalCents, false),
      batch.runId, RULE.version, STATUSES[review?.status ?? 'pending'], review?.note ?? '', review?.savedAtTaipei ?? '']);
  }

  return '\uFEFF' + rows.map(row => row.map(value => {
    const field = String(value);
    // Protect untrusted spreadsheet cells while keeping ordinary CSV values intact.
    const safe = /^[\t\r\n]|^\s*[=+@-]/u.test(field) ? "'" + field : field;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n') + '\r\n';
}

export async function processBatch(bytes) {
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
    result = calculateBatch(text);
  } catch (error) {
    return { error: error.message, phase: 'validation' };
  }
  const sha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  return { result, sha256, calculationMs: performance.now() - started };
}
