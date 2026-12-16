// Only for the bundled AMLSim batch. Uploaded files never reach this join.
import { csvRows, readAmount } from './monitoring.mjs';

export async function composeTransfers(rawBytes, logBytes, checksums) {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const manifest = new Map(Array.from(csvRows(decoder.decode(checksums)), row => row.values));
  await Promise.all([
    ['raw/transactions.csv', rawBytes],
    ['source/amlsim_output/tx_log.csv', logBytes],
  ].map(async ([path, bytes]) => {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    if (Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') !== manifest.get(path)) {
      throw new Error(path + ' 與資料包的 SHA-256 不符。');
    }
  }));

  // The pinned five-column file uses plain, single-line records. MT numbers
  // refer to 1-based log record numbers, even if a source type was excluded.
  const raw = decoder.decode(rawBytes).trimEnd().split('\n');
  const log = csvRows(decoder.decode(logBytes));
  const fields = log.next().value.values;
  const origin = fields.indexOf('nameOrig');
  const destination = fields.indexOf('nameDest');
  const value = fields.indexOf('amount');
  const type = fields.indexOf('type');
  const account = number => 'MA' + number.padStart(4, '0');
  const lines = [raw[0] + ',recipient_id'];
  let record = 0;
  for (const { values } of log) {
    record++;
    if (values[type] === 'CASH-IN' || values[type] === 'CASH-OUT') continue;
    const row = raw[lines.length];
    const [id, payer, , amount] = row?.split(',') ?? [];
    if (values[type] !== 'TRANSFER' || id !== 'MT' + String(record).padStart(6, '0')
        || !/^\d+$/.test(values[destination]) || payer !== account(values[origin])
        || readAmount(amount) !== readAmount(values[value]) * 100n) {
      throw new Error('第 ' + record + ' 筆來源交易無法對應，已停止合併。');
    }
    lines.push(row + ',' + account(values[destination]));
  }
  if (lines.length !== raw.length) throw new Error('收款帳戶與交易筆數不符。');
  return new TextEncoder().encode(lines.join('\n') + '\n').buffer;
}
