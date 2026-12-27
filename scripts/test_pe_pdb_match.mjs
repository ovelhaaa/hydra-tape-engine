#!/usr/bin/env node
/**
 * Unit & regression tests for scripts/verify_pe_pdb_match.mjs.
 * Synthesizes authentic PE32+ (CodeView/RSDS) binaries and MSF 7.00 PDB files
 * in a disposable temp directory to test exact match, GUID mismatch, Age mismatch,
 * missing RSDS (residual PDB after non-debug rebuild), and corrupt PDB rejection.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyPePdbPair } from './verify_pe_pdb_match.mjs';

function guidBytesFromHex(hex32) {
  // Accept 32 hex chars in standard GUID order: D1(4)-D2(2)-D3(2)-D4(2)-D5(6)
  const clean = hex32.replace(/-/g, '');
  assert.equal(clean.length, 32);
  const out = Buffer.alloc(16);
  out.writeUInt32LE(parseInt(clean.slice(0, 8), 16), 0);
  out.writeUInt16LE(parseInt(clean.slice(8, 12), 16), 4);
  out.writeUInt16LE(parseInt(clean.slice(12, 16), 16), 6);
  Buffer.from(clean.slice(16, 32), 'hex').copy(out, 8);
  return out;
}

function buildSyntheticPe({ includeRsds = true, guidHex = '11223344-5566-7788-99AA-BBCCDDEEFF00', age = 1, pdbName = 'HYDRA.pdb' } = {}) {
  const buf = Buffer.alloc(0x1000, 0);
  // DOS header
  buf.write('MZ', 0, 'ascii');
  const peOff = 0x80;
  buf.writeUInt32LE(peOff, 0x3c);

  // PE signature + COFF header
  buf.write('PE\0\0', peOff, 'ascii');
  const coffOff = peOff + 4;
  buf.writeUInt16LE(0x8664, coffOff); // Machine AMD64
  buf.writeUInt16LE(1, coffOff + 2); // NumberOfSections = 1
  const optSize = 0xf0;
  buf.writeUInt16LE(optSize, coffOff + 16);

  // Optional header PE32+
  const optOff = coffOff + 20;
  buf.writeUInt16LE(0x20b, optOff);
  buf.writeUInt32LE(16, optOff + 108); // NumberOfRvaAndSizes

  // Section 0: .rdata at RVA 0x1000, raw offset 0x400, size 0x400
  const secOff = optOff + optSize;
  buf.write('.rdata\0\0', secOff, 'ascii');
  buf.writeUInt32LE(0x400, secOff + 8); // VirtualSize
  buf.writeUInt32LE(0x1000, secOff + 12); // VirtualAddress
  buf.writeUInt32LE(0x400, secOff + 16); // SizeOfRawData
  buf.writeUInt32LE(0x400, secOff + 20); // PointerToRawData

  if (includeRsds) {
    // Debug Directory (index 6) at RVA 0x1000 (file offset 0x400), size 28
    const ddOff = optOff + 112 + 6 * 8;
    buf.writeUInt32LE(0x1000, ddOff);
    buf.writeUInt32LE(28, ddOff + 4);

    // IMAGE_DEBUG_DIRECTORY at file offset 0x400 -> points to RSDS record at file offset 0x440
    const rsdsFileOff = 0x440;
    const pdbNameBuf = Buffer.from(pdbName + '\0', 'utf8');
    const rsdsSize = 4 + 16 + 4 + pdbNameBuf.length;

    buf.writeUInt32LE(2, 0x400 + 12); // IMAGE_DEBUG_TYPE_CODEVIEW
    buf.writeUInt32LE(rsdsSize, 0x400 + 16);
    buf.writeUInt32LE(0x1040, 0x400 + 20);
    buf.writeUInt32LE(rsdsFileOff, 0x400 + 24);

    buf.write('RSDS', rsdsFileOff, 'ascii');
    guidBytesFromHex(guidHex).copy(buf, rsdsFileOff + 4);
    buf.writeUInt32LE(age, rsdsFileOff + 20);
    pdbNameBuf.copy(buf, rsdsFileOff + 24);
  }
  return buf;
}

function buildSyntheticPdb({ guidHex = '11223344-5566-7788-99AA-BBCCDDEEFF00', age = 1 } = {}) {
  const blockSize = 4096;
  const numBlocks = 6;
  const buf = Buffer.alloc(blockSize * numBlocks, 0);

  // Block 0: SuperBlock
  Buffer.from('Microsoft C/C++ MSF 7.00\r\n\x1aDS\0\0\0', 'latin1').copy(buf, 0);
  buf.writeUInt32LE(blockSize, 32);
  buf.writeUInt32LE(1, 36); // FreeBlockMapBlock
  buf.writeUInt32LE(numBlocks, 40);
  buf.writeUInt32LE(20, 44); // NumDirectoryBytes: numStreams(4) + 2 sizes(8) + 0 blocks for s0 + 1 block for s1(4) = 16 -> 20
  buf.writeUInt32LE(0, 48);
  buf.writeUInt32LE(3, 52); // BlockMapAddr = block 3

  // Block 3: BlockMap -> points to Stream Directory at block 4
  buf.writeUInt32LE(4, 3 * blockSize);

  // Block 4: Stream Directory
  const dirOff = 4 * blockSize;
  buf.writeUInt32LE(2, dirOff); // NumStreams = 2
  buf.writeUInt32LE(0, dirOff + 4); // Stream 0 size = 0
  buf.writeUInt32LE(28, dirOff + 8); // Stream 1 size = 28
  buf.writeUInt32LE(5, dirOff + 12); // Stream 1 block index = 5

  // Block 5: Stream 1 (PDB Info Stream)
  const s1Off = 5 * blockSize;
  buf.writeUInt32LE(20000404, s1Off); // VC70
  buf.writeUInt32LE(0x67000001, s1Off + 4); // Signature/timestamp
  buf.writeUInt32LE(age, s1Off + 8); // Age
  guidBytesFromHex(guidHex).copy(buf, s1Off + 12); // GUID

  return buf;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydra-pe-pdb-test-'));
try {
  const peValid = path.join(tmpDir, 'HYDRA.vst3');
  const peNoDebug = path.join(tmpDir, 'HYDRA_nodebug.vst3');
  const pdbMatch = path.join(tmpDir, 'HYDRA_match.pdb');
  const pdbWrongGuid = path.join(tmpDir, 'HYDRA_wrong_guid.pdb');
  const pdbWrongAge = path.join(tmpDir, 'HYDRA_wrong_age.pdb');
  const pdbCorrupt = path.join(tmpDir, 'HYDRA_corrupt.pdb');

  fs.writeFileSync(peValid, buildSyntheticPe({ guidHex: 'A1B2C3D4-E5F6-4789-ABCD-0123456789EF', age: 2 }));
  fs.writeFileSync(peNoDebug, buildSyntheticPe({ includeRsds: false }));
  fs.writeFileSync(pdbMatch, buildSyntheticPdb({ guidHex: 'A1B2C3D4-E5F6-4789-ABCD-0123456789EF', age: 2 }));
  fs.writeFileSync(pdbWrongGuid, buildSyntheticPdb({ guidHex: 'FFFFFFFF-EEEE-DDDD-CCCC-BBBBBBBBBBBB', age: 2 }));
  fs.writeFileSync(pdbWrongAge, buildSyntheticPdb({ guidHex: 'A1B2C3D4-E5F6-4789-ABCD-0123456789EF', age: 3 }));
  fs.writeFileSync(pdbCorrupt, Buffer.from('not a pdb file'));

  // 1. Exact GUID + Age match
  const r1 = verifyPePdbPair(peValid, pdbMatch);
  assert.equal(r1.match, true, `Expected exact match, got: ${r1.reason}`);
  assert.equal(r1.pe.guid, 'A1B2C3D4-E5F6-4789-ABCD-0123456789EF');
  assert.equal(r1.pe.age, 2);

  // 2. Residual PDB with mismatched GUID
  const r2 = verifyPePdbPair(peValid, pdbWrongGuid);
  assert.equal(r2.match, false);
  assert.match(r2.reason, /GUID mismatch/);

  // 3. Residual PDB with mismatched Age
  const r3 = verifyPePdbPair(peValid, pdbWrongAge);
  assert.equal(r3.match, false);
  assert.match(r3.reason, /Age mismatch/);

  // 4. Non-debug PE binary paired with residual PDB from prior build
  const r4 = verifyPePdbPair(peNoDebug, pdbMatch);
  assert.equal(r4.match, false);
  assert.match(r4.reason, /does not contain a CodeView\/RSDS/);

  // 5. Corrupt PDB throws cleanly
  assert.throws(() => verifyPePdbPair(peValid, pdbCorrupt), /valid MSF 7\.00 header/);

  console.log('[test_pe_pdb_match] PASS (5/5 PE/PDB RSDS+MSF70 identity tests passed)');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
