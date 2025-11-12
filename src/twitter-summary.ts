import 'dotenv/config';
import { loadConfig } from './config';
import type { Participant } from './types';
import { logger } from './utils/logger';

/**
 * Generates Twitter-friendly distribution summary
 */
async function main() {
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

    // Get successfully distributed participants
    const distributed = participants.filter(p => p.distributed && p.transactionSignature);

    if (distributed.length === 0) {
      logger.warn('No distributions found yet. Run "bun run distribute" first.');
      return;
    }

    const totalTokens = distributed.length * config.token.airdropAmount;

    // Generate Twitter thread
    console.log('\n' + '='.repeat(70));
    console.log('📱 TWITTER THREAD - Copy & Paste Below');
    console.log('='.repeat(70) + '\n');

    // Main tweet
    console.log('🎉 AIRDROP COMPLETE! 🎉\n');
    console.log(`Just distributed ${totalTokens.toLocaleString()} ${config.campaign.requiredTicker} tokens to ${distributed.length} verified community members!\n`);
    console.log(`✅ ${distributed.length} successful transactions`);
    console.log(`💰 ${config.token.airdropAmount} tokens each`);
    console.log(`🎯 Campaign requirement: Post with ${config.campaign.requiredTicker}\n`);
    console.log('Thread below with all recipients 👇\n');

    console.log('─'.repeat(70) + '\n');

    // Create batches for Twitter thread (10 users per tweet to stay under character limit)
    const batchSize = 10;
    const batches = [];
    for (let i = 0; i < distributed.length; i += batchSize) {
      batches.push(distributed.slice(i, i + batchSize));
    }

    batches.forEach((batch, batchIndex) => {
      console.log(`📋 Recipients ${batchIndex * batchSize + 1}-${Math.min((batchIndex + 1) * batchSize, distributed.length)}:\n`);
      
      batch.forEach((p, index) => {
        const globalIndex = batchIndex * batchSize + index + 1;
        console.log(`${globalIndex}. @${p.twitterUsername}`);
        console.log(`   💸 ${config.token.airdropAmount} tokens`);
        console.log(`   🔗 https://solscan.io/tx/${p.transactionSignature}\n`);
      });

      if (batchIndex < batches.length - 1) {
        console.log('─'.repeat(70) + '\n');
      }
    });

    console.log('─'.repeat(70) + '\n');

    // Final tweet
    console.log('🎊 Thank you to everyone who participated!\n');
    console.log(`All ${distributed.length} transactions verified on Solana blockchain.\n`);
    console.log(`Campaign tweet: https://twitter.com/i/status/${config.campaign.tweetId}\n`);

    console.log('='.repeat(70) + '\n');

    // Generate a compact CSV for reference
    console.log('📊 CSV FORMAT (for spreadsheets):\n');
    console.log('Username,Wallet,Transaction,Amount');
    distributed.forEach(p => {
      console.log(`@${p.twitterUsername},${p.walletAddress},https://solscan.io/tx/${p.transactionSignature},${config.token.airdropAmount}`);
    });

    console.log('\n' + '='.repeat(70) + '\n');

    // Save to file
    const twitterThreadFile = 'twitter-thread.txt';
    let threadContent = `🎉 AIRDROP COMPLETE! 🎉\n\n`;
    threadContent += `Just distributed ${totalTokens.toLocaleString()} ${config.campaign.requiredTicker} tokens to ${distributed.length} verified community members!\n\n`;
    threadContent += `✅ ${distributed.length} successful transactions\n`;
    threadContent += `💰 ${config.token.airdropAmount} tokens each\n`;
    threadContent += `🎯 Campaign requirement: Post with ${config.campaign.requiredTicker}\n\n`;
    threadContent += `Thread below with all recipients 👇\n\n`;
    threadContent += `${'─'.repeat(70)}\n\n`;

    batches.forEach((batch, batchIndex) => {
      threadContent += `📋 Recipients ${batchIndex * batchSize + 1}-${Math.min((batchIndex + 1) * batchSize, distributed.length)}:\n\n`;
      
      batch.forEach((p, index) => {
        const globalIndex = batchIndex * batchSize + index + 1;
        threadContent += `${globalIndex}. @${p.twitterUsername}\n`;
        threadContent += `   💸 ${config.token.airdropAmount} tokens\n`;
        threadContent += `   🔗 https://solscan.io/tx/${p.transactionSignature}\n\n`;
      });

      if (batchIndex < batches.length - 1) {
        threadContent += `${'─'.repeat(70)}\n\n`;
      }
    });

    threadContent += `${'─'.repeat(70)}\n\n`;
    threadContent += `🎊 Thank you to everyone who participated!\n\n`;
    threadContent += `All ${distributed.length} transactions verified on Solana blockchain.\n\n`;
    threadContent += `Campaign tweet: https://twitter.com/i/status/${config.campaign.tweetId}\n`;

    await Bun.write(twitterThreadFile, threadContent);
    logger.success(`Twitter thread saved to: ${twitterThreadFile}`);

    // Save CSV
    const csvFile = 'distribution-report.csv';
    let csvContent = 'Username,Wallet,Transaction,Amount\n';
    distributed.forEach(p => {
      csvContent += `@${p.twitterUsername},${p.walletAddress},https://solscan.io/tx/${p.transactionSignature},${config.token.airdropAmount}\n`;
    });
    await Bun.write(csvFile, csvContent);
    logger.success(`CSV report saved to: ${csvFile}`);

  } catch (error: any) {
    logger.error('Error:', error.message);
    process.exit(1);
  }
}

main();

