#!/usr/bin/env node
/**
 * Warehouse Plugins — Windows PE (CodeView/RSDS) <-> PDB (MSF 7.0 Stream 1) Identity Verifier
 *
 * Strictly verifies that a Windows PE binary (DLL / VST3 / EXE) and a companion
 * Microsoft PDB file belong to the exact same link by comparing:
 *   1. PE IMAGE_DEBUG_TYPE_CODEVIEW ("RSDS") 16-byte GUID vs PDB Stream 1 GUID
 *   2. PE CodeView RSDS Age vs PDB Stream 1 Age
 *
 * Never relies on filename, size, or timestamps.
 *
 * Usage:
 *   node scripts/verify_pe_pdb_match.mjs --pe <path/to/HYDRA.vst3> --pdb <path/to/HYDRA.pdb> [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MSF70_MAGIC = Buffer.from('Microsoft C/C++ MSF 7.00\r\n\x1aDS\0\0\0', 'latin1');

function formatMsGuid(buf, offset) {
  if (offset + 16 > buf.length) {
    throw new Error('Truncated GUID buffer');
  }
  const d1 = buf.readUInt32LE(offset).toString(16).padStart(8, '0');
  const d2 = buf.readUInt16LE(offset + 4).toString(16).padStart(4, '0');
  const d3 = buf.readUInt16LE(offset + 6).toString(16).padStart(4, '0');
  const d4 = buf.subarray(offset + 8, offset + 10).toString('hex');
  const d5 = buf.subarray(offset + 10, offset + 16).toString('hex');
  return `${d1}-${d2}-${d3}-${d4}-${d5}`.toUpperCase();
}

export function extractPeCodeViewRsds(peBuffer) {
  if (peBuffer.length < 0x40 || peBuffer.readUInt16LE(0) !== 0x5a4d) {
    throw new Error('Input PE binary does not start with valid MZ DOS header');
  }
  const peOffset = peBuffer.readUInt32LE(0x3c);
  if (peOffset + 24 > peBuffer.length || peBuffer.toString('ascii', peOffset, peOffset + 4) !== 'PE\0\0') {
    throw new Error('Input PE binary does not contain valid PE\\0\\0 signature');
  }

  const coffOffset = peOffset + 4;
  const numSections = peBuffer.readUInt16LE(coffOffset + 2);
  const optHeaderSize = peBuffer.readUInt16LE(coffOffset + 16);
  const optOffset = coffOffset + 20;
  if (optOffset + optHeaderSize > peBuffer.length || optHeaderSize < 96) {
    throw new Error('PE Optional Header is truncated');
  }

  const magic = peBuffer.readUInt16LE(optOffset);
  let dataDirOffset;
  let numRvaAndSizes;
  if (magic === 0x20b) {
    // PE32+
    numRvaAndSizes = peBuffer.readUInt32LE(optOffset + 108);
    dataDirOffset = optOffset + 112;
  } else if (magic === 0x10b) {
    // PE32
    numRvaAndSizes = peBuffer.readUInt32LE(optOffset + 92);
    dataDirOffset = optOffset + 96;
  } else {
    throw new Error(`Unsupported PE Optional Header magic: 0x${magic.toString(16)}`);
  }

  if (numRvaAndSizes <= 6) {
    return null;
  }
  const debugDirRva = peBuffer.readUInt32LE(dataDirOffset + 6 * 8);
  const debugDirSize = peBuffer.readUInt32LE(dataDirOffset + 6 * 8 + 4);
  if (debugDirRva === 0 || debugDirSize === 0) {
    return null;
  }

  // Parse section table to map RVAs to file offsets
  const sections = [];
  const secTableOffset = optOffset + optHeaderSize;
  for (let i = 0; i < numSections; i++) {
    const off = secTableOffset + i * 40;
    if (off + 40 > peBuffer.length) {
      throw new Error('PE Section Table is truncated');
    }
    const virtualSize = peBuffer.readUInt32LE(off + 8);
    const virtualAddress = peBuffer.readUInt32LE(off + 12);
    const sizeOfRawData = peBuffer.readUInt32LE(off + 16);
    const pointerToRawData = peBuffer.readUInt32LE(off + 20);
    sections.push({ virtualSize, virtualAddress, sizeOfRawData, pointerToRawData });
  }

  const rvaToOffset = (rva) => {
    for (const s of sections) {
      const span = Math.max(s.virtualSize, s.sizeOfRawData);
      if (rva >= s.virtualAddress && rva < s.virtualAddress + span) {
        return s.pointerToRawData + (rva - s.virtualAddress);
      }
    }
    return -1;
  };

  const debugFileOff = rvaToOffset(debugDirRva);
  if (debugFileOff < 0 || debugFileOff + debugDirSize > peBuffer.length) {
    throw new Error('PE Debug Directory RVA cannot be mapped to valid file range');
  }

  const entryCount = Math.floor(debugDirSize / 28);
  for (let i = 0; i < entryCount; i++) {
    const eOff = debugFileOff + i * 28;
    const type = peBuffer.readUInt32LE(eOff + 12);
    const sizeOfData = peBuffer.readUInt32LE(eOff + 16);
    const pointerToRawData = peBuffer.readUInt32LE(eOff + 24);
    if (type !== 2) continue; // IMAGE_DEBUG_TYPE_CODEVIEW = 2
    if (sizeOfData < 24 || pointerToRawData === 0 || pointerToRawData + sizeOfData > peBuffer.length) {
      throw new Error('PE CodeView debug record is truncated or invalid');
    }
    const sig = peBuffer.toString('ascii', pointerToRawData, pointerToRawData + 4);
    if (sig !== 'RSDS') {
      continue;
    }
    const guid = formatMsGuid(peBuffer, pointerToRawData + 4);
    const age = peBuffer.readUInt32LE(pointerToRawData + 20);
    const nameEnd = peBuffer.indexOf(0, pointerToRawData + 24);
    const pdbName =
      nameEnd >= pointerToRawData + 24 && nameEnd < pointerToRawData + sizeOfData
        ? peBuffer.toString('utf8', pointerToRawData + 24, nameEnd)
        : peBuffer.toString('utf8', pointerToRawData + 24, pointerToRawData + sizeOfData).replace(/\0+$/, '');
    return { signature: sig, guid, age, pdbName };
  }

  return null;
}

export function extractPdbInfo(pdbBuffer) {
  if (pdbBuffer.length < 56 || !pdbBuffer.subarray(0, 32).equals(MSF70_MAGIC)) {
    throw new Error('Input PDB file does not have a valid MSF 7.00 header');
  }

  const blockSize = pdbBuffer.readUInt32LE(32);
  const numBlocks = pdbBuffer.readUInt32LE(40);
  const numDirBytes = pdbBuffer.readUInt32LE(44);
  const blockMapAddr = pdbBuffer.readUInt32LE(52);

  if (blockSize < 512 || (blockSize & (blockSize - 1)) !== 0) {
    throw new Error(`Invalid PDB MSF block size: ${blockSize}`);
  }
  if (numDirBytes < 8 || blockMapAddr >= numBlocks) {
    throw new Error('Invalid PDB MSF SuperBlock metadata');
  }

  const readBlock = (blockIdx) => {
    const start = blockIdx * blockSize;
    const end = start + blockSize;
    if (start < 0 || end > pdbBuffer.length) {
      throw new Error(`PDB block ${blockIdx} out of file bounds`);
    }
    return pdbBuffer.subarray(start, end);
  };

  const numDirBlocks = Math.ceil(numDirBytes / blockSize);
  const blockMapBuf = readBlock(blockMapAddr);
  if (numDirBlocks * 4 > blockMapBuf.length) {
    throw new Error('PDB Stream Directory block map exceeds single block');
  }

  const dirChunks = [];
  for (let i = 0; i < numDirBlocks; i++) {
    const bIdx = blockMapBuf.readUInt32LE(i * 4);
    dirChunks.push(readBlock(bIdx));
  }
  const dirBuf = Buffer.concat(dirChunks).subarray(0, numDirBytes);
  if (dirBuf.length < 4) {
    throw new Error('PDB Stream Directory is truncated');
  }

  const numStreams = dirBuf.readUInt32LE(0);
  if (numStreams < 2 || 4 + numStreams * 4 > dirBuf.length) {
    throw new Error(`PDB Stream Directory missing Stream 1 (numStreams=${numStreams})`);
  }

  const streamSizes = [];
  for (let s = 0; s < numStreams; s++) {
    streamSizes.push(dirBuf.readUInt32LE(4 + s * 4));
  }

  // Locate Stream 1 block indices (skip Stream 0 blocks)
  let cursor = 4 + numStreams * 4;
  const stream0Size = streamSizes[0];
  const stream0Blocks = stream0Size === 0xffffffff ? 0 : Math.ceil(stream0Size / blockSize);
  cursor += stream0Blocks * 4;

  const stream1Size = streamSizes[1];
  if (stream1Size === 0xffffffff || stream1Size < 28) {
    throw new Error(`PDB Stream 1 (PDB Info Stream) is missing or too small (${stream1Size} bytes)`);
  }
  const stream1Blocks = Math.ceil(stream1Size / blockSize);
  if (cursor + stream1Blocks * 4 > dirBuf.length) {
    throw new Error('PDB Stream 1 block list is truncated');
  }

  const s1Chunks = [];
  for (let i = 0; i < stream1Blocks; i++) {
    const bIdx = dirBuf.readUInt32LE(cursor + i * 4);
    s1Chunks.push(readBlock(bIdx));
  }
  const stream1 = Buffer.concat(s1Chunks).subarray(0, stream1Size);

  const version = stream1.readUInt32LE(0);
  const signature = stream1.readUInt32LE(4);
  const age = stream1.readUInt32LE(8);
  const guid = formatMsGuid(stream1, 12);
  return { version, signature, age, guid };
}

export function verifyPePdbPair(pePath, pdbPath) {
  const peBuf = fs.readFileSync(pePath);
  const pdbBuf = fs.readFileSync(pdbPath);
  const peInfo = extractPeCodeViewRsds(peBuf);
  const pdbInfo = extractPdbInfo(pdbBuf);

  if (!peInfo) {
    return {
      match: false,
      reason: 'PE binary does not contain a CodeView/RSDS debug record (built without debug symbols)',
      pe: null,
      pdb: pdbInfo,
    };
  }
  if (peInfo.guid !== pdbInfo.guid) {
    return {
      match: false,
      reason: `GUID mismatch: PE RSDS GUID ${peInfo.guid} != PDB GUID ${pdbInfo.guid}`,
      pe: peInfo,
      pdb: pdbInfo,
    };
  }
  if (peInfo.age !== pdbInfo.age) {
    return {
      match: false,
      reason: `Age mismatch: PE RSDS Age ${peInfo.age} != PDB Age ${pdbInfo.age}`,
      pe: peInfo,
      pdb: pdbInfo,
    };
  }
  return {
    match: true,
    reason: 'PE CodeView/RSDS GUID and Age exactly match PDB Stream 1',
    pe: peInfo,
    pdb: pdbInfo,
  };
}

function parseArgs(argv) {
  const opts = { json: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--pe' || a === '--pdb') {
      if (i + 1 >= argv.length || argv[i + 1].startsWith('--')) {
        throw new Error(`Option ${a} requires a file path`);
      }
      opts[a.slice(2)] = argv[++i];
    } else if (a === '--json') {
      opts.json = true;
    } else if (a === '-h' || a === '--help') {
      opts.help = true;
    } else {
      throw new Error(`Unknown option: ${a}`);
    }
  }
  return opts;
}

const isDirectRun = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
if (isDirectRun) {
  try {
    const opts = parseArgs(process.argv);
    if (opts.help || !opts.pe || !opts.pdb) {
      console.error('Usage: node scripts/verify_pe_pdb_match.mjs --pe <binary> --pdb <symbols.pdb> [--json]');
      process.exit(opts.help ? 0 : 2);
    }
    if (!fs.existsSync(opts.pe)) {
      throw new Error(`PE binary not found: ${opts.pe}`);
    }
    if (!fs.existsSync(opts.pdb)) {
      throw new Error(`PDB file not found: ${opts.pdb}`);
    }
    const res = verifyPePdbPair(opts.pe, opts.pdb);
    if (opts.json) {
      console.log(JSON.stringify(res, null, 2));
    } else if (res.match) {
      console.log(
        `[verify_pe_pdb_match] PASS: GUID=${res.pe.guid}, Age=${res.pe.age} (${path.basename(opts.pe)} <-> ${path.basename(opts.pdb)})`
      );
    } else {
      console.error(`[verify_pe_pdb_match] FAIL: ${res.reason}`);
    }
    process.exit(res.match ? 0 : 1);
  } catch (err) {
    console.error(`[verify_pe_pdb_match] ERROR: ${err.message}`);
    process.exit(1);
  }
}
