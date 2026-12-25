import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BlurhashImageComponent } from '../../blurhash-image/blurhash-image.component';
import { UiData } from '../../services/wish.service';
import { trigger, transition, style, animate } from '@angular/animations';
import { MODES, ASSETS, BLURHASHES, ANIMATION_TIMINGS, UI, VISIBLE_MODES, WishMode } from '../../shared/constants';

@Component({
  selector: 'app-intro',
  standalone: true,
  imports: [CommonModule, BlurhashImageComponent],
  template: `
      <div class="wish-intro" [@slideInUp]>
      <img class="wish-title" [src]="ASSETS.TITLE" [alt]="uiData?.wishHeader || 'Омут предсказаний'">

      <div class="wish-explanation">
        <p *ngFor="let text of getTextAsArray(uiData?.wishMainText)">{{ text }}</p>
      </div>

      <div class="wish-modes">
        <div class="wish-mode-card" *ngIf="isModeVisible(MODES.HARRY_POTTER)">
          <div class="wish-mode-image">
            <app-blurhash-image [src]="ASSETS.HARRY_POTTER_INTRO_IMG" alt="Harry Potter mode"
                              [blurhash]="BLURHASHES.HARRY_POTTER_INTRO"
                              [imageWidth]="1448"
                              [imageHeight]="1086"
                              [width]="32" [height]="32">
            </app-blurhash-image>
          </div>
          <button class="wish-mode-label harry-potter"
                  type="button"
                  (click)="selectMode(MODES.HARRY_POTTER)"
                  [attr.aria-label]="uiData?.harryPotterActionButtonText || MODE_LABEL_FALLBACK">
             <img class="hp-button-img" [src]="ASSETS.MODE_BUTTON" alt="">
          </button>
        </div>

        <div class="wish-mode-card" *ngIf="isModeVisible(MODES.ORACLE)">
          <div class="wish-mode-image">
            <app-blurhash-image [src]="ASSETS.ORACLE_INTRO_IMG" alt="Oracle mode"
                                [blurhash]="BLURHASHES.ORACLE_INTRO" 
                                [imageWidth]="300"
                                [imageHeight]="300"
                                [width]="32" [height]="32">
            </app-blurhash-image>
          </div>
          <button class="wish-mode-label" type="button" (click)="selectMode(MODES.ORACLE)">
            {{ uiData?.oraculActionButtonText || MODE_LABEL_FALLBACK }}
          </button>
        </div>

        <div class="wish-mode-card" *ngIf="isModeVisible(MODES.MAX_FREI)">
          <div class="wish-mode-image">
            <app-blurhash-image [src]="ASSETS.MAX_FREI_INTRO_IMG" alt="Max Frei mode"
                                [blurhash]="BLURHASHES.MAX_FREI_INTRO"
                                [imageWidth]="300"
                                [imageHeight]="300"
                                [width]="32" [height]="32">
            </app-blurhash-image>
          </div>
          <button class="wish-mode-label" type="button" (click)="selectMode(MODES.MAX_FREI)">
             {{ uiData?.maxFreiActionButtonText || MODE_LABEL_FALLBACK }}
          </button>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .wish-intro {
      /* Grows on big screens instead of staying a narrow 800px column. */
      max-width: clamp(800px, 92vw, 1120px);
      display: flex;
      flex-direction: column;
      align-items: center;
      /* Centre it vertically instead of leaving it stuck to the top. */
      justify-content: center;
      min-height: calc(100vh - 60px);
    }

    /* Page heading: the hand-drawn banner artwork, used as-is. */
    .wish-intro .wish-title {
      display: block;
      width: 100%;
      max-width: clamp(620px, 70vw, 860px);
      height: auto;
      margin-bottom: 10px;
    }

    .wish-explanation {
        margin-top: 18px;
        margin-bottom: 14px;
        max-width: clamp(620px, 70vw, 860px);
        font-family: 'Barkentina', serif;
        text-align: center;
        line-height: 1.5;
        text-shadow: none;

        p {
            margin: 0 0 8px;
            &:last-child { margin-bottom: 0; }
            color: #52260e;
            font-weight: bold;
        }
    }

    .wish-modes {
        display: flex;
        justify-content: center;
        gap: 32px;
        margin-top: 14px;
        flex-wrap: wrap;
        margin-bottom: 10px;
    }

    .wish-mode-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        /* Same on phones (320), bigger on large screens. */
        width: clamp(320px, 48vw, 480px);
    }

    .wish-mode-image {
        width: 100%;
        margin-bottom: 14px;

        /* Only the blurhash placeholder images (Oracle/Max Frei), so the omut
           bowl's own <img> frame is left untouched. */
        ::ng-deep img.blurhash-image {
            width: 100%;
            height: 100%;
            object-fit: cover;
            display: block;
        }
    }

    .wish-mode-label {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 6px 18px;
        border-radius: 4px;
        border: none;
        background-color: #295182;
        color: #ffffff;
        font-family: 'Hanzi', sans-serif;
        font-size: 13px;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        cursor: pointer;
    }

    /* Harry Potter button: uses the hand-drawn plaque artwork as-is. */
    .wish-mode-label.harry-potter {
        padding: 0;
        width: 100%;
        max-width: min(100%, 480px);
        height: auto;
        border: none;
        background: none;
        line-height: 0;
        transition: filter 0.15s ease, transform 0.1s ease;
    }

    .wish-mode-label.harry-potter .hp-button-img {
        display: block;
        width: 100%;
        height: auto;
        pointer-events: none;
    }

    .wish-mode-label.harry-potter:hover {
        filter: brightness(1.1) drop-shadow(0 0 10px rgba(240, 205, 110, 0.35));
    }

    .wish-mode-label.harry-potter:active {
        transform: translateY(1px);
        filter: brightness(0.95);
    }

    @media (max-width: 600px) {
        .wish-modes {
            flex-direction: column;
            align-items: stretch;
            gap: 24px;
        }

        .wish-mode-card {
            width: 100%;
        }

        .wish-mode-label {
            width: 100%;
            height: 45px;
            font-size: 18px;
        }

        .wish-mode-label.harry-potter {
            height: auto;
            max-width: none;
        }
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
  animations: [
    trigger('slideInUp', [
      transition(':enter', [
        style({ transform: 'translateY(30px)', opacity: 0 }),
        animate(ANIMATION_TIMINGS.SLIDE_IN_UP, style({ transform: 'translateY(0)', opacity: 1 }))
      ])
    ])
  ]
})
export class IntroComponent {
  @Input() uiData: UiData | null | undefined = null;
  @Output() modeSelected = new EventEmitter<WishMode>();

  MODES = MODES;
  ASSETS = ASSETS;
  BLURHASHES = BLURHASHES;
  MODE_LABEL_FALLBACK = UI.MODE_LABEL_FALLBACK;
  VISIBLE_MODES = VISIBLE_MODES;

  selectMode(mode: WishMode) {
    this.modeSelected.emit(mode);
  }

  isModeVisible(mode: WishMode): boolean {
    return this.VISIBLE_MODES.includes(mode);
  }

  getTextAsArray(text: string | string[] | undefined | null): string[] {
    if (!text) return [];
    return Array.isArray(text) ? text : [text];
  }
}
