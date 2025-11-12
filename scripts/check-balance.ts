import 'dotenv/config';
import { loadConfig } from '../src/config';
import { SolanaClient } from '../src/solana-client';
import { logger } from '../src/utils/logger';

/**
 * Check token balance of the configured wallet
 */
async function main() {
  try {
    const config = loadConfig();
    const solanaClient = new SolanaClient(config);

    logger.info('📊 Checking token balance...');
    logger.info(`Wallet: ${config.solana.privateKey.substring(0, 20)}...`);
    logger.info(`Token Mint: ${config.token.mintAddress}`);
    logger.info('');

    const balance = await solanaClient.getPayerTokenBalance();
    
    logger.info(`💰 Current Balance: ${balance.toLocaleString()} tokens`);
    logger.info('');

    // Calculate requirements from participants.json if it exists
    try {
      const participantsData = await Bun.file('participants.json').json();
      const verifiedCount = participantsData.summary?.verifiedParticipants || 0;
      const uniqueWallets = participantsData.summary?.uniqueWallets || 0;
      const airdropAmount = config.token.airdropAmount;
      const required = uniqueWallets * airdropAmount;

      logger.info(`📋 Campaign Requirements:`);
      logger.info(`   Verified participants: ${verifiedCount}`);
      logger.info(`   Unique wallets: ${uniqueWallets}`);
      logger.info(`   Airdrop per wallet: ${airdropAmount} tokens`);
      logger.info(`   Total required: ${required.toLocaleString()} tokens`);
      logger.info('');

      if (balance >= required) {
        logger.success(`✅ Sufficient balance! You have ${(balance - required).toLocaleString()} tokens extra.`);
      } else {
        const shortage = required - balance;
        logger.error(`❌ Insufficient balance!`);
        logger.error(`   You need ${shortage.toLocaleString()} more tokens`);
        logger.error(`   Please fund your wallet: 4vav8Kpm18Zurn5JkHBief3A3eU9tAios3mhq8KsyEon`);
      }
    } catch (e) {
      logger.warn('participants.json not found. Run "bun run scan" first.');
    }

  } catch (error: any) {
    logger.error('Error:', error.message);
    process.exit(1);
  }
}

main();

