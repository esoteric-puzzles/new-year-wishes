import { Component, OnInit, ChangeDetectionStrategy, OnDestroy, inject, Inject, effect, signal } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { WishService } from './services/wish.service';
import { IntroComponent } from './components/intro/intro.component';
import { WishResultComponent } from './components/wish-result/wish-result.component';
import { OmutBowlComponent } from './components/omut-bowl/omut-bowl.component';
import { SymbolPickerComponent, drawSymbols, symbolImage } from './components/symbol-picker/symbol-picker.component';
import { ASSETS, IFRAME_MESSAGES, MODES, DOM_EVENTS, IFRAME_TARGET_ORIGIN, ANIMATION_TIMINGS, WishMode } from './shared/constants';

/** How long the bowl takes to appear before its button fades in. */
const BOWL_REVEAL_MS = 1350;
/** Beat after pressing before the "dive" starts. */
const DIVE_DELAY_MS = 250;
/** How long the ink takes to flood the whole screen. */
const DIVE_MS = 1900;
/** Cross-fade duration between the bowl and the wish. */
const BALL_FADE_MS = 800;
/** Cross-fade duration from the symbols screen into the wish. */
const SYMBOLS_FADE_MS = 700;

/** Pictures of the intro screen (also preloaded in index.html, keep in sync). */
const INTRO_ARTWORK = [ASSETS.TITLE, ASSETS.HARRY_POTTER_INTRO_IMG, ASSETS.MODE_BUTTON];
/** Pictures of the omut screen. */
const BOWL_ARTWORK = [
  'assets/images/omut/bowl.webp',
  'assets/images/omut/instruction.webp',
  'assets/images/button/dive.webp'
];
/** Pictures of the symbols screen, apart from the medallions. */
const SYMBOLS_ARTWORK = ['assets/images/symbols-plaque.webp', ASSETS.OPEN_BUTTON];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, IntroComponent, WishResultComponent, OmutBowlComponent, SymbolPickerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('fadeIn', [
      transition(':enter', [
        style({ opacity: 0 }),
        animate(ANIMATION_TIMINGS.FADE_IN, style({ opacity: 1 }))
      ])
    ])
  ]
})
export class AppComponent implements OnInit, OnDestroy {
  wishService = inject(WishService);

  /** True while the crystal ball should cover the screen. */
  readonly showBall = signal(false);
  /** True while the ball is fading out (the wish fades in underneath). */
  readonly ballLeaving = signal(false);
  /** True once the bowl has fully appeared (its button then fades in). */
  readonly bowlReady = signal(false);
  /** True once the button under the bowl was pressed. */
  readonly ballPressed = signal(false);
  /** True while the ink is flooding the screen ("dive into the omut"). */
  readonly diving = signal(false);
  /** True while the "choose symbols" screen is shown. */
  readonly showSymbols = signal(false);
  /** True while the symbols screen is fading out. */
  readonly symbolsLeaving = signal(false);
  /** Medallions drawn for the current ritual. */
  readonly symbols = signal<number[]>([]);
  /** True once the prediction was requested from the symbols screen. */
  private predictionRequested = signal(false);
  private selectedMode: WishMode = MODES.HARRY_POTTER;
  private ballTimer: ReturnType<typeof setTimeout> | undefined;
  private ballHideTimer: ReturnType<typeof setTimeout> | undefined;
  private diveTimer: ReturnType<typeof setTimeout> | undefined;
  private bowlReadyTimer: ReturnType<typeof setTimeout> | undefined;
  private symbolsTimer: ReturnType<typeof setTimeout> | undefined;

  private lastHeight = 0;
  private resizeObserver: ResizeObserver | null = null;

  private messageHandler = (event: MessageEvent) => {
    this.handleParentMessage(event);
  };

  constructor(
    @Inject(DOCUMENT) private document: Document
  ) {
    // Once the prediction is requested, fade the symbols screen out as soon as
    // the wish is ready (or failed to load, so the error is not hidden).
    effect(() => {
      const requested = this.predictionRequested();
      const settled = this.wishService.hasWish() || this.wishService.error();
      if (requested && settled && this.showSymbols() && !this.symbolsLeaving()) {
        this.symbolsLeaving.set(true);
        clearTimeout(this.symbolsTimer);
        this.symbolsTimer = setTimeout(() => this.showSymbols.set(false), SYMBOLS_FADE_MS);
      }
    }, { allowSignalWrites: true });

    // Scroll the host page to top only on mobile, and only once the wish is
    // actually visible (i.e. after the bowl and the symbols are gone).
    effect(() => {
      const hasWish = this.wishService.hasWish();
      if (hasWish && !this.showBall() && !this.showSymbols() && this.isMobileViewport()) {
        this.sendScrollToTop();
      }
    });
  }

  ngOnInit(): void {
    window.addEventListener(DOM_EVENTS.MESSAGE, this.messageHandler);
    this.initResizeObserver();
    this.whenIntroLoaded(() => this.whenIdle(() => this.prefetchBowl()));
  }

  /**
   * Runs `fn` once everything the intro shows (its three pictures, then the page
   * background) has loaded. The window `load` event is too early for that: the
   * intro is only rendered after the Google sheet has answered.
   */
  private whenIntroLoaded(fn: () => void): void {
    // Set by the script in index.html, which picks and loads the background.
    const { backgroundReady } = window as Window & { backgroundReady?: Promise<void> };
    this.prefetch(INTRO_ARTWORK, INTRO_ARTWORK.length, () => {
      Promise.resolve(backgroundReady).then(fn);
    });
  }

  /** Runs `fn` when the browser is idle (falls back to a short delay). */
  private whenIdle(fn: () => void): void {
    const idle = (window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
    }).requestIdleCallback;
    if (idle) {
      idle(() => fn(), { timeout: 2000 });
    } else {
      setTimeout(fn, 600);
    }
  }

  /** True when the user asked the browser to save data: nothing is prefetched. */
  private savesData(): boolean {
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    return !!nav.connection?.saveData;
  }

  /** Warms the bowl's own artwork (~280 KB), so the bowl opens without a delay. */
  private prefetchBowl(): void {
    if (!this.savesData()) {
      this.prefetch(BOWL_ARTWORK, BOWL_ARTWORK.length);
    }
  }

  /**
   * Warms the symbols screen while the user is looking at the bowl: the bowl's
   * artwork goes first, then the plaque, the button and only the medallions
   * drawn for this ritual (the others are never downloaded).
   */
  private prefetchSymbols(): void {
    if (this.savesData()) { return; }

    const medallions = this.symbols().map(symbolImage);
    this.prefetch(BOWL_ARTWORK, BOWL_ARTWORK.length, () =>
      this.prefetch([...SYMBOLS_ARTWORK, ...medallions], 6, () =>
        this.prefetch([ASSETS.WISH_TITLE], 1)));
  }

  /**
   * Loads urls a few at a time (keeps the browser's request queue happy and
   * finishes fast), then calls `done`.
   */
  private prefetch(urls: string[], concurrency: number, done?: () => void): void {
    let next = 0;
    let active = 0;
    let finished = 0;

    const start = () => {
        while (active < concurrency && next < urls.length) {
            active++;
            const image = new Image();
            image.decoding = 'async';
            const step = () => {
                active--;
                finished++;
                if (finished >= urls.length) { done?.(); return; }
                start();
            };
            image.onload = step;
            image.onerror = step;
            image.src = urls[next++];
        }
    };

    start();
  }

  ngOnDestroy(): void {
    window.removeEventListener(DOM_EVENTS.MESSAGE, this.messageHandler);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    clearTimeout(this.ballTimer);
    clearTimeout(this.ballHideTimer);
    clearTimeout(this.diveTimer);
    clearTimeout(this.bowlReadyTimer);
    clearTimeout(this.symbolsTimer);
  }

  /**
   * Main-page button: reveals the bowl (and the button under it) and starts
   * loading the symbols in the background.
   */
  onModeSelected(mode: WishMode) {
    this.selectedMode = mode;
    this.symbols.set(drawSymbols());
    this.showBall.set(true);
    this.ballLeaving.set(false);
    this.ballPressed.set(false);
    this.diving.set(false);
    this.showSymbols.set(false);
    this.symbolsLeaving.set(false);
    this.predictionRequested.set(false);
    clearTimeout(this.ballTimer);
    clearTimeout(this.ballHideTimer);
    clearTimeout(this.diveTimer);
    clearTimeout(this.symbolsTimer);

    // The button under the bowl only appears once the bowl has shown up.
    this.bowlReady.set(false);
    clearTimeout(this.bowlReadyTimer);
    this.bowlReadyTimer = setTimeout(() => this.bowlReady.set(true), BOWL_REVEAL_MS);

    this.prefetchSymbols();
  }

  /**
   * Button under the bowl: "dive into the omut" — the ink floods the screen,
   * then the symbols screen opens. The wish itself is requested only there.
   */
  onBallCta() {
    if (this.ballPressed()) { return; }
    this.ballPressed.set(true);

    clearTimeout(this.ballTimer);
    clearTimeout(this.ballHideTimer);
    clearTimeout(this.diveTimer);

    this.diveTimer = setTimeout(() => this.diving.set(true), DIVE_DELAY_MS);
    this.ballTimer = setTimeout(() => {
      this.ballLeaving.set(true);
      this.ballHideTimer = setTimeout(() => {
        // After the dive the "choose symbols" screen takes over.
        this.showBall.set(false);
        this.showSymbols.set(true);
        this.symbolsLeaving.set(false);
        this.predictionRequested.set(false);
      }, BALL_FADE_MS);
    }, DIVE_DELAY_MS + DIVE_MS);
  }

  /** "Получить предсказание" on the symbols screen. */
  onPredict() {
    if (this.predictionRequested()) { return; }
    this.predictionRequested.set(true);
    this.wishService.selectMode(this.selectedMode);
  }

  reset() {
    this.wishService.reset();
  }

  reload() {
    window.location.reload();
  }

  private initResizeObserver() {
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.sendHeight();
      });
      this.resizeObserver.observe(document.body);
      this.resizeObserver.observe(document.documentElement);
    }
  }

  sendHeight(): void {
    const height = Math.max(
      document.body.scrollHeight,
      document.documentElement.scrollHeight,
      document.body.offsetHeight,
      document.documentElement.offsetHeight
    );

    if (height !== this.lastHeight && height > 0) {
      this.lastHeight = height;
      if (this.document.defaultView?.parent) {
        this.document.defaultView.parent.postMessage({ iframeHeight: height }, IFRAME_TARGET_ORIGIN);
      }
    }
  }

  /** Mobile layouts are those that hit the app's `max-width: 600px` breakpoint. */
  private isMobileViewport(): boolean {
    const view = this.document.defaultView;
    return !!view?.matchMedia && view.matchMedia('(max-width: 600px)').matches;
  }

  private sendScrollToTop(): void {
    if (this.document.defaultView?.parent) {
      this.document.defaultView.parent.postMessage({ type: IFRAME_MESSAGES.SCROLL_TO_TOP }, IFRAME_TARGET_ORIGIN);
    }
  }

  private handleParentMessage(event: MessageEvent): void {
    if (!event.data || !event.data.type) {
      return;
    }

    if (event.data.type === IFRAME_MESSAGES.SCROLL_TO_TOP) {
    }

    if (event.data.type === IFRAME_MESSAGES.SET_WISH) {
      const rawWish = event.data.wish;
      const rawImg = event.data.img;

      const wishIndex = parseInt(String(rawWish), 10);
      const imgIndex = rawImg !== undefined && rawImg !== null
        ? parseInt(String(rawImg), 10)
        : undefined;

      if (!isNaN(wishIndex)) {
        this.wishService.generateSpecificWish(wishIndex, imgIndex);
      }
    }
  }
}
