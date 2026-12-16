import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  RULE, AMOUNT_RULE, WATCH_RULE, TRANSFER_WATCH_RULE, calculateBatch, csvRows, explainTrigger, exportCases, filterCases, formatAmount, processBatch,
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

test('未達五筆仍可命中單筆金額或測試名單，同窗的理由合併且可匯出', () => {
  const data = readFileSync(new URL('./multi-rule-transactions.csv', import.meta.url));
  const result = calculateBatch(data.toString('utf8'), 'multi');
  const byStart = result.cases.toSorted((a, b) => a.start.localeCompare(b.start));
  assert.deepEqual(byStart.map(item => item.triggers.map(rule => rule.id)), [
    [AMOUNT_RULE.id], [WATCH_RULE.id], [AMOUNT_RULE.id, WATCH_RULE.id],
  ]);
  assert.deepEqual(byStart.map(item => item.count), [1, 1, 2]);
  assert.deepEqual(byStart[2].triggers[0].matches.map(transaction => transaction.id), ['MR-03']);
  assert.equal(calculateBatch(data.toString('utf8'), 'density').cases.length, 0);
  const [merged] = records(exportCases([byStart[2]], { ...result, runId: 'test' }, () => null));
  assert.equal(merged.rule_id, `${AMOUNT_RULE.id}|${WATCH_RULE.id}`);
  const [amount, watch] = JSON.parse(merged.trigger_details);
  assert.equal(amount.minimum_amount, '99000.00');
  assert.deepEqual(amount.transactions, [{ transaction_id: 'MR-03', amount: '99000.01' }]);
  assert.equal(watch.list_version, WATCH_RULE.listVersion);
  assert.deepEqual(watch.transaction_ids, ['MR-03', 'MR-04']);
  assert.equal(records(exportCases(fixture().cases, { runId: 'test' }, () => null))[0].trigger_details, undefined);
});

test('加入多規則後，同一視窗仍可同時命中密度，且測試名單精確比對', () => {
  const csv = header + Array.from({ length: 5 }, (_, index) =>
    `${index},${WATCH_RULE.accounts[0]},2026-12-01 00:0${index}:00,${index ? '100' : '99000'},ATM\n`).join('') +
    `almost,${WATCH_RULE.accounts[0]}-X,2026-12-01 00:00:00,100,ATM\n`;
  const [item, extra] = calculateBatch(csv, 'multi').cases;
  assert.equal(extra, undefined);
  assert.deepEqual(item.triggers.map(rule => rule.id), [RULE.id, AMOUNT_RULE.id, WATCH_RULE.id]);
  assert.deepEqual(calculateBatch(read('fixtures/transactions.csv'), 'multi').cases, fixture().cases);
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

const transferHeader = header.trimEnd() + ',recipient_id\n';
const runTransfers = (...rows) => calculateBatch(transferHeader + rows.join('\n'), 'multi');
const conditions = item => item.triggers.map(trigger => trigger.id);
const fromFile = name => readFileSync(new URL(name, import.meta.url), 'utf8');

test('快速進出獨立命中，跨窗入帳可搜尋且不重複加總，逾時及重複付款者不命中', () => {
  const batch = calculateBatch(fromFile('flow-transactions.csv'), 'multi');
  assert.equal(batch.transactionCount, 12);
  assert.equal(batch.cases.length, 4);
  const relay = batch.cases.find(c => c.account === 'RELAY-01');
  assert.deepEqual(conditions(relay), ['RAPID_OUT_TEST']);
  assert.equal(relay.start, '2026-12-01 10:10:00');
  assert.deepEqual(relay.context.map(t => t.id), ['FLOW-01']);
  assert.deepEqual([relay.count, relay.totalCents], [1, 7200000n]);
  assert.deepEqual(filterCases(batch.cases, filters({ query: 'FLOW-01', ruleId: 'RAPID_OUT_TEST' }), () => null), [relay]);
  assert.equal(filterCases(batch.cases, filters({ ruleId: 'FAN_IN_10M_TEST' }), () => null).length, 1);
  assert.ok(!batch.cases.some(c => ['RELAY-02', 'POOL-02'].includes(c.account)));
  const [row] = records(exportCases([relay], { ...batch, runId: 'test' }, () => null));
  const [pair] = JSON.parse(row.trigger_details)[0].pairs;
  assert.deepEqual([pair.incoming.transaction_id, pair.outgoing.transaction_id, pair.elapsed_seconds], ['FLOW-01','FLOW-02',40]);
  assert.deepEqual(conditions(batch.cases.find(c => c.account === 'DEMO-WATCH-01')),
    [AMOUNT_RULE.id, TRANSFER_WATCH_RULE.id, 'RAPID_OUT_TEST']);
});

test('只有一筆匯給測試名單也會入列，收付款雙方命中只計一次並匯出命中欄位', () => {
  const data = runTransfers(
    'a,SENDER,2026-12-01 08:00:00,0.01,ATM,DEMO-WATCH-01',
    'b,SENDER,2026-12-01 08:10:00,0.01,ATM,DEMO-WATCH-01-X',
    'c,DEMO-WATCH-01,2026-12-01 08:20:00,0.01,ATM,DEMO-WATCH-01',
  );
  assert.equal(data.cases.length, 2);
  assert.deepEqual(data.cases.map(c => [c.account, c.count, ...conditions(c)]), [
    ['DEMO-WATCH-01', 1, 'ACCOUNT_WATCHLIST_TEST'], ['SENDER', 1, 'ACCOUNT_WATCHLIST_TEST'],
  ]);
  const exported = records(exportCases(data.cases, { ...data, runId: 'test' }, () => null));
  assert.deepEqual(exported.map(row => JSON.parse(row.trigger_details)[0].transactions[0].matched_fields),
    [['account_id', 'recipient_id'], ['recipient_id']]);
});

test('快速進出使用嚴格先後、10 分鐘含終點、90% 與 100% 含邊界，每筆入帳最多配對一次', () => {
  const received = 'i,A,2026-12-31 23:55:00,80000,ATM,X';
  const send = (date, amount, id = 'o') => [id,'X',date,amount,'ATM','B'].join(',');
  const exact = send('2027-01-01 00:05:00', 72000);
  for (const row of [
    send('2026-12-31 23:55:00', 80000), send('2027-01-01 00:05:01', 80000),
    send('2027-01-01 00:05:00', '71999.99'), send('2027-01-01 00:05:00','80000.01'),
  ]) assert.equal(runTransfers(received, row).cases.length, 0);
  assert.equal(runTransfers(exact, received).cases[0].context[0].id, 'i');
  assert.equal(runTransfers(exact, received.replace('80000','79999.99')).cases.length, 0);
  const all = runTransfers(exact, received, send('2026-12-31 23:56:00',80000,'o2'));
  assert.equal(all.cases.length, 1);
  assert.deepEqual(all.cases[0].triggers[0].matches.map(t => t.id), ['i','o2']);
  assert.equal(runTransfers(received.replace('i,A,','i,X,'),exact).cases.length, 0);
});

test('集中收款依不同付款帳戶及固定窗計算，不計自轉；同窗五規則合併、引用交易不重複', () => {
  const tx = (id, payer, to, amount = '1.01', hm = '01:00') =>
    [id,payer,'2026-12-01 ' + hm + ':00',amount,'網銀',to].join(',');
  const a = 'DEMO-WATCH-01';
  const deposits = [tx('I1','P1',a,'110000'), tx('I2','P2',a), tx('I3','P3',a)];
  const payments = [tx('O0',a,'X','99000','01:01'), ...[1,2,3,4].map(i => tx('O'+i,a,'X'))];
  const list = runTransfers(...payments, ...deposits).cases;
  const one = list.find(c => c.account === a);
  assert.equal(list.filter(c => c.account === a).length, 1);
  assert.deepEqual(conditions(one), [RULE.id, AMOUNT_RULE.id, TRANSFER_WATCH_RULE.id, 'RAPID_OUT_TEST','FAN_IN_10M_TEST']);
  assert.equal(one.count, 8);
  assert.equal(one.totalCents, 20900606n);
  assert.equal(one.triggers[0].count, 5);
  assert.equal(one.triggers[4].distinctPayers, 3);
  assert.equal(runTransfers(tx('T1','A','X'),tx('T2','B','X'),tx('T3','B','X'),tx('T4','X','X'),
    tx('T5','C','X','1','01:10')).cases.length, 0);
  assert.throws(() => runTransfers(tx('I1','P1','')), /recipient_id/);
});

test('歷史平均只採前 30 個日曆日，冷啟動、已知對象與重複付款不誤觸', () => {
  const file = fromFile('history-transactions.csv');
  const batch = calculateBatch(file, 'multi');
  assert.equal(batch.historyAccounts, 2);
  assert.deepEqual(batch.cases.map(c => [c.transactions[0].id, ...conditions(c)]), [
    ['H-45','NEW_PAYEE_TEST'], ['H-44','AMOUNT_DEVIATION_TEST','NEW_PAYEE_TEST'],
    ['H-43','AMOUNT_DEVIATION_TEST'],
  ]);
  const hist = batch.cases[1].triggers[0].baseline;
  assert.deepEqual([hist.count,hist.days,hist.sum,hist.threshold], [21,7,21000000n,5000000n]);
  assert.equal(calculateBatch(file.replaceAll('2026-12-01', '2026-11-07'), 'multi').cases.length, 0);
  assert.equal(calculateBatch(file.replaceAll('2026-12-01', '2026-11-08'), 'multi').cases.length, 3);
  assert.equal(calculateBatch(file.replace('50000.00,臨櫃','49999.99,臨櫃'), 'multi').cases.length, 2);
  const plain = file.trimEnd().split('\n').map(row => row.slice(0, row.lastIndexOf(','))).join('\n');
  assert.deepEqual(calculateBatch(plain, 'multi').cases.map(conditions), [['AMOUNT_DEVIATION_TEST'],['AMOUNT_DEVIATION_TEST']]);
  assert.equal(calculateBatch(file, 'density').cases.length, 0);
});

test('正式批次核對來源及完整規則，保留原始五欄基準；來源異動時停止合併', async () => {
  const { composeTransfers } = await import('../src/transfer-source.mjs');
  const files = ['raw/transactions.csv','source/amlsim_output/tx_log.csv','SHA256SUMS.csv'].map(p => Buffer.from(read(p)));
  const enriched = await composeTransfers(...files);
  assert.equal(Buffer.from(enriched).toString('utf8').split('\n')[0], transferHeader.trim());
  const { result, sha256 } = await processBatch(enriched,'multi');
  assert.equal(sha256,'1177ace8e22a8bc76d08d468887376684b9e45454f2374e53179c153323c1484');
  assert.equal(result.totalCents, 359177126600n);
  assert.equal(result.historyAccounts, 0);
  assert.deepEqual([result.transactionCount,result.cases.length,result.involvedAccounts], [65496,7300,697]);
  assert.equal(new Set(result.cases.map(c => c.key)).size, result.cases.length);
  assert.equal(result.cases.filter(c => conditions(c).includes(RULE.id)).length,3178);
  assert.equal((await processBatch(files[0], 'multi')).result.cases.length,3718);
  await assert.rejects(composeTransfers(files[0], Buffer.from('missing'), files[2]), /SHA-256/);
});

test('三份教學檔逐案核對，另以已知正常的大額付款觀察固定門檻誤報', t => {
  // Independent test labels. The application never imports this table.
  const examples = [
    ['multi-rule-transactions.csv',
      ['DEMO-AMOUNT-01 09:00', 'DEMO-WATCH-01 09:10', 'DEMO-WATCH-01 09:20'],
      ['DEMO-NORMAL-01 09:30']],
    ['flow-transactions.csv',
      ['RELAY-01 10:10', 'POOL-01 10:20', 'FROM-08 11:00', 'DEMO-WATCH-01 11:00'],
      ['RELAY-02 10:40', 'POOL-02 10:50']],
    ['history-transactions.csv',
      ['HIST-A 09:00', 'HIST-A 10:00', 'HIST-B 11:00'],
      ['HIST-B 11:10', 'HIST-B 11:20']],
  ];
  let missing = 0, unexpected = 0, positives = 0, negatives = 0;
  for (const [file, expected, excluded] of examples) {
    const cases = calculateBatch(fromFile(file), 'multi').cases;
    const actual = cases.map(c => c.account + ' ' + c.start.slice(11, 16));
    missing += expected.filter(key => !actual.includes(key)).length;
    unexpected += excluded.filter(key => actual.includes(key)).length;
    positives += expected.length;
    negatives += excluded.length;
    assert.deepEqual(actual.toSorted(), expected.toSorted(), file);
  }
  t.diagnostic('指定應入列情境漏列 ' + missing + '/' + positives + '，指定不入列情境誤列 ' + unexpected + '/' + negatives);
  // Context only the reviewer has: a verified, routine invoice for 120,000.
  const invoice = calculateBatch(header + 'INV-01,DEMO-INVOICE,2026-12-08 08:00:00,120000,網銀\n', 'multi');
  assert.deepEqual(invoice.cases.map(conditions), [[AMOUNT_RULE.id]]);
  t.diagnostic('另設已核實的正常大額付款，固定金額規則仍列入 1/1，人工需補查交易背景。');
});

test('清單、明細、CSV 都以各規則的交易解釋原因，保留人工備註', () => {
  const results = [fixture(), ...['multi-rule', 'flow', 'history'].map(name =>
    calculateBatch(fromFile(name + '-transactions.csv'), 'multi'))];
  const cases = results.flatMap(result => result.cases);
  const get = (account, time, label) => {
    const item = cases.find(c => c.account === account && c.start.slice(11, 16) === time);
    return explainTrigger(item, item.triggers.find(t => t.label === label));
  };
  const density = get('FA03', '10:20', '交易密度');
  assert.match(density.summary, /10 分鐘內付款 6 筆，門檻 5 筆/);
  assert.match(density.finding, /10:20–10:30/);
  const high = get('DEMO-WATCH-01', '09:20', '單筆金額');
  assert.match(high.finding, /MR-03 付款 99,000\.01/);
  assert.match(high.basis, /99,000\.00/);
  assert.doesNotMatch(high.finding, /MR-04|99,500/);
  assert.match(get('DEMO-WATCH-01', '09:20', '測試名單').finding, /付款帳戶 DEMO-WATCH-01（account_id）/);
  const listed = get('FROM-08', '11:00', '測試名單');
  assert.match(listed.finding, /收款帳戶 DEMO-WATCH-01（recipient_id）/);
  assert.match(listed.basis, /demo-1/);
  const rapid = get('RELAY-01', '10:10', '快速進出');
  assert.match(rapid.finding, /FLOW-01 入帳 80,000\.00 元，40 秒後 FLOW-02 轉出 72,000\.00 元，占入帳的 90%/);
  assert.match(rapid.basis, /10 分鐘.*90% 至 100%/);
  const fan = get('POOL-01', '10:20', '集中收款');
  assert.match(fan.finding, /FROM-02、FROM-03、FROM-04.*3 個付款帳戶.*1,910\.00/);
  const history = get('HIST-A', '10:00', '金額偏離');
  assert.match(history.finding, /H-44.*80,000\.00.*8 倍/);
  assert.match(history.basis, /21 筆.*10,000\.00.*5 倍.*50,000\.00/);
  assert.match(get('HIST-A', '10:00', '新對象大額').finding, /NEW-A.*限本檔紀錄/);
  for (const batch of results) {
    const csv = records(exportCases(batch.cases, { ...batch, runId: 'test' }, () => ({ note: '人工，另查' })));
    assert.equal(csv.length, batch.cases.length);
    batch.cases.forEach((item, i) => {
      assert.equal(csv[i].review_note, '人工，另查');
      for (const trigger of item.triggers) {
        const { summary, finding, basis, focus } = explainTrigger(item, trigger);
        assert.ok(summary && finding && basis && focus);
        assert.ok(csv[i].trigger_reason.includes(finding + basis));
        assert.ok(csv[i].review_focus.includes(focus));
      }
    });
  }
});

test('同窗的收付款各自計數，快速進出顯示所有配對，比例不會把接近全額說成全額', () => {
  const data = transferHeader + [
    'in1,F1,2026-12-01 09:00:00,100000,ATM,A',
    'out1,A,2026-12-01 09:01:00,99999.99,ATM,X',
    'in2,F2,2026-12-01 09:02:00,90000,ATM,A',
    'out2,A,2026-12-01 09:03:00,81000,ATM,X',
    'in3,F3,2026-12-01 09:04:00,100,ATM,A',
    'out3,A,2026-12-01 09:05:00,1,ATM,X',
    'out4,A,2026-12-01 09:06:00,1,ATM,X',
    'out5,A,2026-12-01 09:07:00,1,ATM,X',
  ].join('\n');
  const batch = calculateBatch(data, 'multi');
  const item = batch.cases.find(c => c.account === 'A');
  assert.equal(item.count, 8);
  const reasons = Object.fromEntries(item.triggers.map(hit => [hit.label, explainTrigger(item, hit)]));
  assert.match(reasons['交易密度'].finding, /付款 5 筆/);
  assert.match(reasons['集中收款'].finding, /匯入 3 筆，合計 190,100\.00/);
  assert.match(reasons['快速進出'].finding, /in1.*out1.*約 99.99%。\nin2.*out2.*90%。/);
  const [row] = records(exportCases([item], { ...batch, runId: 'test' }, () => null));
  assert.match(row.trigger_reason, /in1.*out1.*in2.*out2/);
  assert.equal(row.review_note, '');
});
