# Twitter Airdrop Scanner

A robust TypeScript + Bun application for managing Twitter-based token airdrops on Solana. This tool automates the process of scanning Twitter comments, verifying user posts, and distributing SPL tokens to eligible participants.

📚 **[Quick Start](QUICKSTART.md)** | 🔧 **[Setup Guide](SETUP_GUIDE.md)** | 👛 **[Phantom Wallet Guide](PHANTOM_WALLET_GUIDE.md)** | 📖 **[Project Overview](PROJECT_OVERVIEW.md)**

## 🎯 Features

- **Automated Comment Scanning**: Fetches all replies to a campaign tweet
- **Wallet Address Extraction**: Automatically extracts Solana wallet addresses from comments
- **Batch Verification Optimization**: Verifies multiple users in single API requests (when possible)
- **Post Verification**: Verifies that users actually posted with the required ticker
- **Duplicate Prevention**: Handles duplicate comments and wallets intelligently
- **Token Distribution**: Automated SPL token distribution with proper decimal handling
- **Smart Dual-Window Rate Limiting**: Separate rate limiters for different Twitter API endpoints
- **Automatic Retry Logic**: Retries failed requests and transactions with exponential backoff
- **Twitter Thread Generation**: Auto-generates Twitter-ready announcement threads with transaction links
- **Balance Checking**: Real-time token balance validation before distribution
- **Failed Transaction Retry**: Dedicated retry mechanism for failed distributions
- **Comprehensive Logging**: Detailed logs with timestamps and color coding
- **Results Tracking**: Saves all results to JSON/CSV for audit trails

## 📋 Prerequisites

- [Bun](https://bun.sh/) (latest version)
- [Twitter Developer Account](https://developer.twitter.com/) with API access (v2)
- Solana wallet with SPL tokens for distribution
- Node.js 18+ (for compatibility)

## 🚀 Quick Start

### 1. Installation

```bash
# Clone or navigate to the project
cd twitter-airdrop-scanner

# Install dependencies
bun install
```

### 2. Configuration

Copy the example environment file and configure it:

```bash
cp env.example .env
```

Edit `.env` and fill in your credentials (see `env.example` for detailed documentation):

```env
# Twitter API Credentials
TWITTER_API_KEY=your_api_key_here
TWITTER_API_SECRET=your_api_secret_here
TWITTER_ACCESS_TOKEN=your_access_token_here
TWITTER_ACCESS_SECRET=your_access_secret_here
TWITTER_BEARER_TOKEN=your_bearer_token_here

# Solana Configuration
SOLANA_PRIVATE_KEY=your_base58_encoded_private_key_here
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com

# Token Configuration
TOKEN_MINT_ADDRESS=your_spl_token_mint_address_here
AIRDROP_AMOUNT=420

# Campaign Configuration
CAMPAIGN_TWEET_ID=1234567890123456789
REQUIRED_TICKER=$elizaOS
CAMPAIGN_DURATION_HOURS=48

# Rate Limiting (Optional - adjust based on your Twitter API tier)
# Basic tier default: 4 requests per 15-minute window (critical limit!)
REQUESTS_PER_WINDOW=4       # Max requests per 15-min window (Basic: 4, matches 5 API limit with buffer)
WINDOW_MINUTES=15           # Window duration in minutes
MAX_REQUESTS_PER_MINUTE=18  # Additional per-minute limit (18/min = ~1.2/min sustained)

# For Free tier users:
# REQUESTS_PER_WINDOW=3
# MAX_REQUESTS_PER_MINUTE=10

# For Pro tier users:
# REQUESTS_PER_WINDOW=180     # Much higher limits
# MAX_REQUESTS_PER_MINUTE=300
```

### 3. Getting Twitter API Credentials

1. Go to [Twitter Developer Portal](https://developer.twitter.com/en/portal/dashboard)
2. Create a new App (or use existing one)
3. Navigate to "Keys and tokens" tab
4. Generate and copy:
   - API Key & Secret
   - Access Token & Secret
   - Bearer Token
5. Make sure your app has **Read and Write** permissions

**📊 API Tier Limits (from official Twitter docs):**
- **Free Tier**: 
  - `GET /2/users/:id/tweets`: **1 request / 15 mins** ⚠️ (slowest!)
  - Default config: `REQUESTS_PER_WINDOW=0` (basically unusable for bulk verification)
- **Basic Tier**: 
  - `GET /2/users/:id/tweets`: **5 requests / 15 mins** ⚠️ (bottleneck!)
  - `GET /2/tweets/search/recent`: 60 requests / 15 mins
  - Default config: `REQUESTS_PER_WINDOW=4` (safe buffer)
  - **Expected: ~4 users every 15 mins = ~16 users/hour**
- **Pro Tier**: 
  - `GET /2/users/:id/tweets`: **900 requests / 15 mins**
  - Much faster processing possible
  - Default config: `REQUESTS_PER_WINDOW=180`

### 4. Getting Solana Private Key

#### Option A: From Phantom Wallet (Easiest)

If you have a Phantom wallet:

```bash
bun run phantom-to-key
```

Paste your 12 or 24-word recovery phrase when prompted. The script will output your private key in base58 format.

#### Option B: From Keypair JSON File

If you have a keypair JSON file:

```bash
bun run convert-keypair ~/.config/solana/id.json
```

**⚠️ SECURITY WARNING**: Never commit your `.env` file or share your private keys!

## 📖 Usage

### Step 1: Scan and Verify Participants

Run the scanner to find all participants and verify their posts:

```bash
bun run scan
```

This will:
1. Fetch all replies to your campaign tweet
2. Extract wallet addresses from comments
3. Verify each user posted with the required ticker
4. Save results to `participants.json`

### Step 2: Review Results

Check the eligibility report:

```bash
bun run check
```

This displays:
- Verified participants (eligible for airdrop)
- Unverified participants (didn't post with ticker)
- Distribution status
- Transaction links for completed distributions

### Step 3: Check Your Balance

Before distributing, verify you have sufficient tokens:

```bash
bun run balance
```

This shows:
- Your current token balance
- Required balance for distribution
- Whether you have enough tokens

### Step 4: Distribute Tokens

Send tokens to all verified participants:

```bash
bun run distribute
```

This will:
1. Automatically detect token decimals
2. Check your wallet balance
3. Create token accounts if needed
4. Send tokens to each verified participant
5. Update `participants.json` with transaction signatures

### Step 5: Retry Failed Transactions (if needed)

If some transactions failed (e.g., network issues):

```bash
bun run retry
```

This automatically retries all failed distributions.

### Step 6: Generate Twitter Announcement

Create a Twitter-ready thread with all transaction links:

```bash
bun run twitter
```

This generates:
- `twitter-thread.txt` - Ready to copy/paste to Twitter
- `distribution-report.csv` - CSV report for spreadsheets

## 📁 Project Structure

```
twitter-airdrop-scanner/
├── src/
│   ├── config.ts              # Configuration loader with validation
│   ├── twitter-client.ts      # Twitter API with batch optimization
│   ├── solana-client.ts       # Solana blockchain with decimal handling
│   ├── scanner.ts             # Main scanning logic
│   ├── distribute.ts          # Token distribution logic
│   ├── retry-failed.ts        # Retry failed distributions
│   ├── twitter-summary.ts     # Generate Twitter announcement thread
│   ├── check-eligibility.ts   # Status checking utility
│   ├── index.ts               # Entry point with help
│   ├── types/
│   │   └── index.ts           # TypeScript type definitions
│   └── utils/
│       ├── wallet-parser.ts   # Wallet address extraction
│       ├── rate-limiter.ts    # Dual-window rate limiting
│       └── logger.ts          # Logging utility
├── scripts/
│   ├── check-balance.ts       # Check wallet token balance
│   ├── verify-config.ts       # Verify configuration
│   ├── phantom-to-key.ts      # Convert Phantom wallet
│   └── convert-keypair.ts     # Convert keypair JSON
├── participants.json          # Generated after scan
├── twitter-thread.txt         # Generated Twitter thread
├── distribution-report.csv    # CSV report of distributions
├── package.json
├── tsconfig.json
├── env.example
├── .gitignore
└── README.md
```

## 🔧 Configuration Options

### Twitter API Settings

- `TWITTER_API_KEY`: Your Twitter app's API key
- `TWITTER_API_SECRET`: Your Twitter app's API secret
- `TWITTER_ACCESS_TOKEN`: Your access token
- `TWITTER_ACCESS_SECRET`: Your access token secret
- `TWITTER_BEARER_TOKEN`: Your bearer token

### Solana Settings

- `SOLANA_PRIVATE_KEY`: Base58-encoded private key of your wallet
- `SOLANA_RPC_URL`: Solana RPC endpoint
  - Mainnet: `https://api.mainnet-beta.solana.com`
  - Devnet (testing): `https://api.devnet.solana.com`

### Campaign Settings

- `CAMPAIGN_TWEET_ID`: The tweet ID of your campaign post
  - Find this in the tweet URL: `twitter.com/user/status/{TWEET_ID}`
- `REQUIRED_TICKER`: The ticker users must include in their posts (e.g., `$elizaOS`)
- `CAMPAIGN_DURATION_HOURS`: How long the campaign runs (default: 48)
- `AIRDROP_AMOUNT`: Number of tokens to send per participant

### Rate Limiting & Optimization

- `MAX_REQUESTS_PER_MINUTE`: Per-minute rate limit (default: 18)
- `REQUESTS_PER_WINDOW`: Requests per 15-minute window (default: 4 for Basic tier)
- `WINDOW_MINUTES`: Window duration (default: 15)
- `USE_BATCH_VERIFICATION`: Enable batch optimization (default: true)

The tool uses dual-window rate limiting:
- **Per-minute**: Prevents burst requests
- **15-minute**: Matches Twitter's strict endpoint limits

Batch optimization attempts to verify multiple users per request (faster), with automatic fallback to individual verification if batch fails.

## 📊 Output Files

### participants.json

Contains all campaign data and participant information:

```json
{
  "campaign": {
    "tweetId": "1234567890",
    "ticker": "$elizaOS",
    "startTime": "2024-01-01T00:00:00.000Z",
    "endTime": "2024-01-03T00:00:00.000Z",
    "airdropAmount": 420
  },
  "summary": {
    "totalComments": 150,
    "commentsWithWallets": 120,
    "verifiedParticipants": 80,
    "uniqueWallets": 75
  },
  "participants": [
    {
      "twitterUserId": "123456789",
      "twitterUsername": "example_user",
      "walletAddress": "ABC123...",
      "verified": true,
      "distributed": true,
      "transactionSignature": "xyz789..."
    }
  ]
}
```

## 🛡️ Security Best Practices

1. **Never commit `.env` file** - It's in `.gitignore` by default (use `env.example` as template)
2. **Use environment-specific RPC URLs** - Test on devnet first
3. **Start with small amounts** - Test with minimal token amounts first
4. **Backup your private keys** - Store them securely offline
5. **Review participants.json** - Check eligibility before distributing
6. **Monitor your wallet** - Ensure sufficient balance before distribution

## 🐛 Troubleshooting

### "Configuration validation failed"

- Check that all required environment variables are set in `.env`
- Ensure there are no extra spaces or quotes around values

### "Invalid Solana private key"

- Make sure your private key is base58 encoded
- The key should be 88 characters long (typically)
- Don't include the bracket characters `[]` from JSON format

### "Rate limit reached" / HTTP 429 Errors

The tool includes intelligent dual-window rate limiting with exponential backoff:

- **15-Minute Window Tracking**: Enforces the strict `GET /2/users/:id/tweets` limit (5 req/15min for Basic)
- **Per-Minute Secondary Limit**: Prevents burst requests that could trigger other endpoint limits
- **Automatic Retry**: Will retry failed requests up to 3 times
- **Exponential Backoff**: Waits 15s, 30s, 60s, etc. on consecutive 429 errors
- **Progress Tracking**: Shows rate limit backoff status in real-time

**Understanding the 15-Minute Window:**
The tool will show messages like:
```
⏳ 15-min rate limit reached (4/4). Waiting 12m 34s...
```
This is **normal behavior** for Basic tier - the API only allows 5 requests per 15 minutes for user timeline fetching.

**For Basic Tier users** (default: 4 req/15min window):
- **Expect ~16 users per hour** with the default settings
- For your 27 users: **~1.5-2 hours total** (this is the API limit, not a bug!)
- You should rarely see 429 errors if you don't modify the defaults
- If you do see 429s, reduce `REQUESTS_PER_WINDOW` to 3

**For Free Tier users**:
- Free tier has **1 request / 15 mins** for user timelines
- This tool is **not practical** for free tier bulk verification
- Consider upgrading to Basic tier ($200/month)

**For Pro Tier users**:
- Set `REQUESTS_PER_WINDOW=180` and `MAX_REQUESTS_PER_MINUTE=300`
- Can process **hundreds of users per hour**

**Note**: The 15-minute window limit on `GET /2/users/:id/tweets` is the bottleneck for all tiers. The tool accurately enforces this to prevent 429 errors.

### "Insufficient token balance"

Use `bun run balance` to check your token balance:

```bash
bun run balance
```

This will show:
- Your current token balance (with proper decimal conversion)
- Required balance for distribution
- How many more tokens you need (if insufficient)

Remember:
- Tokens needed = participants × airdrop_amount
- Verify you're connected to the correct network (mainnet/devnet)
- The tool automatically handles token decimals (6, 9, etc.)

### "Transaction simulation failed" / Decimal errors

The tool automatically detects and handles token decimals. If you see simulation errors:

1. Run `bun run balance` to verify your actual balance
2. Check that `TOKEN_MINT_ADDRESS` is correct
3. Ensure your wallet has the token (not just SOL)

The scanner automatically converts human-readable amounts (420 tokens) to raw amounts with proper decimals.

### No comments found

- Verify the tweet ID is correct
- Ensure the tweet exists and is public
- Check that your Twitter API has proper permissions
- Note: Very recent tweets might not be indexed yet

## 📝 Example Campaign Tweet

```
We don't do this often but...

For every person who makes a tweet with the $elizaOS ticker, 
Shaw will personally send you 420 tokens!

- post the tweet.
- comment under this post with your wallet address.
- profit.

It's time to PUMP IT UP.

(valid for 48 hours from this post)
```

## 🔄 Complete Workflow Example

```bash
# 1. Set up configuration
cp env.example .env
# Edit .env with your credentials

# 2. Run the scanner
bun run scan
# Output: Found 150 comments, 75 verified unique wallets
# Creates: participants.json

# 3. Check eligibility
bun run check
# Review the detailed report

# 4. Check your token balance
bun run balance
# Output: Current Balance: 50,000 tokens
#         Required: 31,500 tokens (75 × 420)
#         ✅ Sufficient balance!

# 5. Distribute tokens
bun run distribute
# Output: Successfully distributed tokens to 75 wallets
# Updates: participants.json with transaction signatures

# 6. Retry any failures (if needed)
bun run retry
# Output: Found 2 failed distributions, retrying...
#         ✅ All retries successful!

# 7. Generate Twitter announcement
bun run twitter
# Output: Twitter thread saved to twitter-thread.txt
#         CSV report saved to distribution-report.csv

# 8. Verify all complete
bun run check
# Confirm all distributions are complete
```

## 🚦 Available Scripts

```bash
# Main Workflow
bun run scan             # 1. Scan campaign tweet and verify participants
bun run balance          # 2. Check your token balance
bun run distribute       # 3. Distribute tokens to verified participants
bun run retry            # 4. Retry any failed distributions
bun run twitter          # 5. Generate Twitter announcement thread

# Status & Reporting
bun run check            # Check eligibility status of all participants
bun run start            # Show help and usage information

# Development
bun run dev              # Run in development mode with auto-reload

# Utility Scripts
bun run verify-config    # Test your configuration and Solana connection
bun run phantom-to-key   # Convert Phantom wallet recovery phrase to private key
bun run convert-keypair  # Convert Solana keypair JSON to base58 format
```

### Detailed Script Descriptions

**Check Balance** (`bun run balance`)
```bash
bun run balance
```
Displays your current token balance with decimal conversion, required balance for campaign, and whether you have sufficient funds.

**Retry Failed Distributions** (`bun run retry`)
```bash
bun run retry
```
Automatically finds and retries all failed distributions. Useful for network issues or transaction timeouts. Updates `participants.json` with successful transactions.

**Generate Twitter Thread** (`bun run twitter`)
```bash
bun run twitter
```
Creates Twitter-ready announcement content:
- `twitter-thread.txt` - Formatted thread with all recipients and transaction links
- `distribution-report.csv` - CSV export for spreadsheets

**Verify Configuration**
```bash
bun run verify-config
```
Tests your `.env` configuration, checks Solana connectivity, and displays your wallet balance.

**Convert Phantom Wallet**
```bash
bun run phantom-to-key
```
Converts a Phantom wallet recovery phrase (12 or 24 words) to a base58 private key. Simply run the command and paste your recovery phrase when prompted.

**Convert Keypair File**
```bash
bun run convert-keypair ~/.config/solana/id.json
```
Converts a Solana keypair JSON file (like those from `solana-keygen`) to base58 format for use in `.env`.

## 📦 Dependencies

- **@solana/web3.js** (^1.98.4) - Solana blockchain interaction
- **@solana/spl-token** (^0.4.14) - SPL token operations with decimal handling
- **twitter-api-v2** (^1.27.0) - Twitter API v2 client
- **@scure/bip32** (^2.0.1) - HD wallet key derivation
- **@scure/bip39** (^2.0.1) - Mnemonic phrase handling
- **bs58** (^6.0.0) - Base58 encoding/decoding
- **dotenv** (^17.2.3) - Environment variable management
- **zod** (^4.1.12) - Runtime type validation

## 🤝 Contributing

Contributions are welcome! Please ensure:

1. Code follows TypeScript best practices
2. Add appropriate error handling
3. Update README if adding features
4. Test thoroughly on devnet before mainnet

## ⚖️ License

MIT License - feel free to use this for your own airdrops!

## ⚠️ Disclaimer

This tool is provided as-is. Always test thoroughly on devnet before using with real tokens. The authors are not responsible for any loss of funds due to misconfiguration or bugs. Use at your own risk.

## 🙏 Acknowledgments

Built with modern TypeScript, Bun, and the amazing Solana and Twitter API ecosystems.
