function partName(name, index) {
  return `${name}.part-${String(index).padStart(6, '0')}`;
}

/**
 * 获取正文文件名，兼容旧归档的分片，并约束元数据只能指向当前正文。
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
