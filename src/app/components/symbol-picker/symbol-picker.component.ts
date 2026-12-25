import {
    ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** How many symbol medallions there are in total. */
const TOTAL_SYMBOLS = 100;
/** How many are shown in the grid (5 x 4, like the reference). */
const GRID_SYMBOLS = 20;

/** Fisher-Yates with crypto entropy (falls back to Math.random). */
function shuffle<T>(items: T[]): T[] {
    const words = new Uint32Array(items.length);
    try {
        window.crypto.getRandomValues(words);
    } catch {
        for (let i = 0; i < words.length; i++) { words[i] = Math.floor(Math.random() * 4294967296); }
    }
    for (let i = items.length - 1; i > 0; i--) {
        const j = words[i] % (i + 1);
        [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
}

/**
 * The "choose symbols" screen shown after diving into the omut: a fresh random
 * set of medallions (full reshuffle every time). Tap to mark the ones that feel
 * close (they light up gold), then ask for the prediction.
 */
@Component({
    selector: 'app-symbol-picker',
    standalone: true,
    imports: [CommonModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
    <div class="picker-overlay" [class.leaving]="leaving">
      <div class="picker">
        <img class="banner" [src]="TITLE" alt="Выберите символы">

        <p class="subtitle">
          Отметьте те образы, которые были вам наиболее близки в узорах Омута.
          Доверьтесь интуиции — можно выбрать несколько.
        </p>

        <div class="grid">
          <button *ngFor="let symbol of symbols" type="button" class="symbol"
                  [class.selected]="isSelected(symbol)"
                  (click)="toggle(symbol)">
            <img [src]="imageFor(symbol)" alt="">
          </button>
        </div>

        <button class="predict" type="button" (click)="predict.emit()">
          Получить предсказание
        </button>
      </div>
    </div>
  `,
    styles: [`
    .picker-overlay {
        position: fixed;
        inset: 0;
        z-index: 100;
        overflow-y: auto;
        background: radial-gradient(120% 100% at 50% 0%, #173b35 0%, #0b211e 48%, #04100d 100%);
        animation: picker-in .6s ease;
    }

    .picker-overlay.leaving { opacity: 0; transition: opacity .7s ease; }

    @keyframes picker-in { from { opacity: 0; } to { opacity: 1; } }

    .picker {
        min-height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: clamp(14px, 2.4vh, 26px);
        padding: 26px 16px 34px;
    }

    .banner {
        width: min(620px, 88vw);
        height: auto;
        display: block;
        filter: drop-shadow(0 6px 18px rgba(0, 0, 0, .5));
    }

    .subtitle {
        margin: 0;
        max-width: 620px;
        text-align: center;
        font-family: Georgia, serif;
        font-size: clamp(12px, 1.6vw, 16px);
        line-height: 1.5;
        color: #cfe8de;
        opacity: .92;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: clamp(6px, 1.6vw, 16px);
        width: min(720px, 92vw);
    }

    .symbol {
        position: relative;
        padding: 0;
        border: 0;
        background: none;
        cursor: pointer;
        border-radius: 50%;
        line-height: 0;
        transition: transform .15s ease, filter .2s ease;
    }

    .symbol img {
        width: 100%;
        height: auto;
        display: block;
        border-radius: 50%;
        filter: saturate(.85) brightness(.92);
        transition: filter .2s ease;
    }

    .symbol:hover { transform: translateY(-2px); }
    .symbol:hover img { filter: saturate(1) brightness(1.02); }

    /* Selected: lights up gold. */
    .symbol.selected { transform: translateY(-2px); }
    .symbol.selected img {
        filter: saturate(1.15) brightness(1.18) drop-shadow(0 0 14px rgba(240, 205, 110, .85));
    }
    .symbol.selected::after {
        content: "";
        position: absolute;
        inset: -4%;
        border-radius: 50%;
        border: 2px solid rgba(245, 215, 130, .9);
        box-shadow: 0 0 18px rgba(240, 205, 110, .7), inset 0 0 12px rgba(240, 205, 110, .5);
        pointer-events: none;
    }

    .predict {
        font-family: Georgia, serif;
        font-size: clamp(14px, 2vw, 20px);
        letter-spacing: .14em;
        text-transform: uppercase;
        color: #f3dda2;
        padding: 13px 34px;
        border-radius: 12px;
        border: 2px solid #c9a24b;
        background: linear-gradient(180deg, #1e3b2b 0%, #102518 100%);
        box-shadow: 0 0 26px rgba(201, 162, 75, .35), inset 0 0 18px rgba(201, 162, 75, .18);
        cursor: pointer;
        transition: filter .15s ease, transform .1s ease;
    }

    .predict:hover { filter: brightness(1.12); }
    .predict:active { transform: translateY(1px); }

    @media (max-width: 560px) {
        .grid { grid-template-columns: repeat(4, 1fr); }
    }
  `]
})
export class SymbolPickerComponent implements OnInit {
    readonly TITLE = 'assets/images/symbols-title.webp';

    /** When true, the screen fades out (cross-fade into the wish). */
    @Input() leaving = false;

    /** Emitted when the user asks for the prediction. */
    @Output() predict = new EventEmitter<void>();

    symbols: number[] = [];
    private selected = new Set<number>();

    ngOnInit(): void {
        // Full reshuffle: pick a random set out of all medallions, in random order.
        const all = Array.from({ length: TOTAL_SYMBOLS }, (_, i) => i + 1);
        this.symbols = shuffle(all).slice(0, GRID_SYMBOLS);
    }

    imageFor(symbol: number): string {
        return `assets/images/symbols/webp/${symbol}.webp`;
    }

    isSelected(symbol: number): boolean {
        return this.selected.has(symbol);
    }

    toggle(symbol: number): void {
        if (this.selected.has(symbol)) {
            this.selected.delete(symbol);
        } else {
            this.selected.add(symbol);
        }
    }
}
