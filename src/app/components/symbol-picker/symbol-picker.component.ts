import {
    ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { BlurhashImageComponent } from '../../blurhash-image/blurhash-image.component';
import blurhashData from '../../../assets/blurhash.json';

const SYMBOL_BLURHASHES = blurhashData as Record<string, { hash: string } | undefined>;

/** How many symbol medallions there are in total. */
const TOTAL_SYMBOLS = 100;
/** Grid size on wide screens (5 x 4, like the reference). */
const GRID_SYMBOLS = 20;
/** Grid size on phones (4 x 4, so the medallions are bigger). */
const GRID_SYMBOLS_MOBILE = 16;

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
    imports: [CommonModule, BlurhashImageComponent],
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
            <app-blurhash-image [src]="imageFor(symbol)" alt=""
                                [blurhash]="blurhashFor(symbol)"
                                [imageWidth]="260" [imageHeight]="260"
                                [width]="16" [height]="16">
            </app-blurhash-image>
          </button>
        </div>

        <button class="predict" type="button" [disabled]="!hasSelection()"
                (click)="onPredict()" aria-label="Открыть предсказание">
          <img [src]="PREDICT_IMAGE" alt="">
        </button>
      </div>
    </div>
  `,
    styles: [`
    /* Transparent overlay: the app's own background shows through. */
    .picker-overlay {
        position: fixed;
        inset: 0;
        z-index: 100;
        overflow-y: auto;
        animation: picker-in .6s ease;
    }

    .picker-overlay.leaving { opacity: 0; transition: opacity .7s ease; }

    @keyframes picker-in { from { opacity: 0; } to { opacity: 1; } }

    .picker {
        box-sizing: border-box;
        min-height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: clamp(8px, 1.6vh, 18px);
        padding: 16px 12px 18px;
    }

    .banner {
        width: min(74vw, 46vh, 640px);
        height: auto;
        display: block;
        filter: drop-shadow(0 6px 16px rgba(0, 0, 0, .55));
    }

    /* Same font, size and colour as the text on the other screens (the app's
       .content is 22px, explanations are Barkentina #52260e). */
    .subtitle {
        margin: 0;
        max-width: min(88vw, 720px);
        text-align: center;
        font-family: 'Barkentina', serif;
        font-weight: bold;
        font-size: 22px;
        line-height: 1.5;
        color: #52260e;
        text-shadow: none;
    }

    .grid {
        display: grid;
        grid-template-columns: repeat(5, 1fr);
        gap: clamp(6px, 1.2vw, 14px);
        width: min(92vw, 74vh, 720px);
    }

    .symbol {
        position: relative;
        padding: 0;
        border: 0;
        background: none;
        cursor: pointer;
        border-radius: 50%;
        line-height: 0;
        /* Fixed square slot: the grid never shifts while images load. */
        aspect-ratio: 1;
        transition: transform .15s ease, filter .2s ease;
    }

    /* The blurhash placeholder fills the circular slot. */
    .symbol ::ng-deep .blurhash-container {
        width: 100%;
        height: 100%;
        border-radius: 50%;
    }

    .symbol ::ng-deep .blurhash-canvas,
    .symbol ::ng-deep .blurhash-image {
        border-radius: 50%;
    }

    .symbol ::ng-deep img.blurhash-image {
        width: 100%;
        height: 100%;
        object-fit: contain;
        display: block;
        filter: saturate(.85) brightness(.92);
        transition: filter .2s ease;
    }

    .symbol:hover { transform: translateY(-2px); }
    .symbol:hover ::ng-deep img.blurhash-image { filter: saturate(1) brightness(1.02); }

    /* Selected: lights up gold. */
    .symbol.selected { transform: translateY(-2px); }
    .symbol.selected ::ng-deep img.blurhash-image {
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

    /* The app's own button artwork. */
    .predict {
        border: 0;
        padding: 0;
        background: none;
        cursor: pointer;
        /* Same size as the button under the bowl. */
        width: min(360px, 68vw);
        line-height: 0;
        transition: filter .15s ease, transform .1s ease;
    }

    .predict img { width: 100%; height: auto; display: block; }
    .predict:not(:disabled):hover { filter: brightness(1.1) drop-shadow(0 0 12px rgba(240, 205, 110, .35)); }
    .predict:not(:disabled):active { transform: translateY(1px); }

    /* Greyed out until at least one symbol is chosen. */
    .predict:disabled {
        cursor: default;
        filter: grayscale(1) brightness(.55);
        opacity: .55;
    }

    @media (max-width: 560px) {
        /* 4 in a row on phones: bigger medallions. */
        .grid { grid-template-columns: repeat(4, 1fr); width: min(94vw, 74vh, 720px); }
        /* Lift the whole screen a bit on phones (it used to sit low). */
        .picker { justify-content: flex-start; padding-top: 8vh; }
    }
  `]
})
export class SymbolPickerComponent implements OnInit {
    readonly TITLE = 'assets/images/symbols-title.webp';
    /** The app's existing "open prediction" button artwork. */
    readonly PREDICT_IMAGE = 'assets/images/button/omut-button.webp';

    /** When true, the screen fades out (cross-fade into the wish). */
    @Input() leaving = false;

    /** Emitted when the user asks for the prediction. */
    @Output() predict = new EventEmitter<void>();

    symbols: number[] = [];
    private selected = new Set<number>();

    ngOnInit(): void {
        // Full reshuffle: pick a random set out of all medallions, in random order.
        // Phones show 4 x 4 so each medallion is bigger.
        const isPhone = typeof window !== 'undefined' && window.innerWidth <= 560;
        const count = isPhone ? GRID_SYMBOLS_MOBILE : GRID_SYMBOLS;
        const all = Array.from({ length: TOTAL_SYMBOLS }, (_, i) => i + 1);
        this.symbols = shuffle(all).slice(0, count);
    }

    imageFor(symbol: number): string {
        return `assets/images/symbols/webp/${symbol}.webp`;
    }

    /** Blurhash placeholder for a medallion (so it never "flashes" empty). */
    blurhashFor(symbol: number): string {
        return SYMBOL_BLURHASHES[`symbols/${symbol}`]?.hash ?? '';
    }

    isSelected(symbol: number): boolean {
        return this.selected.has(symbol);
    }

    /** The prediction is only available once something was chosen. */
    hasSelection(): boolean {
        return this.selected.size > 0;
    }

    onPredict(): void {
        if (this.hasSelection()) {
            this.predict.emit();
        }
    }

    toggle(symbol: number): void {
        if (this.selected.has(symbol)) {
            this.selected.delete(symbol);
        } else {
            this.selected.add(symbol);
        }
    }
}
