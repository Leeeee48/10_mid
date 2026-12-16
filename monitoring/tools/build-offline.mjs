import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { composeTransfers } from '../src/transfer-source.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const asScript = source => source.replace(/^import .*;\n/gm, '').replace(/^export /gm, '');
const [layout, styles, core, app, fixture, multiFixture, formal] = await Promise.all([
  read('index.html'), read('src/styles.css'), read('src/monitoring.mjs'), read('src/app.mjs'),
  read('../fincloud_data/04_monitoring/fixtures/transactions.csv'), read('tests/multi-rule-transactions.csv'),
  read('../fincloud_data/04_monitoring/raw/transactions.csv'),
]);
const transfers = await composeTransfers(Buffer.from(formal),
  Buffer.from(await read('../fincloud_data/04_monitoring/source/amlsim_output/tx_log.csv')),
  Buffer.from(await read('../fincloud_data/04_monitoring/SHA256SUMS.csv')));
const embedded = (name, csv) => {
  const compressed = gzipSync(csv).toString('base64');
  return `<script type="application/octet-stream" id="embedded-${name}">${compressed}</script>`;
};
const launch = [
  embedded('fixture', fixture),
  embedded('multi-fixture', multiFixture),
  embedded('formal', formal),
  embedded('history-fixture', await read('tests/history-transactions.csv')),
  embedded('flow-fixture', await read('tests/flow-transactions.csv')),
  embedded('transfers', Buffer.from(transfers)),
  `<script type="module">\n${asScript(core)}\n${asScript(app)}</script>`,
].join('\n');
const offline = layout
  .replace('  <link rel="stylesheet" href="./src/styles.css">', () => `  <style>\n${styles}</style>`)
  .replace('  <script type="module" src="./src/app.mjs"></script>\n', '')
  .replace('</body>', () => launch + '\n</body>');
const destination = new URL('FinCloud.html', root);
await writeFile(destination, offline);
console.log('已產生 FinCloud.html');
