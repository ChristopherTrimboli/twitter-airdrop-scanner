import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
} from '@solana/web3.js';
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getAccount,
  getMint,
} from '@solana/spl-token';
import type { Config } from './types';
import { logger } from './utils/logger';
import bs58 from 'bs58';

export class SolanaClient {
  private connection: Connection;
  private payer: Keypair;
  private tokenMint: PublicKey;
  private airdropAmount: number;
  private tokenDecimals: number | null = null;

  constructor(config: Config) {
    this.connection = new Connection(config.solana.rpcUrl, 'confirmed');
    
    // Decode the private key from base58
    try {
      const privateKeyBytes = bs58.decode(config.solana.privateKey);
      this.payer = Keypair.fromSecretKey(privateKeyBytes);
      logger.info(`Loaded wallet: ${this.payer.publicKey.toBase58()}`);
    } catch (error) {
      throw new Error('Invalid Solana private key. Must be base58 encoded.');
    }

    this.tokenMint = new PublicKey(config.token.mintAddress);
    this.airdropAmount = config.token.airdropAmount;
  }

  /**
   * Gets the token decimals (cached)
   */
  private async getTokenDecimals(): Promise<number> {
    if (this.tokenDecimals !== null) {
      return this.tokenDecimals;
    }

    try {
      const mintInfo = await getMint(this.connection, this.tokenMint);
      this.tokenDecimals = mintInfo.decimals;
      logger.info(`Token decimals: ${this.tokenDecimals}`);
      return this.tokenDecimals;
    } catch (error: any) {
      logger.error('Error getting token decimals:', error.message);
      // Default to 9 decimals if we can't fetch it
      logger.warn('Defaulting to 9 decimals');
      this.tokenDecimals = 9;
      return 9;
    }
  }

  /**
   * Converts human-readable amount to raw token amount with decimals
   */
  private async toRawAmount(amount: number): Promise<bigint> {
    const decimals = await this.getTokenDecimals();
    return BigInt(Math.floor(amount * Math.pow(10, decimals)));
  }

  /**
   * Gets the token balance of the payer's account (in human-readable format)
   */
  async getPayerTokenBalance(): Promise<number> {
    try {
      const payerTokenAccount = await getAssociatedTokenAddress(
        this.tokenMint,
        this.payer.publicKey
      );

      const accountInfo = await getAccount(this.connection, payerTokenAccount);
      const decimals = await this.getTokenDecimals();
      
      // Convert from raw amount to human-readable amount
      const rawBalance = Number(accountInfo.amount);
      const humanReadable = rawBalance / Math.pow(10, decimals);
      
      return humanReadable;
    } catch (error: any) {
      logger.error('Error getting payer token balance:', error.message);
      return 0;
    }
  }

  /**
   * Checks if a wallet has sufficient balance for all airdrops
   */
  async checkSufficientBalance(recipientCount: number): Promise<boolean> {
    const balance = await this.getPayerTokenBalance();
    const required = this.airdropAmount * recipientCount;
    
    logger.info(`Current balance: ${balance} tokens`);
    logger.info(`Required balance: ${required} tokens (${recipientCount} recipients × ${this.airdropAmount})`);
    
    return balance >= required;
  }

  /**
   * Sends tokens to a recipient
   */
  async sendTokens(recipientAddress: string): Promise<string> {
    try {
      const recipient = new PublicKey(recipientAddress);
      
      // Get the token accounts
      const sourceTokenAccount = await getAssociatedTokenAddress(
        this.tokenMint,
        this.payer.publicKey
      );

      const destinationTokenAccount = await getAssociatedTokenAddress(
        this.tokenMint,
        recipient
      );

      // Check if recipient token account exists
      let accountExists = true;
      try {
        await getAccount(this.connection, destinationTokenAccount);
      } catch {
        accountExists = false;
      }

      const transaction = new Transaction();

      // Create associated token account if it doesn't exist
      if (!accountExists) {
        logger.info(`Creating token account for ${recipientAddress}...`);
        transaction.add(
          createAssociatedTokenAccountInstruction(
            this.payer.publicKey,
            destinationTokenAccount,
            recipient,
            this.tokenMint
          )
        );
      }

      // Convert amount to raw units with decimals
      const rawAmount = await this.toRawAmount(this.airdropAmount);

      // Add transfer instruction
      transaction.add(
        createTransferInstruction(
          sourceTokenAccount,
          destinationTokenAccount,
          this.payer.publicKey,
          rawAmount
        )
      );

      // Send transaction
      logger.info(`Sending ${this.airdropAmount} tokens (${rawAmount.toString()} raw units) to ${recipientAddress}...`);
      const signature = await sendAndConfirmTransaction(
        this.connection,
        transaction,
        [this.payer],
        {
          commitment: 'confirmed',
        }
      );

      logger.success(`✓ Sent ${this.airdropAmount} tokens to ${recipientAddress}`);
      logger.info(`Transaction: https://solscan.io/tx/${signature}`);

      return signature;
    } catch (error: any) {
      logger.error(`Failed to send tokens to ${recipientAddress}:`, error.message);
      throw error;
    }
  }

  /**
   * Batch send tokens to multiple recipients
   */
  async batchSendTokens(recipients: string[]): Promise<Map<string, { success: boolean; signature?: string; error?: string }>> {
    logger.info(`Starting batch token distribution to ${recipients.length} recipients...`);
    
    const results = new Map<string, { success: boolean; signature?: string; error?: string }>();

    // Check sufficient balance first
    const hasSufficientBalance = await this.checkSufficientBalance(recipients.length);
    if (!hasSufficientBalance) {
      throw new Error('Insufficient token balance for airdrop');
    }

    for (const recipient of recipients) {
      try {
        const signature = await this.sendTokens(recipient);
        results.set(recipient, { success: true, signature });
        
        // Small delay between transactions
        await new Promise(resolve => setTimeout(resolve, 2000));
      } catch (error: any) {
        logger.error(`Failed to send to ${recipient}:`, error.message);
        results.set(recipient, { success: false, error: error.message });
      }
    }

    const successCount = Array.from(results.values()).filter(r => r.success).length;
    logger.success(`Completed: ${successCount}/${recipients.length} successful transfers`);

    return results;
  }

  /**
   * Validates if an address is a valid Solana public key
   */
  static isValidAddress(address: string): boolean {
    try {
      new PublicKey(address);
      return true;
    } catch {
      return false;
    }
  }
}

