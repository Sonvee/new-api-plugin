import { randomUUID } from 'node:crypto';
import { open, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const PART_BYTES = 1024 * 1024;

function partName(name, index) {
  return `${name}.part-${String(index).padStart(6, '0')}`;
}

/**
 * 在调用方拥有的目录中逐块写入正文。仅当正文超过 1 MiB 时才使用编号文件。
 * @param {string} directory 归档目录或待筛选的暂存目录。
 * @param {string} name 正文文件名。
 */
export function createPartWriter(directory, name) {
  const files = [];
  let handle;
  let bytes = 0;

  async function start(filename) {
    handle = await open(join(directory, filename), 'wx', 0o600);
    files.push(filename);
    bytes = 0;
  }

  async function close() {
    const current = handle;
    handle = undefined;
    await current?.close();
  }

  return {
    files,
    get parts() {
      return files.length && files[0] !== name ? files : undefined;
    },
    async append(chunk) {
      if (!files.length) await start(name);
      let offset = 0;
      while (offset < chunk.length) {
        if (bytes === PART_BYTES) {
          await close();
          if (files[0] === name) {
            const first = partName(name, 1);
            await rename(join(directory, name), join(directory, first));
            files[0] = first;
          }
          await start(partName(name, files.length + 1));
        }
        const length = Math.min(PART_BYTES - bytes, chunk.length - offset);
        await handle.writeFile(chunk.subarray(offset, offset + length));
        offset += length;
        bytes += length;
      }
    },
    close,
  };
}

/**
 * 获取按字节顺序排列的文件名，兼容未分片归档，并约束元数据只能指向当前正文。
 * @param {Record<string, unknown>} meta 归档元数据。
 * @param {'request' | 'response'} side 正文方向。
 * @param {'body' | 'json'} [extension] 要读取的正文格式。
 * @returns {string[]} 正文文件名。
 */
export function bodyFiles(meta, side, extension = 'body') {
  const name = `${side}.${extension}`;
  const key = `${side}_${extension}_parts`;
  const parts = meta[key];
  if (parts === undefined) return [name];
  if (!Array.isArray(parts) || !parts.length || parts.some((file, index) => file !== partName(name, index + 1))) {
    throw new Error(`Invalid ${key}`);
  }
  return parts;
}

/**
 * 生成完整的可读文件或有序分片。所有文件写入后才替换目标文件。
 * 分片串联后的字节构成一份 JSON。
 * @param {string} directory 归档目录。
 * @param {string} name 可读正文文件名。
 * @param {Buffer} content 序列化后的 UTF-8 正文。
 * @returns {Promise<string[] | undefined>} 已发布的分片名，单文件时省略。
 */
export async function writeReadableParts(directory, name, content) {
  const suffix = `.${randomUUID()}.tmp`;
  const parts = [];
  const count = Math.ceil(content.length / PART_BYTES);
  try {
    for (let index = 0; index < count; index += 1) {
      const file = count === 1 ? name : partName(name, index + 1);
      parts.push(file);
      await writeFile(join(directory, file + suffix), content.subarray(index * PART_BYTES, (index + 1) * PART_BYTES), {
        flag: 'wx', mode: 0o600,
      });
    }
    for (const file of parts) await rename(join(directory, file + suffix), join(directory, file));
  } finally {
    await Promise.all(parts.map(file => unlink(join(directory, file + suffix)).catch(() => {})));
  }
  return count > 1 ? parts : undefined;
}
