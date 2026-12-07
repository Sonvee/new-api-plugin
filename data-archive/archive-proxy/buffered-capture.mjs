import { mkdir, mkdtemp, rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';

import { openArchive, recordBodyError } from './archive.mjs';
import { createPartWriter, PART_BYTES } from './body-parts.mjs';

const BLOCK_BYTES = 16 * 1024;
const TOTAL_BYTES = 64 * 1024 * 1024;
const EMPTY = Buffer.alloc(0);
let reservedBytes = 0;

function releaseBlocks(body) {
  reservedBytes -= body.blocks.length * BLOCK_BYTES;
  body.blocks.length = 0;
}

async function writeBlocks(writer, body) {
  if (!body.blocks.length) await writer.append(EMPTY);
  for (const [index, block] of body.blocks.entries()) {
    await writer.append(block.subarray(0, body.bytes - index * BLOCK_BYTES));
  }
}

/**
 * 小正文留在内存中等待归档决定。单侧超过 1 MiB 或共享内存不足时，
 * 将该侧的连续字节写入临时分片。调用方在所有路径上都必须释放暂存资源。
 * @param {string} root 归档根目录，临时分片与正式归档位于同一文件系统。
 * @param {ReturnType<typeof import('./archive.mjs').createArchive>} archive 当前归档。
 */
export function createBufferedCapture(root, archive) {
  const bodies = {
    request: { blocks: [], bytes: 0 },
    response: { blocks: [], bytes: 0 },
  };
  let pending;
  let stagingDirectory;

  async function createStagingDirectory() {
    await mkdir(root, { recursive: true, mode: 0o700 });
    stagingDirectory = await mkdtemp(join(root, '.pending-'));
    return stagingDirectory;
  }

  return {
    async append(side, chunk) {
      const body = bodies[side];
      if (archive.meta[`${side}_archive_error`]) return;

      try {
        let offset = 0;
        if (!body.writer) {
          while (offset < chunk.length && body.bytes < PART_BYTES) {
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
          if (offset === chunk.length) return;

          pending ??= createStagingDirectory();
          body.writer = createPartWriter(await pending, `${side}.body`);
          await writeBlocks(body.writer, body);
          releaseBlocks(body);
        }
        await body.writer.append(chunk.subarray(offset));
      } catch (error) {
        recordBodyError(archive, side, error);
      }
    },

    async publish() {
      if (!stagingDirectory) await openArchive(archive);
      for (const [side, body] of Object.entries(bodies)) {
        const writer = body.writer ?? createPartWriter(stagingDirectory ?? archive.directory, `${side}.body`);
        if (!body.writer?.files.length) {
          body.writer = writer;
          await writeBlocks(writer, body).catch(error => recordBodyError(archive, side, error));
        }
        releaseBlocks(body);
        await writer.close().catch(error => recordBodyError(archive, side, error));
        archive.meta[`${side}_body_parts`] = writer.parts;
      }
      if (stagingDirectory) {
        await openArchive(archive, stagingDirectory);
        stagingDirectory = undefined;
      }
    },

    async release() {
      for (const [side, body] of Object.entries(bodies)) {
        releaseBlocks(body);
        await body.writer?.close().catch(error => recordBodyError(archive, side, error));
        if (!stagingDirectory) continue;
        for (const file of body.writer?.files ?? []) {
          await unlink(join(stagingDirectory, file)).catch(error => recordBodyError(archive, side, error));
        }
      }
      if (stagingDirectory) {
        await rmdir(stagingDirectory);
        stagingDirectory = undefined;
      }
    },
  };
}
