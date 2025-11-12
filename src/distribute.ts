import 'dotenv/config';
import { loadConfig } from './config';
import { SolanaClient } from './solana-client';
import type { Participant } from './types';
import { logger } from './utils/logger';

/**
 * Distributes tokens to verified participants
 */
async function main() {
  logger.info('💰 Starting Token Distribution...');

  try {
    // Load configuration
    const config = loadConfig();
    
    // Check if participants file exists
    const participantsFile = 'participants.json';
    const file = Bun.file(participantsFile);
    
    if (!(await file.exists())) {
      logger.error(`Participants file not found: ${participantsFile}`);
      logger.info('Please run the scanner first: bun run scan');
      process.exit(1);
    }

    // Load participants data
    const data = await file.json();
    const participants: Participant[] = data.participants || [];

    if (participants.length === 0) {
      logger.warn('No participants found in the file');
      return;
    }

    // Filter participants who haven't received tokens yet
    const pendingParticipants = participants.filter(p => !p.distributed && p.verified);

    if (pendingParticipants.length === 0) {
      logger.success('All verified participants have already received their tokens!');
      return;
    }

    logger.info(`Found ${pendingParticipants.length} participants pending distribution`);

    // Ask for confirmation
    console.log('\n' + '='.repeat(60));
    console.log('DISTRIBUTION DETAILS');
    console.log('='.repeat(60));
    console.log(`Recipients: ${pendingParticipants.length}`);
    console.log(`Amount per recipient: ${config.token.airdropAmount} tokens`);
    console.log(`Total to distribute: ${pendingParticipants.length * config.token.airdropAmount} tokens`);
    console.log('='.repeat(60) + '\n');

    // In a real scenario, you might want to add a confirmation prompt here
    // For now, we'll proceed automatically

    // Initialize Solana client
    const solanaClient = new SolanaClient(config);

    // Check balance
    const hasSufficientBalance = await solanaClient.checkSufficientBalance(pendingParticipants.length);
    
    if (!hasSufficientBalance) {
      logger.error('Insufficient balance! Cannot proceed with distribution.');
      process.exit(1);
    }

    // Distribute tokens
    const walletAddresses = pendingParticipants.map(p => p.walletAddress);
    const results = await solanaClient.batchSendTokens(walletAddresses);

    // Update participant records
    for (const participant of pendingParticipants) {
      const result = results.get(participant.walletAddress);
      
      if (result?.success) {
        participant.distributed = true;
        participant.transactionSignature = result.signature;
        logger.success(`✓ @${participant.twitterUsername}: ${participant.walletAddress}`);
      } else {
        participant.distributed = false;
        participant.error = result?.error;
        logger.error(`✗ @${participant.twitterUsername}: ${result?.error}`);
      }
    }

    // Save updated data
    await Bun.write(participantsFile, JSON.stringify(data, null, 2));
    logger.success(`Updated results saved to ${participantsFile}`);

    // Print summary
    const successCount = Array.from(results.values()).filter(r => r.success).length;
    const failureCount = results.size - successCount;

    console.log('\n' + '='.repeat(60));
    console.log('DISTRIBUTION SUMMARY');
    console.log('='.repeat(60));
    console.log(`✓ Successful: ${successCount}`);
    console.log(`✗ Failed: ${failureCount}`);
    console.log(`Total tokens distributed: ${successCount * config.token.airdropAmount}`);
    console.log('='.repeat(60) + '\n');

  } catch (error: any) {
    logger.error('Fatal error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

// Run the distribution
main();

