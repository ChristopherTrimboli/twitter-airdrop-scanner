#!/usr/bin/env bun

/**
 * Utility script to convert a Phantom wallet recovery phrase to a private key
 * Usage: bun run scripts/phantom-to-key.ts
 */

import { Keypair } from '@solana/web3.js';
import bs58 from 'bs58';
import { HDKey } from '@scure/bip32';
import { mnemonicToSeedSync } from '@scure/bip39';

function deriveKeypairFromMnemonic(mnemonic: string, accountIndex: number = 0): Keypair {
  // Convert mnemonic to seed
  const seed = mnemonicToSeedSync(mnemonic);
  
  // Derive the keypair using BIP44 path for Solana
  // m/44'/501'/accountIndex'/0'
  const path = `m/44'/501'/${accountIndex}'/0'`;
  const hdKey = HDKey.fromMasterSeed(seed);
  const derivedKey = hdKey.derive(path);
  
  if (!derivedKey.privateKey) {
    throw new Error('Failed to derive private key');
  }
  
  // Create Solana keypair from derived key
  return Keypair.fromSeed(derivedKey.privateKey.slice(0, 32));
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║     Phantom Wallet Recovery Phrase to Private Key           ║');
  console.log('╚══════════════════════════════════════════════════════════════╝\n');

  console.log('⚠️  WARNING: Never share your recovery phrase with anyone!');
  console.log('⚠️  This script runs locally and does not send data anywhere.\n');

  // Prompt for mnemonic
  console.log('Enter your Phantom wallet recovery phrase (12 or 24 words):');
  console.log('(Press Ctrl+D when done)\n');

  // Read from stdin
  const stdin = await new Response(Bun.stdin).text();
  const mnemonic = stdin.trim();

  if (!mnemonic) {
    console.error('❌ No recovery phrase provided.');
    process.exit(1);
  }

  // Validate word count
  const words = mnemonic.split(/\s+/);
  if (words.length !== 12 && words.length !== 24) {
    console.error(`❌ Invalid recovery phrase. Expected 12 or 24 words, got ${words.length}.`);
    process.exit(1);
  }

  try {
    // Derive keypair (Phantom uses account index 0 by default)
    const keypair = deriveKeypairFromMnemonic(mnemonic, 0);
    
    // Convert to base58
    const base58PrivateKey = bs58.encode(keypair.secretKey);
    const publicKey = keypair.publicKey.toBase58();

    console.log('\n✅ Successfully derived keypair from recovery phrase!\n');
    console.log('═══════════════════════════════════════════════════════════════\n');
    console.log('📍 Public Key (Wallet Address):');
    console.log(publicKey);
    console.log('\n🔑 Private Key (Base58 format):');
    console.log(base58PrivateKey);
    console.log('\n═══════════════════════════════════════════════════════════════\n');
    
    console.log('💡 Add this to your .env file:');
    console.log(`SOLANA_PRIVATE_KEY=${base58PrivateKey}\n`);
    
    console.log('⚠️  Security reminders:');
    console.log('  • Clear your terminal history after this');
    console.log('  • Never commit your .env file to git');
    console.log('  • Keep your recovery phrase in a safe place');
    console.log('  • Consider using a dedicated wallet for airdrops\n');

  } catch (error: any) {
    console.error('\n❌ Error deriving keypair:', error.message);
    console.error('\nPossible issues:');
    console.error('  • Invalid recovery phrase');
    console.error('  • Words not in BIP39 word list');
    console.error('  • Incorrect word count (must be 12 or 24)');
    process.exit(1);
  }
}

main();

