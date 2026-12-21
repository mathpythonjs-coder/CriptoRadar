const SLOTS = 61; // minuto atual + os 60 anteriores
const MINUTE_MS = 60_000;

/**
 * Janela móvel exata de 60 minutos (array circular de 61 posições).
 * Cada posição guarda o último preço (fechamento) de um minuto.
 * 1h % = ((precoAtual - precoDe60MinAtras) / precoDe60MinAtras) * 100
 */
export class RollingHour {
  private readonly minuteAt = new Array<number>(SLOTS).fill(-1);
  private readonly closeAt = new Array<number>(SLOTS).fill(0);
  private readonly timeAt = new Array<number>(SLOTS).fill(0);

  /** Registra um negócio ao vivo (timeMs = horário do trade na Binance) */
  record(timeMs: number, price: number): void {
    const minute = Math.floor(timeMs / MINUTE_MS);
    const i = minute % SLOTS;
    if (this.minuteAt[i] > minute) return; // dado mais velho que o slot
    if (this.minuteAt[i] === minute && this.timeAt[i] > timeMs) return; // trade fora de ordem
    this.minuteAt[i] = minute;
    this.closeAt[i] = price;
    this.timeAt[i] = timeMs;
  }

  /** Preenche com candles de 1m (REST). Dados ao vivo já gravados têm prioridade. */
  seed(candles: { openTime: number; close: number }[]): void {
    for (const c of candles) {
      const minute = Math.floor(c.openTime / MINUTE_MS);
      const i = minute % SLOTS;
      if (this.minuteAt[i] >= minute) continue;
      this.minuteAt[i] = minute;
      this.closeAt[i] = c.close;
      this.timeAt[i] = c.openTime + MINUTE_MS - 1;
    }
  }

  /** Fechamento do minuto de exatamente 60 minutos atrás (tolera até 5 min sem negócios). */
  referencePrice(nowMs: number): number | null {
    const target = Math.floor(nowMs / MINUTE_MS) - 60;
    for (let m = target; m <= target + 5; m++) {
      const i = m % SLOTS;
      if (this.minuteAt[i] === m) return this.closeAt[i];
    }
    return null;
  }

  change(nowMs: number, price: number): number | null {
    const ref = this.referencePrice(nowMs);
    return ref ? ((price - ref) / ref) * 100 : null;
  }
}
