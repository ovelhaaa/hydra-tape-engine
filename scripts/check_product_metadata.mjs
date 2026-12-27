#!/usr/bin/env node
/**
 * Warehouse Plugins — Centralized Product Metadata & Version Consistency Guard
 *
 * Reusable across Warehouse Plugins products (HYDRA, Duna, Morse, Apollo, LumniVibe).
 * Validates `product.json` schema and verifies zero drift across C++, CMake, Test Bench,
 * Web preset export, packaging scripts, installer definitions, and release notices.
 *
 * Usage:
 *   node scripts/check_product_metadata.mjs [--product plugins/vst3/product.json]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let productPath = path.join(REPO_ROOT, 'plugins/vst3/product.json');
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--product' && i + 1 < argv.length) {
      productPath = path.resolve(argv[++i]);
    } else if (argv[i] === '--help' || argv[i] === '-h') {
      console.log('Usage: node scripts/check_product_metadata.mjs [--product <path/to/product.json>]');
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${argv[i]}`);
      process.exit(2);
    }
  }
  return { productPath };
}

const failures = [];

function check(cond, msg) {
  if (!cond) {
    failures.push(msg);
  }
}

function readTextIfExists(relPath) {
  const full = path.join(REPO_ROOT, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, 'utf8');
}

function main() {
  const { productPath } = parseArgs(process.argv);
  if (!fs.existsSync(productPath)) {
    console.error(`[check_product_metadata] FATAL: Missing metadata file ${productPath}`);
    process.exit(1);
  }

  const meta = JSON.parse(fs.readFileSync(productPath, 'utf8'));

  // 1. Validate required schema keys
  const requiredStrings = [
    'productId',
    'productName',
    'productFullName',
    'subtitle',
    'vendor',
    'vendorSlug',
    'vendorUrl',
    'vendorEmail',
    'copyright',
    'productVersion',
    'releaseChannel',
    'pluginFormat',
    'vst3SubCategories',
    'bundleName',
    'controllerName',
    'vst3SdkTag',
  ];
  for (const key of requiredStrings) {
    check(typeof meta[key] === 'string' && meta[key].trim().length > 0, `Missing or empty string field '${key}' in product.json`);
  }

  const requiredInts = [
    'versionMajor',
    'versionMinor',
    'versionPatch',
    'buildNumber',
    'stateFormatVersion',
    'presetFormatVersion',
  ];
  for (const key of requiredInts) {
    check(Number.isInteger(meta[key]) && meta[key] >= 0, `Field '${key}' must be a non-negative integer`);
  }

  check(
    Array.isArray(meta.supportedArchitectures) && meta.supportedArchitectures.length > 0,
    'supportedArchitectures must be a non-empty array'
  );
  check(
    ['alpha', 'beta', 'rc', 'stable'].includes(meta.releaseChannel),
    `Unsupported releaseChannel '${meta.releaseChannel}'`
  );

  // 2. SemVer & prerelease alignment (compare complete numeric core, never by prefix)
  const numericPrefix = `${meta.versionMajor}.${meta.versionMinor}.${meta.versionPatch}`;
  const semverMatch =
    typeof meta.productVersion === 'string'
      ? meta.productVersion.match(/^(\d+\.\d+\.\d+)(?:-([0-9A-Za-z.-]+))?$/)
      : null;
  check(
    semverMatch !== null,
    `productVersion '${meta.productVersion}' must match SemVer 'MAJOR.MINOR.PATCH[-prerelease]'`
  );
  if (semverMatch) {
    const [, numericCore, prereleaseSuffix] = semverMatch;
    check(
      numericCore === numericPrefix,
      `productVersion '${meta.productVersion}' numeric core '${numericCore}' must exactly equal '${numericPrefix}'`
    );
    if (meta.releaseChannel === 'stable') {
      check(meta.isPrerelease === false, 'Stable channel must set isPrerelease=false');
      check(!prereleaseSuffix, `Stable productVersion must not include prerelease suffix: '${meta.productVersion}'`);
    } else {
      check(meta.isPrerelease === true, `Prerelease channel '${meta.releaseChannel}' must set isPrerelease=true`);
      check(
        typeof prereleaseSuffix === 'string' &&
          (prereleaseSuffix === meta.releaseChannel || prereleaseSuffix.startsWith(`${meta.releaseChannel}.`)),
        `productVersion '${meta.productVersion}' prerelease suffix must start with '${meta.releaseChannel}'`
      );
    }
  }

  // 3. VST3 FUID structure
  const procFuid = meta.vst3Ids?.processorFuid;
  const ctrlFuid = meta.vst3Ids?.controllerFuid;
  const hexRe = /^0x[0-9A-Fa-f]{8}$/;
  check(Array.isArray(procFuid) && procFuid.length === 4 && procFuid.every((x) => hexRe.test(x)), 'Invalid vst3Ids.processorFuid');
  check(Array.isArray(ctrlFuid) && ctrlFuid.length === 4 && ctrlFuid.every((x) => hexRe.test(x)), 'Invalid vst3Ids.controllerFuid');

  // 4. Product-specific cross-file checks for HYDRA
  if (meta.productId === 'hydra') {
    check(meta.vendor === 'Warehouse Plugins', `Expected vendor 'Warehouse Plugins', got '${meta.vendor}'`);
    check(meta.productName === 'HYDRA', `Expected productName 'HYDRA', got '${meta.productName}'`);
    check(meta.subtitle === 'Magnetic Tape Echo', `Expected subtitle 'Magnetic Tape Echo', got '${meta.subtitle}'`);
    check(meta.pluginFormat === 'VST3', `Expected pluginFormat 'VST3', got '${meta.pluginFormat}'`);

    // 4a. Immutable FUIDs in HydraPluginIds.h
    const idsText = readTextIfExists('plugins/vst3/source/HydraPluginIds.h');
    check(idsText !== null, 'Missing plugins/vst3/source/HydraPluginIds.h');
    if (idsText) {
      for (let i = 0; i < 4; i++) {
        check(
          idsText.includes(`kHydraProcessorUID_${i} = ${procFuid[i]}u`),
          `HydraPluginIds.h processor UID[${i}] mismatch with product.json`
        );
        check(
          idsText.includes(`kHydraControllerUID_${i} = ${ctrlFuid[i]}u`),
          `HydraPluginIds.h controller UID[${i}] mismatch with product.json`
        );
      }
      check(idsText.includes('#include "HydraProductMetadata.h"'), 'HydraPluginIds.h must include HydraProductMetadata.h');
    }

    // 4b. State & preset format versions in HydraStateCodec.h
    const codecText = readTextIfExists('plugins/vst3/source/HydraStateCodec.h');
    check(codecText !== null, 'Missing plugins/vst3/source/HydraStateCodec.h');
    if (codecText) {
      check(
        codecText.includes(`kStateContainerVersion = ${meta.stateFormatVersion}u`),
        `HydraStateCodec.h kStateContainerVersion mismatch (expected ${meta.stateFormatVersion})`
      );
      check(
        codecText.includes(`kStatePresetSchemaVersion = ${meta.presetFormatVersion}u`),
        `HydraStateCodec.h kStatePresetSchemaVersion mismatch (expected ${meta.presetFormatVersion})`
      );
    }

    // 4c. Test Bench profile fallback & FUID alignment
    const profileText = readTextIfExists('tools/warehouse-plugin-test-bench/profiles/hydra/HydraProfile.cpp');
    check(profileText !== null, 'Missing HydraProfile.cpp');
    if (profileText) {
      check(
        profileText.includes(`#define HYDRA_PRODUCT_VERSION "${meta.productVersion}"`),
        `HydraProfile.cpp fallback HYDRA_PRODUCT_VERSION mismatch (expected '${meta.productVersion}')`
      );
      check(
        profileText.includes(`#define HYDRA_PRODUCT_VENDOR "${meta.vendor}"`),
        `HydraProfile.cpp fallback HYDRA_PRODUCT_VENDOR mismatch`
      );
      for (const word of procFuid) {
        check(profileText.includes(`${word}u`), `HydraProfile.cpp missing processor FUID word ${word}u`);
      }
      for (const word of ctrlFuid) {
        check(profileText.includes(`${word}u`), `HydraProfile.cpp missing controller FUID word ${word}u`);
      }
    }

    // 4d. WebPresetStore version consistency
    const webStoreText = readTextIfExists('host/web/warehouse/WebPresetStore.ts');
    if (webStoreText) {
      check(
        webStoreText.includes(`pluginVersion: '${meta.productVersion}'`),
        `WebPresetStore.ts pluginVersion mismatch (expected '${meta.productVersion}')`
      );
    }

    // 4e. Windows Inno Setup script consistency (if present)
    const issText = readTextIfExists('installer/windows/HYDRA.iss');
    if (issText) {
      const expectedAppId = meta.windowsInstaller?.appId;
      if (expectedAppId) {
        const escapedAppId = expectedAppId.replace(/^\{/, '{{');
        check(
          issText.includes(`#define AppId "${expectedAppId}"`) || issText.includes(escapedAppId),
          `installer/windows/HYDRA.iss AppId mismatch (expected ${expectedAppId})`
        );
      }
      check(
        issText.includes(`#ifndef AppVersion`) && issText.includes(`"${meta.productVersion}"`),
        `installer/windows/HYDRA.iss default AppVersion mismatch (expected '${meta.productVersion}')`
      );
    }

    // 4f. CHANGELOG.md current version entry (if present)
    const changelogText = readTextIfExists('CHANGELOG.md');
    if (changelogText) {
      check(
        changelogText.includes(meta.productVersion),
        `CHANGELOG.md does not mention current version '${meta.productVersion}'`
      );
    }

    // 4g. Guard against accidental hardcoded 0.3.0-alpha regressions in active build/package files
    const noAlphaFiles = [
      'plugins/vst3/source/HydraPluginIds.h',
      'plugins/vst3/source/HydraParameterMapping.cpp',
      'plugins/vst3/resources/HydraVst3.rc.in',
      'tools/warehouse-plugin-test-bench/profiles/hydra/HydraProfile.cpp',
      'scripts/package_linux_vst3.sh',
      'scripts/windows/package_windows_vst3.ps1',
    ];
    for (const rel of noAlphaFiles) {
      const txt = readTextIfExists(rel);
      if (txt && txt.includes('0.3.0-alpha')) {
        failures.push(`Stale hardcoded '0.3.0-alpha' found in ${rel}`);
      }
    }
  }

  if (failures.length > 0) {
    console.error(`[check_product_metadata] FAILED (${failures.length} error(s)):`);
    for (const f of failures) {
      console.error(`  - ${f}`);
    }
    process.exit(1);
  }

  console.log(
    `[check_product_metadata] PASS: ${meta.vendor} ${meta.productName} v${meta.productVersion} ` +
      `(channel=${meta.releaseChannel}, build=${meta.buildNumber}, state=v${meta.stateFormatVersion}, preset=v${meta.presetFormatVersion})`
  );
}

main();
