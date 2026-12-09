import { RULE, STATUSES, filterCases, formatAmount, exportCases, processBatch } from './monitoring.mjs';

const $ = id => document.getElementById(id);
const formatCount = new Intl.NumberFormat('zh-TW').format;
const formatSaved = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Taipei', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});
const samples = {
  fixture: { title: '測試交易', path: '../fincloud_data/04_monitoring/fixtures/transactions.csv' },
  formal: { title: '正式合成交易', path: '../fincloud_data/04_monitoring/raw/transactions.csv' },
};

const isOffline = Boolean($('embedded-fixture'));

let batch = null;
let page = 1;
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
  return `fincloud.review.v1.${currentBatch.runId}.${RULE.version}.${caseKey}`;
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
    query: $('filter-query').value, startDate: $('filter-start').value,
    endDate: $('filter-end').value, status: $('filter-status').value,
  };
}

function renderOverview() {
  $('batch-title').textContent = batch ? `${batch.title} · ${batch.sha256.slice(0, 10)}` : '尚未匯入';
  $('batch-time').textContent = batch?.firstTime ? `${batch.firstTime} 至 ${batch.lastTime}` : '—';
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
  const rule = element('td');
  rule.append(element('span', RULE.id, 'rule-code'));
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
    batch ? '目前批次已完成計算，沒有交易時間窗達到觸發門檻。' :
    lastImportFailed ? '請查看錯誤訊息，再匯入交易 CSV。' : '匯入交易 CSV 後可查看計算結果。';
  $('results-label').textContent = invalidDates ? '日期範圍無效' : !batch ? '尚無批次' :
    filtered.length ? `顯示第 ${formatCount(from + 1)}–${formatCount(to)} 件，共 ${formatCount(filtered.length)} 件` : '共 0 件';
  $('page-number').textContent = `${formatCount(page)} / ${formatCount(pageCount)}`;
  $('page-prev').disabled = page <= 1;
  $('page-next').disabled = page >= pageCount;
  $('export').disabled = !batch || Boolean(invalidDates);
}

function workerResult(bytes) {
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
      worker.postMessage(bytes, [bytes]);
    } catch (error) {
      worker?.terminate();
      reject(new Error(`無法啟動批次計算。 ${error.message}`));
    }
  });
}

function setImportBusy(value) {
  busy = value;
  $('open-import').disabled = value;
  for (const action of document.querySelectorAll('[data-import-action], #transaction-file')) action.disabled = value;
}

async function importBatch({ sample, file } = {}) {
  if (busy) return;
  const source = samples[sample];
  const started = performance.now();
  setImportBusy(true);
  lastImportFailed = false;
  message('batch-feedback', batch ? '正在驗證新批次，目前批次仍可使用。' : '正在載入並驗證交易資料。');
  message('import-feedback', '正在載入並驗證交易資料。');
  renderQueue();
  try {
    let bytes;
    if (file) {
      bytes = await file.arrayBuffer();
    } else if ($('embedded-' + sample)) {
      const encoded = $('embedded-' + sample).textContent.trim();
      const compressed = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes = await new Response(stream).arrayBuffer();
    } else {
      const response = await fetch(source.path);
      if (!response.ok) throw new Error(`無法讀取交易檔案（HTTP ${response.status}）。`);
      bytes = await response.arrayBuffer();
    }
    const loadedMs = performance.now() - started;
    const { result, sha256, calculationMs, error, phase } = await (isOffline ? processBatch(bytes) : workerResult(bytes));
    if (error) {
      const label = phase === 'calculation' ? '批次建立失敗' : 'CSV 驗證失敗';
      throw new Error(`${label}。 ${error}`);
    }
    const nextBatch = {
      ...result, sha256, calculationMs, loadedMs, runId: 'local-' + sha256,
      filename: file?.name ?? 'transactions.csv',
      title: source?.title ?? file.name,
      source: source?.path ?? '自選交易 CSV',
    };
    if ($('detail-dialog').open) $('detail-dialog').close();
    batch = nextBatch;
    page = 1;
    $('filters').reset();
    renderOverview();
    renderQueue();
    batch.elapsedMs = performance.now() - started;
    message('batch-feedback', '');
    message('import-feedback', '');
    $('upload-form').reset();
    if ($('import-dialog').open) $('import-dialog').close();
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
    ['規則版本', `${RULE.id} · v${RULE.version}`],
    ['檔案讀取', `${batch.loadedMs.toFixed(1)} ms`],
    ['驗證及規則計算', `${batch.calculationMs.toFixed(1)} ms`],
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
  $('detail-title').textContent = `付款帳戶 ${item.account}`;
  $('detail-window').textContent = `${item.start} 至 ${item.end}（Asia/Taipei）`;
  $('detail-reason').textContent = `同一付款帳戶在此固定 10 分鐘時間窗內共有 ${formatCount(item.count)} 筆交易，達到至少 ${RULE.threshold} 筆的門檻。時間窗含起點、排除終點。`;
  definitions('detail-meta', [
    ['規則及版本', `${RULE.id} · v${RULE.version}`],
    ['資料批次', `${batch.title} · ${batch.runId}`],
    ['時間窗總額', `${formatAmount(item.totalCents)} 模擬 TWD`],
  ]);
  $('detail-txn-count').textContent = formatCount(item.count) + ' 筆';
  $('detail-transactions').replaceChildren();
  const transactions = document.createDocumentFragment();
  for (const transaction of item.transactions) {
    const row = element('tr');
    row.append(element('td', transaction.id, 'account'), element('td', transaction.time, 'txn-time'),
      element('td', transaction.channel), element('td', formatAmount(transaction.cents), 'number'));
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
  link.download = `fincloud-cases-${batch.sha256.slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
});
$('open-import').addEventListener('click', () => {
  message('import-feedback', '');
  $('import-dialog').showModal();
});
$('upload-form').addEventListener('submit', event => {
  event.preventDefault();
  const [file] = $('transaction-file').files;
  if (file) importBatch({ file });
});
$('load-fixture').addEventListener('click', () => importBatch({ sample: 'fixture' }));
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
});
$('clear-review').addEventListener('click', () => {
  $('clear-dialog').returnValue = '';
  $('clear-dialog').showModal();
});
$('clear-dialog').addEventListener('close', () => {
  if ($('clear-dialog').returnValue !== 'clear') return;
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

$('rule-version').textContent = `v${RULE.version}`;
route();
importBatch({ sample: 'fixture' });
