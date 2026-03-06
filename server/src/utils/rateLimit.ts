import fs from "fs"
import path from "path"
import os from "os"

interface RateLimitRecord {
  count: number
  resetTime: number
}

/**
 * Get platform-appropriate cache directory for rate limit storage
 */
function getCacheDir(): string {
  const platform = process.platform
  let baseDir: string

  if (platform === "darwin") {
    baseDir = path.join(os.homedir(), "Library", "Caches", "LaTeX Studio")
  } else if (platform === "win32") {
    baseDir = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "LaTeX Studio")
  } else {
    const xdgCacheHome = process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache")
    baseDir = path.join(xdgCacheHome, "LaTeX Studio")
  }

  return baseDir
}

const RATE_LIMIT_FILE = path.join(getCacheDir(), "rate-limit.json")

/**
 * Rate limiter with persistent file-based storage
 * Survives server restarts
 */
export class PersistentRateLimiter {
  private readonly limit: number
  private readonly window: number
  private readonly key: string

  constructor(limit: number, windowMs: number, key: string = "default") {
    this.limit = limit
    this.window = windowMs
    this.key = key
    this.ensureStorageExists()
  }

  private ensureStorageExists(): void {
    const dir = path.dirname(RATE_LIMIT_FILE)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }
    if (!fs.existsSync(RATE_LIMIT_FILE)) {
      fs.writeFileSync(RATE_LIMIT_FILE, JSON.stringify({}), "utf-8")
    }
  }

  private readRecords(): Record<string, RateLimitRecord> {
    try {
      const content = fs.readFileSync(RATE_LIMIT_FILE, "utf-8")
      return JSON.parse(content)
    } catch {
      return {}
    }
  }

  private writeRecords(records: Record<string, RateLimitRecord>): void {
    try {
      fs.writeFileSync(RATE_LIMIT_FILE, JSON.stringify(records, null, 2), "utf-8")
    } catch (error) {
      console.error("[RateLimiter] Failed to write rate limit records:", error)
    }
  }

  /**
   * Check if an identifier (IP, userId, etc.) is within the rate limit
   * Returns true if allowed, false if rate limited
   */
  check(identifier: string): boolean {
    const now = Date.now()
    const records = this.readRecords()
    const key = `${this.key}:${identifier}`
    const record = records[key]

    // Create new record if doesn't exist or expired
    if (!record || now >= record.resetTime) {
      records[key] = {
        count: 1,
        resetTime: now + this.window,
      }
      this.writeRecords(records)
      this.cleanupExpired(records)
      return true
    }

    // Check limit
    if (record.count >= this.limit) {
      return false
    }

    // Increment count
    record.count++
    records[key] = record
    this.writeRecords(records)
    return true
  }

  /**
   * Get remaining requests for an identifier
   */
  getRemaining(identifier: string): number {
    const records = this.readRecords()
    const key = `${this.key}:${identifier}`
    const record = records[key]

    if (!record || Date.now() >= record.resetTime) {
      return this.limit
    }

    return Math.max(0, this.limit - record.count)
  }

  /**
   * Get reset time for an identifier
   */
  getResetTime(identifier: string): number | null {
    const records = this.readRecords()
    const key = `${this.key}:${identifier}`
    const record = records[key]

    if (!record) return null
    return record.resetTime
  }

  /**
   * Reset rate limit for an identifier
   */
  reset(identifier: string): void {
    const records = this.readRecords()
    const key = `${this.key}:${identifier}`
    delete records[key]
    this.writeRecords(records)
  }

  /**
   * Clean up expired records from storage
   */
  private cleanupExpired(records: Record<string, RateLimitRecord>): void {
    const now = Date.now()
    let modified = false

    for (const key in records) {
      if (now >= records[key].resetTime) {
        delete records[key]
        modified = true
      }
    }

    if (modified) {
      this.writeRecords(records)
    }
  }

  /**
   * Clean all expired records (call periodically)
   */
  cleanup(): void {
    const records = this.readRecords()
    this.cleanupExpired(records)
  }
}

// Create upload rate limiter instance
export const uploadRateLimiter = new PersistentRateLimiter(
  20, // 20 requests
  15 * 60 * 1000, // 15 minutes
  "upload"
)

// Periodic cleanup of expired records (every hour)
setInterval(() => {
  uploadRateLimiter.cleanup()
}, 60 * 60 * 1000)
