import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { openArchive, recordBodyError } from './archive.mjs';

const BLOCK_BYTES = 16 * 1024;
const BODY_BYTES = 1024 * 1024;
const TOTAL_BYTES = 64 * 1024 * 1024;
let reservedBytes = 0;

function releaseBlocks(body) {
  reservedBytes -= body.blocks.length * BLOCK_BYTES;
  body.blocks.length = 0;
}

/**
 * 在内存保留正文前缀，单侧最多 1 MiB，进程共用 64 MiB。
 * 筛选通过才写盘，调用方须在所有路径上释放内存。
 * @param {ReturnType<typeof import('./archive.mjs').createArchive>} archive 当前归档。
 */
export function createBufferedCapture(archive) {
  const bodies = {
    request: { blocks: [], bytes: 0, truncated: false },
    response: { blocks: [], bytes: 0, truncated: false },
  };

  return {
    append(side, chunk) {
      const body = bodies[side];
      if (body.truncated) return;

      let offset = 0;
      while (offset < chunk.length && body.bytes < BODY_BYTES) {
        const blockOffset = body.bytes % BLOCK_BYTES;
        if (blockOffset === 0) {
          if (reservedBytes + BLOCK_BYTES > TOTAL_BYTES) break;
          body.blocks.push(Buffer.allocUnsafeSlow(BLOCK_BYTES));
          reservedBytes += BLOCK_BYTES;
        }
        const length = Math.min(BLOCK_BYTES - blockOffset, chunk.length - offset);
        chunk.copy(body.blocks.at(-1), blockOffset, offset, offset + length);
        body.bytes += length;
        offset += length;
      }
      body.truncated = offset < chunk.length;
    },

    async publish() {
      await openArchive(archive);
      for (const [side, body] of Object.entries(bodies)) {
        if (body.truncated) {
          archive.meta[`${side}_truncated`] = true;
          archive.meta[`${side}_complete`] = false;
        }
        const chunks = body.blocks.map((block, index) => block.subarray(0, body.bytes - index * BLOCK_BYTES));
        const target = join(archive.directory, `${side}.body`);
        try {
          await writeFile(target, chunks, { flag: 'wx', mode: 0o600 });
        } catch (error) {
          recordBodyError(archive, side, error);
        } finally {
          releaseBlocks(body);
        }
      }
    },

    release() {
      for (const body of Object.values(bodies)) releaseBlocks(body);
    },
  };
}
