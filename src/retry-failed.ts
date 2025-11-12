import 'dotenv/config';
import { loadConfig } from './config';
import { SolanaClient } from './solana-client';
import type { Participant } from './types';
import { logger } from './utils/logger';

/**
 * Retries distribution for failed participants
 */
async function main() {
  logger.info('🔄 Retrying Failed Distributions...');

  try {
    const config = loadConfig();
    
    // Load participants data
    const participantsFile = 'participants.json';
    const file = Bun.file(participantsFile);
    
    if (!(await file.exists())) {
      logger.error(`Participants file not found: ${participantsFile}`);
      process.exit(1);
    }

    const data = await file.json();
    const participants: Participant[] = data.participants || [];

    // Find verified participants who:
    // 1. Haven't been distributed yet (!distributed)
    // 2. OR have an error recorded
    const failedParticipants = participants.filter(p => 
      p.verified && (!p.distributed || p.error)
    );

    if (failedParticipants.length === 0) {
      logger.success('✅ No failed distributions found! All verified participants have received tokens.');
      return;
    }

    logger.info(`Found ${failedParticipants.length} failed/pending distributions`);
    
    // Show details
    console.log('\n' + '='.repeat(60));
    console.log('RETRY DETAILS');
    console.log('='.repeat(60));
    failedParticipants.forEach((p, i) => {
      console.log(`${i + 1}. @${p.twitterUsername}`);
      console.log(`   Wallet: ${p.walletAddress}`);
      if (p.error) {
        console.log(`   Error: ${p.error.substring(0, 60)}...`);
      }
    });
    console.log('='.repeat(60));
    console.log(`Total to retry: ${failedParticipants.length} × ${config.token.airdropAmount} = ${failedParticipants.length * config.token.airdropAmount} tokens`);
    console.log('='.repeat(60) + '\n');

    // Initialize Solana client
    const solanaClient = new SolanaClient(config);

    // Check balance
    const hasSufficientBalance = await solanaClient.checkSufficientBalance(failedParticipants.length);
    
    if (!hasSufficientBalance) {
      logger.error('Insufficient balance! Cannot proceed with retry.');
      process.exit(1);
    }

    logger.info('Starting retry distribution...\n');

    // Retry each failed distribution one by one (slower but more reliable)
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < failedParticipants.length; i++) {
      const participant = failedParticipants[i];
      
      logger.info(`[${i + 1}/${failedParticipants.length}] Sending to @${participant.twitterUsername}...`);

      try {
        const signature = await solanaClient.sendTokens(participant.walletAddress);
        
        // Update participant record
        participant.distributed = true;
        participant.transactionSignature = signature;
        delete participant.error;
        
        logger.success(`✓ Success! TX: https://solscan.io/tx/${signature}`);
        successCount++;

        // Small delay between transactions
        if (i < failedParticipants.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 2000));
        }

      } catch (error: any) {
        participant.distributed = false;
        participant.error = error.message;
        logger.error(`✗ Failed: ${error.message}`);
        failCount++;
      }
    }

    // Save updated data
    await Bun.write(participantsFile, JSON.stringify(data, null, 2));
    logger.success(`\nUpdated results saved to ${participantsFile}`);

    // Print summary
    console.log('\n' + '='.repeat(60));
    console.log('RETRY SUMMARY');
    console.log('='.repeat(60));
    console.log(`✓ Successful: ${successCount}`);
    console.log(`✗ Failed: ${failCount}`);
    console.log(`Tokens distributed: ${successCount * config.token.airdropAmount}`);
    console.log('='.repeat(60) + '\n');

    if (failCount > 0) {
      logger.warn(`${failCount} distributions still failed. You can run this script again to retry.`);
    }

  } catch (error: any) {
    logger.error('Fatal error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

main();

