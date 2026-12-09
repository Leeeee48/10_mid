import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  RULE, calculateBatch, csvRows, exportCases, filterCases, formatAmount, processBatch,
} from '../src/monitoring.mjs';

const read = name => readFileSync(new URL('../../fincloud_data/04_monitoring/' + name, import.meta.url), 'utf8');
const header = 'transaction_id,account_id,transaction_time,amount,channel\n';
const fixture = () => calculateBatch(read('fixtures/transactions.csv'));
const filters = (fields = {}) => ({ query: '', startDate: '', endDate: '', status: '', ...fields });

function records(text) {
  const [head, ...body] = Array.from(csvRows(text), row => row.values);
  return body.map(row => Object.fromEntries(head.map((field, index) => [field, row[index]])));
}

test('A 的原始 34 筆交易和 3 筆外部預期結果完全相符', () => {
  const result = fixture();
  assert.equal(result.transactionCount, 34);
  assert.equal(result.involvedAccounts, 3);
  const observed = result.cases.map(item => ({
    rule_id: RULE.id, account_id: item.account, window_start: item.start,
    window_end: item.end, transaction_count: String(item.count),
  })).sort((a, b) => a.account_id.localeCompare(b.account_id));
  const expected = records(read('expected/fixture_alerts.csv')).map(({ case_id, ...item }) => item);
  assert.deepEqual(observed, expected);
});

test('F01–F06、相同時間不同交易與固定窗邊界', () => {
  const result = fixture();
  const linked = new Set(result.cases.flatMap(item => item.transactions.map(item => item.id)));
  for (const { case_id, expected_trigger, transaction_ids } of records(read('fixtures/cases.csv'))) {
    const triggered = transaction_ids.split('|').some(id => linked.has(id));
    assert.equal(triggered, expected_trigger === 'true', case_id);
  }
  assert.equal(result.cases.find(item => item.account === 'FA03').transactions.filter(item => item.time.endsWith('10:22:00')).length, 2);
  assert.deepEqual(result.cases.find(item => item.account === 'FA06').transactions.map(item => item.id),
    ['F06-T05', 'F06-T06', 'F06-T07', 'F06-T08', 'F06-T09']);
});

test('日期、金額、必要欄位、重複 ID 及壞 CSV 一律拒收', () => {
  const row = '01,A,2026-12-01 00:00:00,1.01,ATM\n';
  for (const [csv, error] of [
    [header + row + row, /重複/],
    [header.replace('channel', 'method') + row, /缺少必要欄位/],
    [header.replace('channel', 'account_id') + row, /缺少必要欄位/],
    [header + row.replace('2026-12-01', '2026-02-29'), /時間|transaction_time/],
    [header + row.replace('00:00:00', '24:00:00'), /transaction_time/],
    [header + row.replace('1.01', '1.001'), /amount/],
    [header + row.replace('1.01', '0.00'), /amount/],
    [header + row.replace('1.01', '1e8'), /amount/],
    [header + row.replace('ATM', '"ATM'), /引號/],
    [header + row.replace(',ATM', ''), /欄位數/],
    [header + row.replace('01,A', ',A'), /缺少 transaction_id/],
    [header + row.replace('01,A', '01,'), /缺少 account_id/],
  ]) {
    assert.throws(() => calculateBatch(csv), error);
  }
});

test('CSV 引號、BOM、字串 ID、0 件成功及十進位精度', () => {
  const csv = '\uFEFF' + header.replace('\n', '\r\n') + '0001,"A,01",2024-02-29 23:59:59,9007199254740999.99,"網銀 ""測試"""\r\n0002,"A,01",2024-03-01 00:00:00,0.1,"行動\n銀行"\r\n';
  const result = calculateBatch(csv);
  assert.equal(result.transactionCount, 2);
  assert.equal(result.cases.length, 0);
  assert.equal(formatAmount(result.totalCents, false), '9007199254741000.09');
  assert.equal(calculateBatch(header).transactionCount, 0);
});

test('依帳戶、交易編號、日期、覆核狀態篩選並匯出完整篩選結果', () => {
  const { cases } = fixture();
  const getReview = key => key === cases.find(item => item.account === 'FA06').key
    ? { status: 'followup', note: '原因,"複查"\n下一行', savedAtTaipei: '2026-12-09 18:02:03' } : null;
  assert.equal(filterCases(cases, filters({ query: 'fa' }), getReview).length, 3);
  assert.equal(filterCases(cases, filters({ query: 'F06-T04' }), getReview).length, 0);
  assert.equal(filterCases(cases, filters({ startDate: '2026-12-02' }), getReview).length, 0);
  assert.equal(filterCases(cases, filters({ endDate: '2026-11-30' }), getReview).length, 0);
  assert.equal(filterCases(cases, filters({ startDate: '2026-12-01', endDate: '2026-12-01' }), getReview).length, 3);
  const selected = filterCases(cases, filters({ query: 'f06-t05', status: 'followup' }), getReview);
  const [output] = records(exportCases(selected, { runId: 'test' }, getReview));
  assert.equal(records(exportCases([], { runId: 'test' }, getReview)).length, 0);
  assert.equal(output.account_id, 'FA06');
  assert.equal(output.total_amount, '3000.35');
  assert.equal(output.review_status, '待追查');
  assert.equal(output.review_note, '原因,"複查"\n下一行');
  assert.equal(output.review_saved_at_taipei, '2026-12-09 18:02:03');
});

test('正式批次以原檔驗證筆數及合計', async () => {
  const bytes = readFileSync(new URL('../../fincloud_data/04_monitoring/raw/transactions.csv', import.meta.url));
  const { result, error, sha256 } = await processBatch(bytes);
  assert.ifError(error);
  assert.equal(result.transactionCount, 65_496);
  assert.equal(formatAmount(result.totalCents, false), '3591771266.00');
  assert.equal(sha256, '623f08668e0218011ebaa92e6c731f5163722ebc2325dbb062740ebbd275bb4b');
});
