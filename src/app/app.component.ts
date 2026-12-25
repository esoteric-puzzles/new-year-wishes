import { Component, OnInit, ChangeDetectionStrategy, OnDestroy, inject, Inject, effect, signal } from '@angular/core';
import { CommonModule, DOCUMENT } from '@angular/common';
import { trigger, state, style, transition, animate } from '@angular/animations';
import { WishService } from './services/wish.service';
import { IntroComponent } from './components/intro/intro.component';
import { WishResultComponent } from './components/wish-result/wish-result.component';
import { OmutBowlComponent } from './components/omut-bowl/omut-bowl.component';
import { IFRAME_MESSAGES, MODES, DOM_EVENTS, IFRAME_TARGET_ORIGIN, ANIMATION_TIMINGS, WishMode } from './shared/constants';

/** Cross-fade duration between the bowl and the wish. */
const BALL_FADE_MS = 800;

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, IntroComponent, WishResultComponent, OmutBowlComponent],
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
  /** True once the button under the bowl was pressed. */
  readonly ballPressed = signal(false);
  private selectedMode: WishMode = MODES.HARRY_POTTER;
  private ballTimer: ReturnType<typeof setTimeout> | undefined;
  private ballHideTimer: ReturnType<typeof setTimeout> | undefined;

  private lastHeight = 0;
  private resizeObserver: ResizeObserver | null = null;

  private messageHandler = (event: MessageEvent) => {
    this.handleParentMessage(event);
  };

  constructor(
    @Inject(DOCUMENT) private document: Document
  ) {
    // As soon as the wish is ready (after the button under the bowl is pressed),
    // cross-fade straight into it - no extra waiting.
    effect(() => {
      const pressed = this.ballPressed();
      const hasWish = this.wishService.hasWish();
      if (pressed && hasWish && this.showBall() && !this.ballLeaving()) {
        this.ballLeaving.set(true);
        clearTimeout(this.ballHideTimer);
        this.ballHideTimer = setTimeout(() => this.showBall.set(false), BALL_FADE_MS);
      }
    }, { allowSignalWrites: true });

    // Scroll the host page to top only on mobile, and only once the wish is
    // actually visible (i.e. after the bowl has gone), not while the bowl shows.
    effect(() => {
      const hasWish = this.wishService.hasWish();
      const bowlVisible = this.showBall();
      if (hasWish && !bowlVisible && this.isMobileViewport()) {
        this.sendScrollToTop();
      }
    });
  }

  ngOnInit(): void {
    window.addEventListener(DOM_EVENTS.MESSAGE, this.messageHandler);
    this.initResizeObserver();
  }

  ngOnDestroy(): void {
    window.removeEventListener(DOM_EVENTS.MESSAGE, this.messageHandler);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
    clearTimeout(this.ballTimer);
    clearTimeout(this.ballHideTimer);
  }

  /** Main-page button: just reveals the bowl (and the button under it). */
  onModeSelected(mode: WishMode) {
    this.selectedMode = mode;
    this.showBall.set(true);
    this.ballLeaving.set(false);
    this.ballPressed.set(false);
    clearTimeout(this.ballTimer);
    clearTimeout(this.ballHideTimer);
  }

  /** Button under the bowl: generates the wish, which then appears right away. */
  onBallCta() {
    if (this.ballPressed()) { return; }
    this.ballPressed.set(true);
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
