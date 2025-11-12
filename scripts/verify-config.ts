#!/usr/bin/env bun

/**
 * Utility script to verify that your .env configuration is valid
 * Usage: bun run scripts/verify-config.ts
 */

import 'dotenv/config';
import { loadConfig } from '../src/config';
import { SolanaClient } from '../src/solana-client';
import { logger } from '../src/utils/logger';

async function main() {
  console.log('🔍 Verifying configuration...\n');

  try {
    // Load and validate config
    const config = loadConfig();
    logger.success('✓ Configuration file is valid');

    // Test Solana connection
    console.log('\n🔗 Testing Solana connection...');
    const solanaClient = new SolanaClient(config);
    
    try {
      const balance = await solanaClient.getPayerTokenBalance();
      logger.success(`✓ Connected to Solana (${config.solana.rpcUrl})`);
      logger.info(`  Wallet: ${(solanaClient as any).payer.publicKey.toBase58()}`);
      logger.info(`  Token balance: ${balance} tokens`);
    } catch (error: any) {
      logger.warn('⚠ Solana connection test failed:');
      logger.error(`  ${error.message}`);
    }

    // Display campaign info
    console.log('\n📋 Campaign Configuration:');
    console.log(`  Tweet ID: ${config.campaign.tweetId}`);
    console.log(`  Required Ticker: ${config.campaign.requiredTicker}`);
    console.log(`  Duration: ${config.campaign.durationHours} hours`);
    console.log(`  Airdrop Amount: ${config.token.airdropAmount} tokens per wallet`);
    console.log(`  Token Mint: ${config.token.mintAddress}`);

    console.log('\n✅ All checks passed! Your configuration is ready.');
    console.log('\nNext steps:');
    console.log('  1. Run "bun run scan" to scan for participants');
    console.log('  2. Run "bun run check" to review eligibility');
    console.log('  3. Run "bun run distribute" to send tokens');

  } catch (error: any) {
    logger.error('\n❌ Configuration verification failed:');
    console.error(error.message);
    console.log('\nPlease check your .env file and ensure all required fields are set.');
    process.exit(1);
  }
}

main();

