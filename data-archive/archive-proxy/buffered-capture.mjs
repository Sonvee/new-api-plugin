import { writeFile } from 'node:fs/promises';

const BLOCK_BYTES = 16 * 1024;
const BODY_BYTES = 1024 * 1024;
const TOTAL_BYTES = 64 * 1024 * 1024;
let reservedBytes = 0;

/**
 * 暂存请求和响应的连续原始字节前缀。每侧最多 1 MiB，所有归档合用 64 MiB。
 * 调用方必须在结果判定或写盘后调用 release，归还占用的块。
 */
export function createBufferedCapture() {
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
    async write(archive) {
      for (const [side, body] of Object.entries(bodies)) {
        if (body.truncated) {
          archive.meta[`${side}_truncated`] = true;
          archive.meta[`${side}_complete`] = false;
        }
        // 最后一块可能没有写满，只写入已采集的字节。
        const chunks = body.blocks.map((block, index) => block.subarray(0, body.bytes - index * BLOCK_BYTES));
        try {
          await writeFile(archive[`${side}Path`], chunks, { flag: 'wx', mode: 0o600 });
        } catch (error) {
          archive.meta[`${side}_archive_error`] = error.code ?? error.name;
          archive.meta[`${side}_complete`] = false;
          console.error(`Archive ${side} body failed`, archive.meta.request_id, archive.meta[`${side}_archive_error`]);
        }
      }
    },
    release() {
      for (const body of Object.values(bodies)) {
        reservedBytes -= body.blocks.length * BLOCK_BYTES;
        body.blocks.length = 0;
      }
    },
  };
}
