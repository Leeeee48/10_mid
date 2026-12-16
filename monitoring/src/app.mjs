import { RULE, AMOUNT_RULE, WATCH_RULE, RAPID_RULE, FAN_IN_RULE, HISTORY, DEVIATION_RULE, NEW_PAYEE_RULE, STATUSES, rulesFor, filterCases, formatAmount, explainTrigger, exportCases, processBatch } from './monitoring.mjs';

const $ = id => document.getElementById(id);
const formatCount = new Intl.NumberFormat('zh-TW').format;
const formatSaved = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const samples = {
  fixture: { title: '測試交易', path: '../fincloud_data/04_monitoring/fixtures/transactions.csv' },
  'multi-fixture': { title: '多規則測試交易', multi: true, path: './tests/multi-rule-transactions.csv' },
  transfers: { title: '完整資金流批次', path: '../fincloud_data/04_monitoring/raw/transactions.csv', multi: true },
  'history-fixture': { title: '歷史比較測試交易', path: './tests/history-transactions.csv', multi: true },
  'flow-fixture': { title: '資金流測試交易', path: './tests/flow-transactions.csv', multi: true },
  formal: { title: '正式合成交易', path: '../fincloud_data/04_monitoring/raw/transactions.csv' },
};
const ruleSetLabels = { multi: '多規則初篩', density: '僅交易密度' };

const isOffline = Boolean($('embedded-fixture'));

let batch = null;
let page = 1;
let ruleFilter = '';
let resetNote = '';
let filtered = [];
let busy = false;
let lastImportFailed = false;
let activeCase = null;
let savedReview = null;

function element(tag, content, className = '') {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function message(id, text, kind = '') {
  const node = $(id);
  node.className = 'feedback' + (kind ? ' feedback-' + kind : '');
  node.textContent = text;
  node.hidden = !text;
}

function statusPill(status = 'pending') {
  return element('span', STATUSES[status], 'status-pill ' + status);
}

function definitions(id, entries) {
  $(id).replaceChildren(...entries.map(([label, value]) => {
    const row = element('div');
    row.append(element('dt', label), element('dd', value));
    return row;
  }));
}

function reviewKey(currentBatch, caseKey) {
  const version = currentBatch.ruleSet === 'density' ? RULE.version :
    [currentBatch.ruleSet, ...rulesFor(currentBatch.ruleSet, currentBatch.withTransfers, currentBatch.historyAccounts).map(rule => `${rule.id}=${rule.version}`), WATCH_RULE.listVersion].join('+');
  return `fincloud.review.v1.${currentBatch.runId}.${version}.${caseKey}`;
}

function readReview(caseKey, currentBatch = batch) {
  try {
    const value = JSON.parse(localStorage.getItem(reviewKey(currentBatch, caseKey)));
    return value && Object.hasOwn(STATUSES, value.status) ? value : null;
  } catch {
    return null;
  }
}

function route() {
  const target = ['overview', 'queue', 'rules'].find(name => location.hash === '#' + name) ?? 'overview';
  $('overview').hidden = target !== 'overview';
  $('queue').hidden = target === 'rules';
  $('rules').hidden = target !== 'rules';
  $('full-queue').hidden = target !== 'overview';
  $('breadcrumb').textContent = { overview: '監控總覽', queue: '待查清單', rules: '規則與來源' }[target];
  $('queue').classList.toggle('standalone', target === 'queue');
  for (const link of document.querySelectorAll('[data-route]')) {
    if (link.dataset.route === target) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  requestAnimationFrame(() => window.scrollTo(0, 0));
}

function readFilters() {
  return {
    ruleId: ruleFilter, query: $('filter-query').value, startDate: $('filter-start').value,
    endDate: $('filter-end').value, status: $('filter-status').value,
  };
}

function renderRuleFilters() {
  $('rule-bar').hidden = !batch;
  if (!batch) return;
  const rules = rulesFor(batch.ruleSet, batch.withTransfers, batch.historyAccounts);
  const chips = [{ id: '', label: '全部案件' }, ...rules].map(rule => {
    const n = rule.id ? batch.cases.filter(item => item.triggers.some(hit => hit.id === rule.id)).length : batch.cases.length;
    const button = element('button', rule.label, 'rule-filter');
    button.type = 'button';
    button.dataset.rule = rule.id;
    button.append(element('span', formatCount(n)));
    button.addEventListener('click', () => { ruleFilter = rule.id; page = 1; renderQueue(); });
    return button;
  });
  $('rule-filters').replaceChildren(...chips);
  $('rule-scope').textContent = batch.ruleSet === 'density' ? '本批僅依付款交易筆數計算，供原版對帳。' :
    batch.withTransfers ? '各規則顯示整批命中件數，同案可命中多條。筆數及金額只計窗內相關交易，跨窗佐證另列。' :
    '各規則顯示整批命中件數。此檔無收款帳戶，可改用完整資金流批次。';
  if (batch.ruleSet === 'multi') $('rule-scope').textContent += batch.historyAccounts ?
    ` 有 ${formatCount(batch.historyAccounts)} 個帳戶具備歷史基準。` :
    ' 歷史資料不足，未啟用歷史比較。';
}

function renderOverview() {
  renderRuleFilters();
  $('account-col').textContent = batch?.withTransfers ? '案件帳戶' : '付款帳戶';
  $('count-col').textContent = batch?.withTransfers ? '窗內筆數' : '交易筆數';
  $('batch-title').textContent = batch ? `${batch.title} · ${batch.sha256.slice(0, 10)}` : '尚未匯入';
  $('batch-time').textContent = batch?.firstTime ? `${batch.firstTime} 至 ${batch.lastTime}` : '—';
  $('active-rule-set').textContent = batch ? ruleSetLabels[batch.ruleSet] + (batch.withTransfers ? ' · 含資金流' : '') : '—';
  $('queue-caption').textContent = batch ? `${ruleSetLabels[batch.ruleSet]} · 依帳戶、交易編號、日期與覆核狀態查找。` : '依帳戶、交易編號、日期與人工覆核狀態查找案件。';
  $('open-batch').disabled = !batch;
  $('metric-transactions').textContent = batch ? formatCount(batch.transactionCount) : '—';
  $('metric-cases').textContent = batch ? formatCount(batch.cases.length) : '—';
  $('metric-accounts').textContent = batch ? formatCount(batch.involvedAccounts) : '—';
  $('metric-total').textContent = batch ? formatAmount(batch.totalCents) : '—';
  $('nav-count').hidden = !batch;
  $('nav-count').textContent = batch ? formatCount(batch.cases.length) : '';
}

function caseRow(item) {
  const row = element('tr');
  const account = element('th', item.account, 'account');
  account.scope = 'row';
  const window = element('td', undefined, 'window-cell');
  window.append(element('time', item.start), element('time', item.end));
  const rule = element('td', undefined, 'rule-cell');
  for (const trigger of item.triggers) {
    const badge = element('span', trigger.label, 'rule-code');
    badge.title = trigger.id;
    const line = element('div', undefined, 'case-explanation');
    line.append(badge, element('span', explainTrigger(item, trigger).summary));
    rule.append(line);
  }
  const status = element('td');
  status.append(statusPill(readReview(item.key)?.status));
  const details = element('td', undefined, 'details-cell');
  const button = element('button', '查看明細', 'button inline-button');
  button.type = 'button';
  button.setAttribute('aria-label', `查看明細 ${item.account} ${item.start}`);
  button.append(element('span', '›'));
  button.addEventListener('click', () => openCase(item));
  details.append(button);
  row.append(account, window, rule, element('td', formatCount(item.count), 'number'),
    element('td', formatAmount(item.totalCents), 'number'), status, details);
  return row;
}

function renderQueue() {
  for (const button of $('rule-filters').children) button.setAttribute('aria-pressed', String(ruleFilter === button.dataset.rule));
  const filters = readFilters();
  const invalidDates = filters.startDate && filters.endDate && filters.startDate > filters.endDate;
  $('filter-error').hidden = !invalidDates;
  $('filter-error').textContent = invalidDates ? '結束日期須等於或晚於開始日期。' : '';
  filtered = batch && !invalidDates ? filterCases(batch.cases, filters, readReview) : [];
  const size = Number($('page-size').value);
  const pageCount = Math.max(1, Math.ceil(filtered.length / size));
  page = Math.min(page, pageCount);
  const from = (page - 1) * size;
  const to = Math.min(from + size, filtered.length);
  $('case-rows').replaceChildren(...filtered.slice(from, to).map(caseRow));
  $('empty-results').hidden = filtered.length > 0;
  $('empty-title').textContent = invalidDates ? '請修正日期範圍' : batch ? '0 件待查案件' :
    busy ? '正在載入交易資料' : lastImportFailed ? '資料匯入未完成' : '尚未匯入交易資料';
  $('empty-text').textContent = invalidDates ? '調整篩選條件後即可查看案件。' :
    batch?.cases.length ? '沒有符合目前篩選條件的案件。' :
    batch ? '目前批次已完成計算，沒有命中所選規則。' :
    lastImportFailed ? '請查看錯誤訊息，再匯入交易 CSV。' : '匯入交易 CSV 後可查看計算結果。';
  $('results-label').textContent = invalidDates ? '日期範圍無效' : !batch ? '尚無批次' :
    filtered.length ? `顯示第 ${formatCount(from + 1)}–${formatCount(to)} 件，共 ${formatCount(filtered.length)} 件` : '共 0 件';
  $('page-number').textContent = `${formatCount(page)} / ${formatCount(pageCount)}`;
  $('page-prev').disabled = page <= 1;
  $('page-next').disabled = page >= pageCount;
  $('export').disabled = !batch || Boolean(invalidDates);
}

function workerResult(bytes, ruleSet, sources) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        worker.terminate();
        resolve(data);
      };
      worker.onerror = worker.onmessageerror = () => {
        worker.terminate();
        reject(new Error('批次計算失敗。請重新開啟網站再試一次。'));
      };
      worker.postMessage({ bytes, ruleSet, sources }, [bytes, ...(sources ?? [])]);
    } catch (error) {
      worker?.terminate();
      reject(new Error(`無法啟動批次計算。 ${error.message}`));
    }
  });
}

function setImportBusy(value) {
  busy = value;
  $('open-import').disabled = value;
  for (const action of document.querySelectorAll('[data-import-action], #transaction-file, #rule-set')) action.disabled = value;
}

async function readBytes(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`無法讀取 ${path}（HTTP ${response.status}）。`);
  return response.arrayBuffer();
}

async function importBatch({ sample, file } = {}) {
  if (busy) return;
  const source = samples[sample];
  const ruleSet = source?.multi ? 'multi' : $('rule-set').value;
  const started = performance.now();
  setImportBusy(true);
  lastImportFailed = false;
  message('batch-feedback', batch ? '正在驗證新批次，目前批次仍可使用。' : '正在載入並驗證交易資料。');
  message('import-feedback', '正在載入並驗證交易資料。');
  renderQueue();
  try {
    let bytes, sources;
    if (file) {
      bytes = await file.arrayBuffer();
    } else if ($('embedded-' + sample)) {
      const encoded = $('embedded-' + sample).textContent.trim();
      const compressed = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = await new Response(stream).arrayBuffer();
    } else {
      const files = [source.path];
      if (sample === 'transfers') files.push('../fincloud_data/04_monitoring/source/amlsim_output/tx_log.csv',
        '../fincloud_data/04_monitoring/SHA256SUMS.csv');
      const parts = await Promise.all(files.map(readBytes));
      bytes = parts[0];
      if (parts.length > 1) sources = parts.slice(1);
    }
    const loadedMs = performance.now() - started;
    const { result, sha256, calculationMs, error, phase } = await (isOffline ? processBatch(bytes, ruleSet) : workerResult(bytes, ruleSet, sources));
    if (error) {
      const label = phase === 'calculation' ? '批次建立失敗' : 'CSV 驗證失敗';
      throw new Error(`${label}。 ${error}`);
    }
    const nextBatch = {
      ...result, sha256, calculationMs, loadedMs, runId: 'local-' + sha256,
      filename: file?.name ?? source.path.split('/').at(-1),
      title: source?.title ?? file.name,
      source: sample === 'transfers' ? 'raw/transactions.csv ＋ AMLSim tx_log.csv 的 nameDest' : source?.path ?? '自選交易 CSV',
    };
    if ($('detail-dialog').open) $('detail-dialog').close();
    batch = nextBatch;
    $('rule-set').value = ruleSet;
    page = 1;
    $('filters').reset();
    ruleFilter = '';
    renderOverview();
    renderQueue();
    batch.elapsedMs = performance.now() - started;
    message('batch-feedback', '');
    message('import-feedback', '');
    $('upload-form').reset();
    if ($('import-dialog').open) $('import-dialog').close();
    // Keep links to built-in samples reproducible without putting uploads or notes in the URL.
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      const url = new URL(location.href);
      if (sample && sample !== 'fixture') url.searchParams.set('batch', sample);
      else url.searchParams.delete('batch');
      if (sample && ruleSet === 'density') url.searchParams.set('mode', 'density');
      else url.searchParams.delete('mode');
      try { history.replaceState(null, '', url); } catch { /* The batch remains usable without a bookmark. */ }
    }
  } catch (error) {
    lastImportFailed = true;
    const description = `${error.message} ${batch ? '目前批次已保留。' : '尚未建立批次。'}`;
    message('batch-feedback', description, 'error');
    message('import-feedback', description, 'error');
  } finally {
    setImportBusy(false);
    renderQueue();
  }
}

function openBatchInfo() {
  if (!batch) return;
  $('batch-dialog-name').textContent = batch.title;
  definitions('batch-details', [
    ['資料來源', batch.source],
    ['交易檔名', batch.filename],
    ['批次識別碼', batch.runId],
    ['規則模式', ruleSetLabels[batch.ruleSet]],
    ['規則版本', rulesFor(batch.ruleSet, batch.withTransfers, batch.historyAccounts).map(rule => `${rule.id} · v${rule.version}`).join('、')],
    ['收款帳戶', batch.withTransfers ? '已使用 recipient_id，依付款與收款欄位判斷方向' : '本批未套用資金流規則'],
    ['檔案讀取', `${batch.loadedMs.toFixed(1)} ms`],
    ['解析、驗證及規則計算', `${batch.calculationMs.toFixed(1)} ms`],
    ['開始載入至畫面資料更新', `${batch.elapsedMs.toFixed(1)} ms`],
  ]);
  $('batch-dialog').showModal();
}

function renderReview() {
  const current = readReview(activeCase.key);
  savedReview = JSON.stringify(current);
  $('review-status').value = current?.status ?? 'pending';
  $('review-note').value = current?.note ?? '';
  $('review-badge').replaceChildren(statusPill(current?.status));
  $('review-saved').textContent = current ? `儲存時間 ${current.savedAtTaipei}（Asia/Taipei）` : '尚無覆核紀錄';
  $('clear-review').disabled = !current;
}

function openCase(item) {
  activeCase = item;
  $('detail-title').textContent = `${batch.withTransfers ? '案件帳戶' : '付款帳戶'} ${item.account}`;
  $('detail-window').textContent = `${item.start} 至 ${item.end}（Asia/Taipei）`;
  const tagsByTransaction = new Map();
  $('detail-reasons').replaceChildren(...item.triggers.map(trigger => {
    const { finding, basis, focus } = explainTrigger(item, trigger);
    const evidence = trigger.id === RULE.id
      ? item.transactions.filter(txn => txn.payer === item.account)
      : trigger.matches;
    for (const transaction of evidence) {
      const tags = tagsByTransaction.get(transaction.id) ?? [];
      tags.push(trigger.label);
      tagsByTransaction.set(transaction.id, tags);
    }
    const entry = element('li');
    const heading = element('div', undefined, 'finding');
    heading.append(element('strong', trigger.label, 'rule-code'), element('span', finding));
    entry.append(heading);
    for (const [label, text] of [['比對條件', basis], ['查證重點', focus]]) {
      const line = element('div', undefined, 'reason-line');
      line.append(element('strong', label), element('span', text));
      entry.append(line);
    }
    return entry;
  }));
  definitions('detail-meta', [
    ['規則及版本', item.triggers.map(trigger => `${trigger.id} · v${trigger.version}`).join('、')],
    ['資料批次', `${batch.title} · ${batch.runId}`],
    ['時間窗總額', `${formatAmount(item.totalCents)} 模擬 TWD`],
  ]);
  $('flow-col').hidden = !batch.withTransfers;
  $('detail-basis').hidden = !batch.withTransfers;
  $('detail-basis').textContent = '窗內合計含本帳戶付款及規則引用的入帳，同筆只計一次。跨窗入帳僅作佐證。';
  $('detail-txn-count').textContent = formatCount(item.count) + ' 筆' +
    (item.context.length ? ' ＋ 跨窗佐證 ' + formatCount(item.context.length) + ' 筆' : '');
  $('detail-transactions').replaceChildren();
  const transactions = document.createDocumentFragment();
  for (const transaction of [...item.context, ...item.transactions]) {
    const row = element('tr');
    const id = element('td', transaction.id, 'account');
    const tags = tagsByTransaction.get(transaction.id);
    if (tags) id.append(element('small', tags.join('、'), 'transaction-triggers'));
    if (transaction.time < item.start) {
      row.classList.add('context-row');
      id.append(element('small', '跨窗佐證', 'transaction-triggers'));
    }
    row.append(id, element('td', transaction.time, 'txn-time'));
    if (batch.withTransfers) row.append(element('td', transaction.payer + ' → ' + transaction.recipient, 'endpoints'));
    row.append(element('td', transaction.channel), element('td', formatAmount(transaction.cents), 'number'));
    transactions.append(row);
  }
  $('detail-transactions').append(transactions);
  message('review-feedback', '');
  renderReview();
  $('detail-dialog').showModal();
  $('detail-body').scrollTop = 0;
}

function assertReviewIsCurrent() {
  if (JSON.stringify(readReview(activeCase.key)) !== savedReview) {
    throw new Error('此案件的註記已在另一個分頁更新。請重新開啟明細後再操作。');
  }
}

window.addEventListener('hashchange', route);
window.addEventListener('storage', event => {
  if (event.key === null || event.key.startsWith('fincloud.review.v1.')) renderQueue();
});
$('filters').addEventListener('submit', event => event.preventDefault());
$('filters').addEventListener('input', () => { page = 1; renderQueue(); });
$('clear-filters').addEventListener('click', () => {
  $('filters').reset();
  ruleFilter = '';
  page = 1;
  renderQueue();
});
$('page-size').addEventListener('change', () => { page = 1; renderQueue(); });
$('page-prev').addEventListener('click', () => { page--; renderQueue(); });
$('page-next').addEventListener('click', () => { page++; renderQueue(); });
$('export').addEventListener('click', () => {
  const csv = exportCases(filtered, batch, readReview);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = element('a');
  link.href = url;
  link.download = `fincloud-cases-${batch.sha256.slice(0, 10)}${batch.ruleSet === 'multi' ? '-multi' : ''}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
});
$('open-import').addEventListener('click', () => {
  message('import-feedback', '');
  $('rule-set').value = batch?.ruleSet ?? 'multi';
  $('import-dialog').showModal();
});
$('upload-form').addEventListener('submit', event => {
  event.preventDefault();
  const [file] = $('transaction-file').files;
  if (file) importBatch({ file });
});
$('load-fixture').addEventListener('click', () => importBatch({ sample: 'fixture' }));
$('load-multi-fixture').addEventListener('click', () => importBatch({ sample: 'multi-fixture' }));
$('load-history-fixture').addEventListener('click', () => importBatch({ sample: 'history-fixture' }));
$('load-flow-fixture').addEventListener('click', () => importBatch({ sample: 'flow-fixture' }));
$('load-transfers').addEventListener('click', () => importBatch({ sample: 'transfers' }));
$('load-formal').addEventListener('click', () => importBatch({ sample: 'formal' }));
$('open-batch').addEventListener('click', openBatchInfo);
$('review-form').addEventListener('submit', event => {
  event.preventDefault();
  const status = $('review-status').value;
  const note = $('review-note').value.trim();
  if (status !== 'pending' && !note) {
    message('review-feedback', '請先填寫覆核理由或後續查證事項。', 'error');
    $('review-note').focus();
    return;
  }
  if (status === 'pending') {
    const prior = JSON.parse(savedReview);
    if (prior && (prior.status !== 'pending' || (!note && prior.note))) {
      askReset(note);
      return;
    }
    if (!note) {
      message('review-feedback', '請填寫覆核筆記。', 'error');
      return;
    }
  }
  saveReview(status, note);
});

function saveReview(status, note) {
  try {
    assertReviewIsCurrent();
    const now = new Date();
    localStorage.setItem(reviewKey(batch, activeCase.key), JSON.stringify({
      status, note, savedAt: now.toISOString(), savedAtTaipei: formatSaved.format(now),
    }));
    renderReview();
    renderQueue();
    message('review-feedback', '覆核紀錄已儲存。', 'success');
  } catch (error) {
    message('review-feedback', `儲存失敗。 ${error.message}`, 'error');
  }
}
function askReset(note) {
  resetNote = note;
  $('clear-title').textContent = note ? '將此案件改回待覆核？' : '清除這筆覆核註記？';
  $('clear-description').textContent = note ? '將更新覆核狀態，並儲存目前的筆記及時間。' :
    '此案件將回到待覆核，原筆記及儲存時間會一併清除。';
  $('confirm-clear').textContent = note ? '確認重設' : '確認清除';
  $('clear-dialog').returnValue = '';
  $('clear-dialog').showModal();
}
$('clear-review').addEventListener('click', () => askReset(''));
$('clear-dialog').addEventListener('close', () => {
  if ($('clear-dialog').returnValue !== 'clear') {
    renderReview();
    message('review-feedback', '已取消，保留原覆核紀錄。');
    return;
  }
  if (resetNote) {
    saveReview('pending', resetNote);
    return;
  }
  try {
    assertReviewIsCurrent();
    localStorage.removeItem(reviewKey(batch, activeCase.key));
    renderReview();
    renderQueue();
    message('review-feedback', '已清除覆核註記。', 'success');
  } catch (error) {
    message('review-feedback', `清除失敗。 ${error.message}`, 'error');
  }
});

$('rapid-definition').textContent = `入帳至少 ${formatAmount(RAPID_RULE.minimumCents)} 模擬 TWD，接著在 ${RAPID_RULE.seconds / 60} 分鐘內單筆轉出該筆的 ${RAPID_RULE.minPercent}% 至 100%。轉出須晚於入帳，可跨窗，以轉出時間入列。按時間依序配對最近的符合入帳，每筆入帳只配一次。`;
$('fan-definition').textContent = `同一收款帳戶在一個固定 ${RULE.minutes} 分鐘窗內收到至少 ${FAN_IN_RULE.minimumPayers} 個不同付款帳戶的款項。同一帳戶多次付款只算一次。`;
$('history-definition').textContent = `先看同一付款帳戶在交易日前 ${HISTORY.lookback} 個完整日曆日的紀錄。至少 ${HISTORY.samples} 筆付款且分布於 ${HISTORY.days} 個以上日期，才檢查以下兩條。當天與未來交易都不計入平均。`;
$('deviation-definition').textContent = `單筆付款達該帳戶歷史平均的 ${DEVIATION_RULE.factor} 倍即入列。金額以分計算，所需門檻向上取整至分。`;
$('new-payee-definition').textContent = `金額達 ${formatAmount(NEW_PAYEE_RULE.minimumCents)} 模擬 TWD，且是本檔中首次向此收款帳戶付款。需要 recipient_id，排除收付款帳戶相同的交易。同秒依交易編號排序。僅能判斷本檔的往來紀錄。`;
$('rule-version').textContent = `v${RULE.version}`;
$('amount-threshold').textContent = formatAmount(AMOUNT_RULE.thresholdCents);
$('watchlist-accounts').textContent = WATCH_RULE.accounts.join('、');
$('watchlist-version').textContent = WATCH_RULE.listVersion;
route();
const params = new URLSearchParams(location.search);
const requested = params.get('batch');
if (params.get('mode') === 'density') $('rule-set').value = 'density';
importBatch({ sample: requested && Object.hasOwn(samples, requested) ? requested : 'fixture' });
