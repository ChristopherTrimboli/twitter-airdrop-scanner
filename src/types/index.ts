export interface Config {
  twitter: {
    apiKey: string;
    apiSecret: string;
    accessToken: string;
    accessSecret: string;
    bearerToken: string;
  };
  solana: {
    privateKey: string;
    rpcUrl: string;
  };
  token: {
    mintAddress: string;
    airdropAmount: number;
  };
  campaign: {
    tweetId: string;
    requiredTicker: string;
    durationHours: number;
  };
  rateLimit: {
    maxRequestsPerMinute: number;
    requestsPerWindow: number;
    windowMinutes: number;
  };
  optimization: {
    useBatchVerification: boolean;
  };
}

export interface Comment {
  id: string;
  text: string;
  authorId: string;
  authorUsername: string;
  createdAt: Date;
  walletAddress?: string;
}

export interface Participant {
  twitterUserId: string;
  twitterUsername: string;
  walletAddress: string;
  commentId: string;
  verified: boolean;
  verificationDetails?: {
    hasValidPost: boolean;
    postId?: string;
    postText?: string;
    timestamp?: Date;
  };
  distributed: boolean;
  transactionSignature?: string;
  error?: string;
}

export interface VerificationResult {
  userId: string;
  username: string;
  hasValidPost: boolean;
  posts: Array<{
    id: string;
    text: string;
    createdAt: Date;
    containsTicker: boolean;
  }>;
}

