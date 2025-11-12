import 'dotenv/config';
import { loadConfig } from './config';
import { TwitterClient } from './twitter-client';
import { SolanaClient } from './solana-client';
import type { Participant } from './types';
import { logger } from './utils/logger';
import { isValidSolanaAddress } from './utils/wallet-parser';

/**
 * Main scanner that fetches comments and verifies participants
 */
async function main() {
  logger.info('🚀 Starting Twitter Airdrop Scanner...');
  
  try {
    // Load and validate configuration
    const config = loadConfig();
    logger.success('Configuration loaded successfully');

    // Initialize clients
    const twitterClient = new TwitterClient(config);
    const solanaClient = new SolanaClient(config);

    // Get campaign tweet to determine start time
    logger.info('Fetching campaign tweet information...');
    const campaignTweet = await twitterClient.getTweet(config.campaign.tweetId);
    const campaignStartTime = new Date(campaignTweet.created_at!);
    const campaignEndTime = new Date(campaignStartTime.getTime() + config.campaign.durationHours * 60 * 60 * 1000);
    
    logger.info(`Campaign period: ${campaignStartTime.toISOString()} to ${campaignEndTime.toISOString()}`);

    // Fetch all comments/replies to the campaign tweet
    const comments = await twitterClient.fetchTweetReplies(config.campaign.tweetId);
    
    if (comments.length === 0) {
      logger.warn('No comments found on the campaign tweet');
      return;
    }

    // Filter comments with valid wallet addresses
    const commentsWithWallets = comments.filter(comment => {
      if (!comment.walletAddress) return false;
      
      const isValid = isValidSolanaAddress(comment.walletAddress) && 
                      SolanaClient.isValidAddress(comment.walletAddress);
      
      if (!isValid) {
        logger.warn(`Invalid wallet address from @${comment.authorUsername}: ${comment.walletAddress}`);
      }
      
      return isValid;
    });

    logger.info(`Found ${commentsWithWallets.length} comments with valid wallet addresses`);

    if (commentsWithWallets.length === 0) {
      logger.warn('No valid wallet addresses found');
      return;
    }

    // Prepare list of users to verify
    const usersToVerify = commentsWithWallets.map(comment => ({
      userId: comment.authorId,
      username: comment.authorUsername,
    }));

    // Remove duplicates (same user might have commented multiple times)
    const uniqueUsers = Array.from(
      new Map(usersToVerify.map(user => [user.userId, user])).values()
    );

    logger.info(`Verifying ${uniqueUsers.length} unique users...`);

    // Verify that users have actually posted with the required ticker
    const verificationResults = await twitterClient.batchVerifyUsers(uniqueUsers, campaignStartTime);

    // Create participant records
    const participants: Participant[] = [];
    
    for (const comment of commentsWithWallets) {
      const verification = verificationResults.find(v => v.userId === comment.authorId);
      
      if (!verification) continue;

      const validPost = verification.posts.find(p => p.containsTicker && p.createdAt >= campaignStartTime);

      participants.push({
        twitterUserId: comment.authorId,
        twitterUsername: comment.authorUsername,
        walletAddress: comment.walletAddress!,
        commentId: comment.id,
        verified: verification.hasValidPost,
        verificationDetails: verification.hasValidPost ? {
          hasValidPost: true,
          postId: validPost?.id,
          postText: validPost?.text,
          timestamp: validPost?.createdAt,
        } : {
          hasValidPost: false,
        },
        distributed: false,
      });
    }

    // Filter to only verified participants
    const verifiedParticipants = participants.filter(p => p.verified);
    
    // Remove duplicate wallets (only keep first occurrence)
    const uniqueParticipants = Array.from(
      new Map(verifiedParticipants.map(p => [p.walletAddress, p])).values()
    );

    logger.success(`✓ ${verifiedParticipants.length} verified participants`);
    logger.success(`✓ ${uniqueParticipants.length} unique wallet addresses`);
    logger.warn(`✗ ${participants.length - verifiedParticipants.length} unverified participants`);

    // Save results to file
    const resultsFile = 'participants.json';
    await Bun.write(
      resultsFile,
      JSON.stringify({
        campaign: {
          tweetId: config.campaign.tweetId,
          ticker: config.campaign.requiredTicker,
          startTime: campaignStartTime,
          endTime: campaignEndTime,
          airdropAmount: config.token.airdropAmount,
        },
        summary: {
          totalComments: comments.length,
          commentsWithWallets: commentsWithWallets.length,
          verifiedParticipants: verifiedParticipants.length,
          uniqueWallets: uniqueParticipants.length,
          unverified: participants.length - verifiedParticipants.length,
        },
        participants: uniqueParticipants,
        allParticipants: participants,
      }, null, 2)
    );

    logger.success(`Results saved to ${resultsFile}`);
    
    // Check if we have sufficient balance
    const hasSufficientBalance = await solanaClient.checkSufficientBalance(uniqueParticipants.length);
    
    if (!hasSufficientBalance) {
      logger.error('❌ Insufficient token balance for airdrop!');
      logger.warn('Please fund the wallet or reduce the number of recipients');
    } else {
      logger.success('✓ Sufficient balance available for distribution');
      logger.info(`\nTo distribute tokens, run: bun run distribute`);
    }

    // Print summary
    console.log('\n' + '='.repeat(60));
    console.log('CAMPAIGN SUMMARY');
    console.log('='.repeat(60));
    console.log(`Total comments: ${comments.length}`);
    console.log(`Valid wallet addresses: ${commentsWithWallets.length}`);
    console.log(`Verified participants: ${verifiedParticipants.length}`);
    console.log(`Unique wallets eligible: ${uniqueParticipants.length}`);
    console.log(`Tokens per wallet: ${config.token.airdropAmount}`);
    console.log(`Total tokens needed: ${uniqueParticipants.length * config.token.airdropAmount}`);
    console.log('='.repeat(60) + '\n');

  } catch (error: any) {
    logger.error('Fatal error:', error.message);
    console.error(error);
    process.exit(1);
  }
}

// Run the scanner
main();

