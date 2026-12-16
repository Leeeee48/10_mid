import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { processBatch, exportCases } from '../src/monitoring.mjs';

const script = fileURLToPath(new URL('../tools/verify_batch.py', import.meta.url));

test('Python 比對工具能拒絕漏列、多列、重複、錯誤版本、批次及證據', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'fincloud-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const filename = join(dir, 'export.csv');
  const source = fileURLToPath(new URL('flow-transactions.csv', import.meta.url));
  const { result, sha256 } = await processBatch(readFileSync(source), 'multi');
  const batch = { ...result, runId: 'local-' + sha256 };
  const csv = exportCases(result.cases, batch, () => null);
  const subset = exportCases(result.cases.slice(1), batch, () => null);
  function verify(content, ...options) {
    writeFileSync(filename, content);
    const check = spawnSync('python3', [script, source, '--browser-export', filename, ...options], { encoding: 'utf8' });
    if (check.error) throw check.error;
    return { ok: check.status === 0, log: check.stdout + check.stderr };
  }
  assert.equal(verify(csv).ok, true);
  assert.equal(verify(subset, '--subset').ok, true);
  const duplicate = csv.split('\r\n')[1] + '\r\n';
  for (const [text, problem] of [
    [subset, 'Missing 1'], [csv + duplicate, 'duplicate rows 1'],
    [csv + duplicate.replace('DEMO-WATCH-01', 'OTHER'), 'extra 1'],
    [csv.replace('1.0.0', '2.0.0'), 'rule_version'],
    [csv.replace(sha256, 'wrong-batch'), 'run_id'],
    [csv.replace('FLOW-01', 'tampered'), 'trigger_details'],
    [csv.replace('"72000.00"', '"72000.01"'), 'total_amount'],
  ]) {
    const check = verify(text);
    assert.equal(check.ok, false, problem);
    assert.ok(check.log.includes(problem), check.log);
  }
  assert.equal(verify(csv, '--mode', 'density').ok, false);
});
