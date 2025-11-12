import { z } from 'zod';
import type { Config } from './types';

const configSchema = z.object({
  twitter: z.object({
    apiKey: z.string().min(1, 'Twitter API key is required'),
    apiSecret: z.string().min(1, 'Twitter API secret is required'),
    accessToken: z.string().min(1, 'Twitter access token is required'),
    accessSecret: z.string().min(1, 'Twitter access secret is required'),
    bearerToken: z.string().min(1, 'Twitter bearer token is required'),
  }),
  solana: z.object({
    privateKey: z.string().min(1, 'Solana private key is required'),
    rpcUrl: z.string().url('Valid Solana RPC URL is required'),
  }),
  token: z.object({
    mintAddress: z.string().min(1, 'Token mint address is required'),
    airdropAmount: z.number().positive('Airdrop amount must be positive'),
  }),
  campaign: z.object({
    tweetId: z.string().min(1, 'Campaign tweet ID is required'),
    requiredTicker: z.string().min(1, 'Required ticker is required'),
    durationHours: z.number().positive('Campaign duration must be positive'),
  }),
  rateLimit: z.object({
    maxRequestsPerMinute: z.number().positive().default(18),
    requestsPerWindow: z.number().positive().default(4),
    windowMinutes: z.number().positive().default(15),
  }),
  optimization: z.object({
    useBatchVerification: z.boolean().default(true),
  }),
});

export function loadConfig(): Config {
  const config: Config = {
    twitter: {
      apiKey: process.env.TWITTER_API_KEY || '',
      apiSecret: process.env.TWITTER_API_SECRET || '',
      accessToken: process.env.TWITTER_ACCESS_TOKEN || '',
      accessSecret: process.env.TWITTER_ACCESS_SECRET || '',
      bearerToken: process.env.TWITTER_BEARER_TOKEN || '',
    },
    solana: {
      privateKey: process.env.SOLANA_PRIVATE_KEY || '',
      rpcUrl: process.env.SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com',
    },
    token: {
      mintAddress: process.env.TOKEN_MINT_ADDRESS || '',
      airdropAmount: parseInt(process.env.AIRDROP_AMOUNT || '420', 10),
    },
    campaign: {
      tweetId: process.env.CAMPAIGN_TWEET_ID || '',
      requiredTicker: process.env.REQUIRED_TICKER || '$elizaOS',
      durationHours: parseInt(process.env.CAMPAIGN_DURATION_HOURS || '48', 10),
    },
    rateLimit: {
      maxRequestsPerMinute: parseInt(process.env.MAX_REQUESTS_PER_MINUTE || '18', 10),
      requestsPerWindow: parseInt(process.env.REQUESTS_PER_WINDOW || '4', 10),
      windowMinutes: parseInt(process.env.WINDOW_MINUTES || '15', 10),
    },
    optimization: {
      useBatchVerification: process.env.USE_BATCH_VERIFICATION !== 'false',
    },
  };

  try {
    return configSchema.parse(config);
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('Configuration validation failed:');
      error.issues.forEach((err: z.ZodIssue) => {
        console.error(`  - ${err.path.join('.')}: ${err.message}`);
      });
      throw new Error('Invalid configuration. Please check your .env file.');
    }
    throw error;
  }
}

