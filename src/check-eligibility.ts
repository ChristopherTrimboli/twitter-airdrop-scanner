import 'dotenv/config';
import { logger } from './utils/logger';
import type { Participant } from './types';

/**
 * Utility to check eligibility status of all participants
 */
async function main() {
  logger.info('📊 Checking Participant Eligibility...');

  try {
    const participantsFile = 'participants.json';
    const file = Bun.file(participantsFile);
    
    if (!(await file.exists())) {
      logger.error(`Participants file not found: ${participantsFile}`);
      logger.info('Please run the scanner first: bun run scan');
      process.exit(1);
    }

    const data = await file.json();
    const allParticipants: Participant[] = data.allParticipants || [];
    const participants: Participant[] = data.participants || [];

    console.log('\n' + '='.repeat(80));
    console.log('ELIGIBILITY REPORT');
    console.log('='.repeat(80));
    console.log(`Campaign Tweet: ${data.campaign.tweetId}`);
    console.log(`Required Ticker: ${data.campaign.ticker}`);
    console.log(`Airdrop Amount: ${data.campaign.airdropAmount} tokens per wallet`);
    console.log('='.repeat(80) + '\n');

    // Group participants by status
    const verified = participants.filter(p => p.verified);
    const distributed = verified.filter(p => p.distributed);
    const pending = verified.filter(p => !p.distributed);
    const unverified = allParticipants.filter(p => !p.verified);

    console.log('📈 STATISTICS:');
    console.log(`  Total unique wallets (verified): ${verified.length}`);
    console.log(`  Already distributed: ${distributed.length}`);
    console.log(`  Pending distribution: ${pending.length}`);
    console.log(`  Unverified/rejected: ${unverified.length}`);
    console.log();

    if (verified.length > 0) {
      console.log('✅ VERIFIED PARTICIPANTS:');
      console.log('-'.repeat(80));
      verified.forEach((p, i) => {
        const status = p.distributed ? '✓ Distributed' : '⏳ Pending';
        console.log(`${i + 1}. @${p.twitterUsername.padEnd(20)} ${p.walletAddress.substring(0, 8)}...`);
        console.log(`   Status: ${status}`);
        if (p.transactionSignature) {
          console.log(`   TX: https://solscan.io/tx/${p.transactionSignature}`);
        }
        if (p.verificationDetails?.postId) {
          console.log(`   Post: https://twitter.com/${p.twitterUsername}/status/${p.verificationDetails.postId}`);
        }
        console.log();
      });
    }

    if (unverified.length > 0) {
      console.log('❌ UNVERIFIED PARTICIPANTS (did not post with required ticker):');
      console.log('-'.repeat(80));
      unverified.forEach((p, i) => {
        console.log(`${i + 1}. @${p.twitterUsername.padEnd(20)} ${p.walletAddress.substring(0, 8)}...`);
        console.log(`   Reason: No post found containing "${data.campaign.ticker}"`);
        console.log();
      });
    }

    console.log('='.repeat(80));
    console.log(`💰 Total tokens distributed: ${distributed.length * data.campaign.airdropAmount}`);
    console.log(`⏳ Tokens pending: ${pending.length * data.campaign.airdropAmount}`);
    console.log('='.repeat(80) + '\n');

  } catch (error: any) {
    logger.error('Error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

main();

