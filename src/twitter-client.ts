import { TwitterApi } from 'twitter-api-v2';
import type { Config, Comment, VerificationResult } from './types';
import { extractSolanaAddress } from './utils/wallet-parser';
import { RateLimiter } from './utils/rate-limiter';
import { logger } from './utils/logger';

export class TwitterClient {
  private client: TwitterApi;
  private userTimelineRateLimiter: RateLimiter;  // Strict limit for user verification (5/15min)
  private generalRateLimiter: RateLimiter;       // Relaxed limit for other operations (15-60/15min)
  private requiredTicker: string;
  private useBatchOptimization: boolean;

  constructor(config: Config) {
    this.client = new TwitterApi({
      appKey: config.twitter.apiKey,
      appSecret: config.twitter.apiSecret,
      accessToken: config.twitter.accessToken,
      accessSecret: config.twitter.accessSecret,
    });

    // Strict rate limiter for user timeline endpoint (GET /2/users/:id/tweets: 5/15min)
    this.userTimelineRateLimiter = new RateLimiter(
      config.rateLimit.maxRequestsPerMinute,
      60000, // 1 minute window
      config.rateLimit.requestsPerWindow,  // 4 requests per 15 mins
      config.rateLimit.windowMinutes
    );

    // Relaxed rate limiter for other endpoints (GET /2/tweets: 15/15min, search: 60/15min)
    this.generalRateLimiter = new RateLimiter(
      30,      // 30 per minute
      60000,   // 1 minute window
      12,      // 12 requests per 15-min window (safe for tweet/search endpoints)
      15       // 15 minute window
    );

    this.requiredTicker = config.campaign.requiredTicker;
    this.useBatchOptimization = config.optimization.useBatchVerification;
    
    if (!this.useBatchOptimization) {
      logger.warn('⚠️  Batch verification optimization disabled - will use individual queries');
    } else if (this.requiredTicker.startsWith('$')) {
      logger.warn('⚠️  Note: Batch search will use "' + this.requiredTicker.substring(1) + '" (without $) as Basic tier doesn\'t support cashtag operator');
      logger.warn('⚠️  Results are still verified against full ticker: ' + this.requiredTicker);
    }
  }

  /**
   * Fetches all replies to a specific tweet
   */
  async fetchTweetReplies(tweetId: string): Promise<Comment[]> {
    logger.info(`Fetching replies for tweet ${tweetId}...`);
    const comments: Comment[] = [];
    const maxRetries = 3;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Use general rate limiter (search endpoint: 60 requests / 15 mins)
        await this.generalRateLimiter.waitForSlot();

        // Search for tweets that reply to the original tweet
        const searchQuery = `conversation_id:${tweetId}`;
        
        const tweets = await this.client.v2.search(searchQuery, {
          'tweet.fields': ['created_at', 'author_id', 'conversation_id'],
          'user.fields': ['username'],
          expansions: ['author_id'],
          max_results: 100,
        });

        // Success! Reset error counter
        this.generalRateLimiter.resetErrors();

        for await (const tweet of tweets) {
          const author = tweets.includes.users?.find(u => u.id === tweet.author_id);
          
          if (!author) continue;

          const walletAddress = extractSolanaAddress(tweet.text);

          comments.push({
            id: tweet.id,
            text: tweet.text,
            authorId: tweet.author_id!,
            authorUsername: author.username,
            createdAt: new Date(tweet.created_at!),
            walletAddress: walletAddress || undefined,
          });
        }

        logger.success(`Found ${comments.length} replies`);
        return comments;
      } catch (error: any) {
        // Check if this is a rate limit error
        if (error.code === 429 || error.message?.includes('429')) {
          this.generalRateLimiter.handleRateLimit();
          
          if (attempt < maxRetries) {
            logger.warn(`⚠️  Rate limited fetching replies. Retrying (${attempt}/${maxRetries})...`);
            continue;
          }
        }
        
        logger.error('Error fetching tweet replies:', error.message);
        throw error;
      }
    }

    return comments;
  }

  /**
   * Verifies if a user has posted a tweet containing the required ticker
   */
  async verifyUserPost(userId: string, username: string, afterDate: Date): Promise<VerificationResult> {
    logger.info(`Verifying posts for @${username}...`);

    const maxRetries = 3;
    let lastError: any;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Use strict rate limiter (user timeline endpoint: 5 requests / 15 mins - BOTTLENECK!)
        await this.userTimelineRateLimiter.waitForSlot();

        // Get user's recent tweets
        const tweets = await this.client.v2.userTimeline(userId, {
          'tweet.fields': ['created_at'],
          max_results: 100,
          start_time: afterDate.toISOString(),
          exclude: ['retweets', 'replies'], // Only original posts
        });

        // Success! Reset error counter
        this.userTimelineRateLimiter.resetErrors();

        const posts = [];
        let hasValidPost = false;

        for await (const tweet of tweets) {
          const containsTicker = tweet.text.includes(this.requiredTicker);
          const tweetDate = new Date(tweet.created_at!);

          posts.push({
            id: tweet.id,
            text: tweet.text,
            createdAt: tweetDate,
            containsTicker,
          });

          if (containsTicker && tweetDate >= afterDate) {
            hasValidPost = true;
          }
        }

        const result: VerificationResult = {
          userId,
          username,
          hasValidPost,
          posts,
        };

        if (hasValidPost) {
          logger.success(`✓ @${username} has a valid post with ${this.requiredTicker}`);
        } else {
          logger.warn(`✗ @${username} has no valid post with ${this.requiredTicker}`);
        }

        return result;
      } catch (error: any) {
        lastError = error;
        
        // Check if this is a rate limit error
        if (error.code === 429 || error.message?.includes('429')) {
          this.userTimelineRateLimiter.handleRateLimit();
          
          if (attempt < maxRetries) {
            logger.warn(`⚠️  Rate limited on @${username}. Retrying (${attempt}/${maxRetries})...`);
            continue;
          }
        }
        
        logger.error(`Error verifying user @${username}:`, error.message);
        break;
      }
    }
    
    // Return a failed verification result rather than throwing
    return {
      userId,
      username,
      hasValidPost: false,
      posts: [],
    };
  }

  /**
   * Gets tweet information
   */
  async getTweet(tweetId: string) {
    const maxRetries = 3;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // Use general rate limiter (tweets endpoint: 15 requests / 15 mins)
        await this.generalRateLimiter.waitForSlot();
        
        const tweet = await this.client.v2.singleTweet(tweetId, {
          'tweet.fields': ['created_at', 'author_id'],
        });
        
        // Success! Reset error counter
        this.generalRateLimiter.resetErrors();
        
        return tweet.data;
      } catch (error: any) {
        // Check if this is a rate limit error
        if (error.code === 429 || error.message?.includes('429')) {
          this.generalRateLimiter.handleRateLimit();
          
          if (attempt < maxRetries) {
            logger.warn(`⚠️  Rate limited fetching tweet. Retrying (${attempt}/${maxRetries})...`);
            continue;
          }
        }
        
        logger.error(`Error fetching tweet ${tweetId}:`, error.message);
        throw error;
      }
    }

    throw new Error(`Failed to fetch tweet ${tweetId} after ${maxRetries} attempts`);
  }

  /**
   * Batch verification using search API - MUCH more efficient!
   * Verifies multiple users in a single request instead of one request per user
   */
  async batchVerifyUsersOptimized(
    users: Array<{ userId: string; username: string }>,
    afterDate: Date
  ): Promise<VerificationResult[]> {
    logger.info(`Starting optimized batch verification for ${users.length} users...`);
    
    // Batch size: Twitter allows 512 character queries for Basic tier
    // Format: ($ticker from:user1) OR ($ticker from:user2) OR ...
    // With $elizaOS (8 chars) + " from:" (6) + username (~12) + "() OR " (5) = ~31 chars per user
    // 512 / 31 = ~16 users max, but use 10 for safety margin
    const batchSize = 10;
    const results: VerificationResult[] = [];

    // Initialize all results as failed first
    const resultMap = new Map<string, VerificationResult>();
    for (const user of users) {
      resultMap.set(user.userId, {
        userId: user.userId,
        username: user.username,
        hasValidPost: false,
        posts: [],
      });
    }

    // Process users in batches
    for (let i = 0; i < users.length; i += batchSize) {
      const batch = users.slice(i, Math.min(i + batchSize, users.length));
      const batchNum = Math.floor(i / batchSize) + 1;
      const totalBatches = Math.ceil(users.length / batchSize);
      
      logger.info(`Processing batch ${batchNum}/${totalBatches} (${batch.length} users)...`);

      try {
        // Use general rate limiter (search endpoint: 60 requests / 15 mins)
        await this.generalRateLimiter.waitForSlot();

        // Build search query with proper Twitter search syntax
        // Format: (elizaOS from:user1) OR (elizaOS from:user2) OR ...
        // Note: Remove $ from ticker as Basic tier doesn't support cashtag operator
        const tickerWithoutDollar = this.requiredTicker.replace(/^\$/, '');
        const userQueries = batch.map(u => `(${tickerWithoutDollar} from:${u.username})`);
        const searchQuery = userQueries.join(' OR ');
        
        logger.info(`Search query: ${searchQuery.substring(0, 100)}...`);
        logger.info(`Search query length: ${searchQuery.length} characters`);

        // Validate query length (Basic tier: 512 chars max)
        if (searchQuery.length > 512) {
          throw new Error(`Search query too long (${searchQuery.length} chars). Reduce batch size.`);
        }

        // Search for tweets with the ticker from any of these users
        const tweets = await this.client.v2.search(searchQuery, {
          'tweet.fields': ['created_at', 'author_id'],
          'user.fields': ['username'],
          expansions: ['author_id'],
          max_results: 100,
          start_time: afterDate.toISOString(),
        });

        // Success! Reset error counter
        this.generalRateLimiter.resetErrors();

        // Process found tweets
        const foundUserIds = new Set<string>();
        
        for await (const tweet of tweets) {
          if (!tweet.author_id) continue;
          
          const tweetDate = new Date(tweet.created_at!);
          const containsTicker = tweet.text.includes(this.requiredTicker);
          
          // Find the user in our batch
          const user = batch.find(u => u.userId === tweet.author_id);
          if (!user) continue;

          // Get or create result for this user
          let result = resultMap.get(user.userId)!;
          
          // Add this post to their record
          result.posts.push({
            id: tweet.id,
            text: tweet.text,
            createdAt: tweetDate,
            containsTicker,
          });

          // Mark as having valid post if conditions met
          if (containsTicker && tweetDate >= afterDate) {
            result.hasValidPost = true;
            foundUserIds.add(user.userId);
          }

          resultMap.set(user.userId, result);
        }

        // Log results for this batch
        for (const user of batch) {
          const result = resultMap.get(user.userId)!;
          if (result.hasValidPost) {
            logger.success(`✓ @${user.username} has a valid post with ${this.requiredTicker}`);
          } else {
            logger.warn(`✗ @${user.username} has no valid post with ${this.requiredTicker}`);
          }
        }

        logger.success(`Batch ${batchNum}/${totalBatches} complete: ${foundUserIds.size}/${batch.length} verified`);

      } catch (error: any) {
        logger.error(`Error in batch ${batchNum}:`, error.message);
        if (error.data) {
          logger.error(`Error details:`, JSON.stringify(error.data, null, 2));
        }
        
        // If search fails, fall back to individual verification for this batch
        logger.warn(`⚠️  Batch search failed. Falling back to individual verification for ${batch.length} users...`);
        logger.warn(`⚠️  This will use the slower endpoint (5 req/15min limit)`);
        
        for (const user of batch) {
          try {
            const result = await this.verifyUserPost(user.userId, user.username, afterDate);
            resultMap.set(user.userId, result);
            
            // Add small delay between individual verifications
            await new Promise(resolve => setTimeout(resolve, 500));
          } catch (e: any) {
            logger.error(`Failed to verify @${user.username}:`, e.message);
          }
        }
      }

      // Small delay between batches
      if (i + batchSize < users.length) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }

    // Convert map back to array
    return Array.from(resultMap.values());
  }

  /**
   * Batch verification for multiple users (wrapper with optimization)
   */
  async batchVerifyUsers(
    users: Array<{ userId: string; username: string }>,
    afterDate: Date
  ): Promise<VerificationResult[]> {
    // Check if batch optimization is enabled
    if (this.useBatchOptimization) {
      try {
        return await this.batchVerifyUsersOptimized(users, afterDate);
      } catch (error: any) {
        logger.error('Batch optimization failed completely, falling back to individual verification');
        logger.warn('💡 Tip: Set USE_BATCH_VERIFICATION=false in .env to skip batch attempts');
        // Fall through to individual verification below
      }
    }
    
    // Fall back to individual verification (original method)
    logger.info(`Using individual verification for ${users.length} users (slower but reliable)...`);
    const results: VerificationResult[] = [];

    for (let i = 0; i < users.length; i++) {
      const user = users[i];
      
      try {
        const result = await this.verifyUserPost(user.userId, user.username, afterDate);
        results.push(result);
        
        // Small delay between users for API courtesy
        if (i < users.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      } catch (error: any) {
        logger.error(`Failed to verify @${user.username}:`, error.message);
        results.push({
          userId: user.userId,
          username: user.username,
          hasValidPost: false,
          posts: [],
        });
      }
    }

    return results;
  }
}

