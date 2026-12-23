/** Token bucket: `rate` per second on average, `burst` at once. */
export class Bucket {
  private tokens: number; private at: number;
  private readonly rate: number; private readonly burst: number;
  constructor(rate: number, burst: number, now: number) { this.rate = rate; this.burst = burst; this.tokens = burst; this.at = now; }
  take(now: number): boolean {
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.at) / 1000) * this.rate); this.at = now;
    if (this.tokens < 1) return false;
    this.tokens--; return true;
  }
}
