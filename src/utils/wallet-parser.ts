/**
 * Extracts Solana wallet addresses from text
 * Solana addresses are base58 encoded and typically 32-44 characters
 */
export function extractSolanaAddress(text: string): string | null {
  // Solana addresses are base58 encoded, 32-44 characters
  // Valid characters: 123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz
  const solanaAddressRegex = /\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g;
  
  const matches = text.match(solanaAddressRegex);
  
  if (!matches || matches.length === 0) {
    return null;
  }
  
  // Return the first valid-looking address
  // Filter out common false positives
  for (const match of matches) {
    // Check if it's not just repeated characters
    const uniqueChars = new Set(match.split(''));
    if (uniqueChars.size < 10) {
      continue;
    }
    
    // Basic validation: should be between 32-44 characters
    if (match.length >= 32 && match.length <= 44) {
      return match;
    }
  }
  
  return matches[0] || null;
}

/**
 * Validates if a string is a valid Solana address format
 */
export function isValidSolanaAddress(address: string): boolean {
  if (!address || address.length < 32 || address.length > 44) {
    return false;
  }
  
  // Check if it only contains base58 characters
  const base58Regex = /^[1-9A-HJ-NP-Za-km-z]+$/;
  if (!base58Regex.test(address)) {
    return false;
  }
  
  // Check for reasonable character diversity
  const uniqueChars = new Set(address.split(''));
  if (uniqueChars.size < 10) {
    return false;
  }
  
  return true;
}

