import { zipSync, unzipSync, zlibSync, unzlibSync, strToU8, strFromU8 } from 'fflate';

export const DATA_FILE_EXT = '.jinji';
export const LEGACY_JSON_EXT = '.json';
export const DATA_FILE_ACCEPT = '.jinji,.json';
export const ZIP_INNER_JSON_NAME = 'data.json';
export const STORAGE_COMPRESSED_PREFIX = 'JINJI_Z1:';
export const SNAPSHOT_ENCODING_DEFLATE = 'zlib-v1';
export const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;

const BASE64_CHUNK_SIZE = 0x8000;

export const stripDataFileExt = (fileName) => {
  return String(fileName || '').replace(/\.(jinji|json)$/i, '');
};

export const isSupportedDataFileName = (fileName) => {
  return /\.(jinji|json)$/i.test(String(fileName || ''));
};

export const formatByteSize = (bytes) => {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const bytesToBase64 = (bytes) => {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK_SIZE) {
    chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + BASE64_CHUNK_SIZE)));
  }
  return btoa(chunks.join(''));
};

const base64ToBytes = (base64) => {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

export const isZipBytes = (bytes) => {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05 || bytes[2] === 0x07)
  );
};

export const encodeDataToZip = (data) => {
  const jsonBytes = strToU8(JSON.stringify(data));
  return zipSync({ [ZIP_INNER_JSON_NAME]: [jsonBytes, { level: 6 }] });
};

export const decodeDataFromBytes = (bytes) => {
  const dataBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let parsed;

  if (isZipBytes(dataBytes)) {
    const entries = unzipSync(dataBytes, {
      filter(entry) {
        const name = entry.name || '';
        if (name.startsWith('__MACOSX/') || !/\.json$/i.test(name)) {
          return false;
        }
        if (typeof entry.originalSize === 'number' && entry.originalSize > MAX_UNCOMPRESSED_BYTES) {
          throw new Error('圧縮ファイル内のデータサイズが上限を超えています。');
        }
        return true;
      }
    });

    const entryKeys = Object.keys(entries);
    const jsonBytes = entries[ZIP_INNER_JSON_NAME] || (entryKeys.length > 0 ? entries[entryKeys[0]] : null);
    if (!jsonBytes) {
      throw new Error('圧縮ファイル内にデータ(JSON)が見つかりませんでした。');
    }
    if (jsonBytes.byteLength > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('圧縮ファイル内のデータサイズが上限を超えています。');
    }
    parsed = JSON.parse(strFromU8(jsonBytes).replace(/^\uFEFF/, ''));
  } else {
    if (dataBytes.byteLength > MAX_UNCOMPRESSED_BYTES) {
      throw new Error('ファイルサイズが上限を超えています。');
    }
    parsed = JSON.parse(strFromU8(dataBytes).replace(/^\uFEFF/, ''));
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('無効なデータ形式です。');
  }
  return parsed;
};

export const decodeDataFromFile = async (file) => {
  const buffer = await file.arrayBuffer();
  return decodeDataFromBytes(new Uint8Array(buffer));
};

export const encodeForLocalStorage = (data) => {
  const compressed = zlibSync(strToU8(JSON.stringify(data)), { level: 6 });
  return STORAGE_COMPRESSED_PREFIX + bytesToBase64(compressed);
};

export const decodeFromLocalStorage = (raw) => {
  if (!raw || typeof raw !== 'string') return null;
  if (raw.startsWith(STORAGE_COMPRESSED_PREFIX)) {
    const bytes = base64ToBytes(raw.slice(STORAGE_COMPRESSED_PREFIX.length));
    return JSON.parse(strFromU8(unzlibSync(bytes)));
  }
  return JSON.parse(raw);
};

export const compressDataToBytes = (data) => {
  return zlibSync(strToU8(JSON.stringify(data)), { level: 6 });
};

export const decompressDataFromBytes = (input) => {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return JSON.parse(strFromU8(unzlibSync(bytes)));
};
