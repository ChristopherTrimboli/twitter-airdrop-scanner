#!/usr/bin/env bun

/**
 * Utility script to convert a Solana keypair JSON file to base58 format
 * Usage: bun run scripts/convert-keypair.ts path/to/keypair.json
 */

import bs58 from 'bs58';
import { readFileSync } from 'fs';

function main() {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.error('Usage: bun run scripts/convert-keypair.ts <path-to-keypair.json>');
    console.error('\nExample:');
    console.error('  bun run scripts/convert-keypair.ts ~/.config/solana/id.json');
    process.exit(1);
  }

  const keypairPath = args[0];

  try {
    console.log(`Reading keypair from: ${keypairPath}`);
    const keypairData = readFileSync(keypairPath, 'utf-8');
    const keypairArray = JSON.parse(keypairData);

    if (!Array.isArray(keypairArray) || keypairArray.length !== 64) {
      throw new Error('Invalid keypair format. Expected an array of 64 bytes.');
    }

    const uint8Array = new Uint8Array(keypairArray);
    const base58Key = bs58.encode(uint8Array);

    console.log('\n✅ Successfully converted keypair to base58 format:\n');
    console.log(base58Key);
    console.log('\n⚠️  Keep this key secure! Add it to your .env file as SOLANA_PRIVATE_KEY');
    console.log('\nTo use in .env:');
    console.log(`SOLANA_PRIVATE_KEY=${base58Key}`);

  } catch (error: any) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

main();

