/** Cümle cümle okur. Duraklatma, Android'de de çalışsın diye durdurup aynı cümleden sürdürmektir. */
export interface Speaker {
  speak(text: string, callbacks: { onDone(): void; onError(): void }): void;
  stop(): void;
}

export interface SpeechState {
  status: 'idle' | 'loading' | 'playing' | 'paused';
  page: number;
  index: number;
  total: number;
  notice: string | null;
}

export class SpeechController {
  private sentences: string[] = [];
  private generation = 0;
  private emptyPages = 0;
  state: SpeechState = { status: 'idle', page: 1, index: 0, total: 0, notice: null };

  constructor(
    private readonly speaker: Speaker,
    private readonly requestPage: (page: number) => void,
    private readonly pageCount: () => number,
    private readonly onChange: (state: SpeechState, sentence: string | null) => void,
  ) {}

  private set(changes: Partial<SpeechState>) {
    this.state = { ...this.state, ...changes };
    const speaking = this.state.status === 'playing' || this.state.status === 'paused';
    this.onChange(this.state, speaking ? (this.sentences[this.state.index] ?? null) : null);
  }

  start(page: number) {
    this.halt();
    this.emptyPages = 0;
    this.sentences = [];
    this.set({ status: 'loading', page, index: 0, total: 0, notice: null });
    this.requestPage(page);
  }

  /** İstenen sayfanın cümleleri geldi. */
  provide(page: number, sentences: string[]) {
    if (this.state.status !== 'loading' || page !== this.state.page) return;
    if (sentences.length === 0) {
      // Metinsiz (taranmış) sayfaları atlar; üç tane üst üste gelirse durur.
      if (++this.emptyPages >= 3 || page >= this.pageCount()) {
        this.set({ status: 'idle', notice: 'Bu sayfalarda okunabilir metin yok. Taranmış sayfalar için OCR henüz desteklenmiyor.' });
        return;
      }
      this.set({ page: page + 1 });
      this.requestPage(page + 1);
      return;
    }
    this.emptyPages = 0;
    this.sentences = sentences;
    this.set({ status: 'playing', index: 0, total: sentences.length });
    this.speakCurrent();
  }

  private speakCurrent() {
    const generation = ++this.generation;
    this.speaker.speak(this.sentences[this.state.index], {
      onDone: () => generation === this.generation && this.advance(1),
      onError: () => {
        if (generation !== this.generation) return;
        this.set({ status: 'paused', notice: 'Ses çalınamadı. Cihazda Türkçe ses yüklü olduğundan emin ol.' });
      },
    });
  }

  private halt() {
    this.generation++;
    this.speaker.stop();
  }

  private advance(delta: 1 | -1) {
    const index = this.state.index + delta;
    if (index >= this.sentences.length) {
      if (this.state.page >= this.pageCount()) return this.stop();
      this.set({ status: 'loading', page: this.state.page + 1, index: 0, total: 0 });
      this.requestPage(this.state.page);
      return;
    }
    this.set({ index: Math.max(0, index) });
    if (this.state.status === 'playing') this.speakCurrent();
  }

  skip(delta: 1 | -1) {
    if (this.state.status !== 'playing' && this.state.status !== 'paused') return;
    this.halt();
    this.advance(delta);
  }

  pause() {
    if (this.state.status !== 'playing') return;
    this.halt();
    this.set({ status: 'paused' });
  }

  resume() {
    if (this.state.status !== 'paused') return;
    this.set({ status: 'playing', notice: null });
    this.speakCurrent();
  }

  /** Hız veya ses değişince süren cümle yeni ayarla baştan okunur. */
  restartSentence() {
    if (this.state.status !== 'playing') return;
    this.halt();
    this.speakCurrent();
  }

  stop() {
    this.halt();
    this.sentences = [];
    this.set({ status: 'idle', index: 0, total: 0, notice: null });
  }
}
