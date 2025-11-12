import { logger } from './logger';

/**
 * Rate limiter with exponential backoff support
 * Supports both short-term (per-minute) and long-term (15-minute) rate limiting
 */
export class RateLimiter {
  private requests: number[] = [];
  private maxRequests: number;
  private windowMs: number;
  private backoffMs: number = 0;
  private consecutiveErrors: number = 0;
  
  // 15-minute window tracking (for Basic tier: 5 requests / 15 mins)
  private longWindowRequests: number[] = [];
  private maxRequestsPerLongWindow: number;
  private longWindowMs: number;

  constructor(
    maxRequests: number, 
    windowMs: number = 60000,
    maxRequestsPerLongWindow: number = 4,
    longWindowMinutes: number = 15
  ) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxRequestsPerLongWindow = maxRequestsPerLongWindow;
    this.longWindowMs = longWindowMinutes * 60 * 1000;
  }

  async waitForSlot(): Promise<void> {
    const now = Date.now();
    
    // If we're in backoff mode, wait it out
    if (this.backoffMs > 0) {
      logger.warn(`⏳ Rate limit backoff: waiting ${Math.ceil(this.backoffMs / 1000)}s...`);
      await this.sleep(this.backoffMs);
      this.backoffMs = 0;
    }
    
    // Remove requests older than both windows
    this.requests = this.requests.filter(time => now - time < this.windowMs);
    this.longWindowRequests = this.longWindowRequests.filter(time => now - time < this.longWindowMs);
    
    // Check 15-minute window first (more restrictive for Basic tier)
    if (this.longWindowRequests.length >= this.maxRequestsPerLongWindow) {
      const oldestRequest = this.longWindowRequests[0];
      const waitTime = this.longWindowMs - (now - oldestRequest) + 1000; // Add 1s buffer
      
      if (waitTime > 0) {
        const minutes = Math.ceil(waitTime / 60000);
        const seconds = Math.ceil((waitTime % 60000) / 1000);
        logger.warn(`⏳ 15-min rate limit reached (${this.longWindowRequests.length}/${this.maxRequestsPerLongWindow}). Waiting ${minutes}m ${seconds}s...`);
        await this.sleep(waitTime);
      }
      
      // Clean up again after waiting
      this.longWindowRequests = this.longWindowRequests.filter(time => Date.now() - time < this.longWindowMs);
    }
    
    // Check per-minute window
    if (this.requests.length >= this.maxRequests) {
      const oldestRequest = this.requests[0];
      const waitTime = this.windowMs - (now - oldestRequest) + 100; // Add 100ms buffer
      
      if (waitTime > 0) {
        logger.warn(`⏳ Per-minute rate limit reached. Waiting ${Math.ceil(waitTime / 1000)}s...`);
        await this.sleep(waitTime);
      }
      
      // Clean up again after waiting
      this.requests = this.requests.filter(time => Date.now() - time < this.windowMs);
    }
    
    // Record this request in both windows
    const timestamp = Date.now();
    this.requests.push(timestamp);
    this.longWindowRequests.push(timestamp);
  }

  /**
   * Called when a 429 error occurs to trigger exponential backoff
   */
  handleRateLimit(): void {
    this.consecutiveErrors++;
    
    // Exponential backoff: 15s, 30s, 60s, 120s, etc. (capped at 5 minutes)
    const baseDelay = 15000;
    const maxDelay = 300000; // 5 minutes
    this.backoffMs = Math.min(
      baseDelay * Math.pow(2, this.consecutiveErrors - 1),
      maxDelay
    );
    
    logger.warn(`⚠️  Rate limit error #${this.consecutiveErrors}. Next request will wait ${Math.ceil(this.backoffMs / 1000)}s`);
  }

  /**
   * Reset error count on successful request
   */
  resetErrors(): void {
    if (this.consecutiveErrors > 0) {
      logger.success(`✓ Rate limit recovered after ${this.consecutiveErrors} errors`);
      this.consecutiveErrors = 0;
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  reset(): void {
    this.requests = [];
    this.longWindowRequests = [];
    this.backoffMs = 0;
    this.consecutiveErrors = 0;
  }
}

