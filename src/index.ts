import 'dotenv/config';
import { logger } from './utils/logger';

/**
 * Main entry point - displays help and usage information
 */
function main() {
  console.log(`
╔══════════════════════════════════════════════════════════════╗
║          Twitter Airdrop Scanner & Distributor               ║
╚══════════════════════════════════════════════════════════════╝

A tool to scan Twitter for airdrop campaign participants, verify
their posts, and distribute tokens on Solana.

USAGE:
  bun run scan         - Scan campaign tweet and verify participants
  bun run distribute   - Distribute tokens to verified participants
  bun run check        - Check eligibility status of all participants

SETUP:
  1. Copy .env.example to .env
  2. Fill in your Twitter API credentials
  3. Add your Solana wallet private key (base58 encoded)
  4. Configure campaign details (tweet ID, ticker, etc.)

WORKFLOW:
  1. Run 'bun run scan' to find and verify participants
  2. Review the generated participants.json file
  3. Run 'bun run distribute' to send tokens
  4. Run 'bun run check' anytime to see status

For more information, see README.md
`);

  logger.info('Ready to start! Use one of the commands above.');
}

main();

