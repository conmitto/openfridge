/**
 * Reads a keyboard-wedge pass reader. The reader "types" the card number in a
 * fast burst and ends with Enter. A burst counts as a tap only if every key
 * came within MAX_GAP_MS of the one before, which a person typing on a
 * keyboard does not do, so a passer-by can't type a card number in.
 */
export const MAX_GAP_MS = 80;
const MIN_LEN = 4;
const MAX_LEN = 64;

export class BadgeBuffer {
    private chars = "";
    private last = -Infinity;

    /** Feed one key; returns the card number when a burst ends in Enter. */
    key(key: string, nowMs: number): string | null {
        const gap = nowMs - this.last;
        this.last = nowMs;
        if (key === "Enter") {
            const value = gap <= MAX_GAP_MS ? this.chars : "";
            this.chars = "";
            return value.length >= MIN_LEN ? value : null;
        }
        if (key.length !== 1) return null; // Shift and the like
        if (gap > MAX_GAP_MS) this.chars = "";
        this.chars = (this.chars + key).slice(0, MAX_LEN);
        return null;
    }
}
