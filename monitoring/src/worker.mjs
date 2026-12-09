import { processBatch } from './monitoring.mjs';

self.addEventListener('message', async ({ data: bytes }) => {
  self.postMessage(await processBatch(bytes));
});
