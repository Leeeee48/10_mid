import { processBatch } from './monitoring.mjs';
import { composeTransfers } from './transfer-source.mjs';

self.addEventListener('message', async ({ data: { bytes, ruleSet, sources } }) => {
  try {
    const data = sources ? await composeTransfers(bytes, ...sources) : bytes;
    self.postMessage(await processBatch(data, ruleSet));
  } catch (error) {
    self.postMessage({ error: error.message, phase: 'calculation' });
  }
});
