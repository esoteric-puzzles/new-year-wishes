import { Component, Input, ChangeDetectionStrategy, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BlurhashImageComponent } from '../../blurhash-image/blurhash-image.component';
import { Wish, WishService } from '../../services/wish.service';
import { trigger, transition, style, animate } from '@angular/animations';
import { FOLDERS, ASSETS, ANIMATION_TIMINGS } from '../../shared/constants';

@Component({
    selector: 'app-wish-result',
    standalone: true,
    imports: [CommonModule, BlurhashImageComponent],
    template: `
    <div class="wish-result" *ngIf="wish" [@slideInUp]>
      <img *ngIf="wish.imageFolder === FOLDERS.HARRY_POTTER; else textTitle"
           class="wish-title-img" [src]="ASSETS.WISH_TITLE" [alt]="wish.title || ''">
      <ng-template #textTitle>
        <div class="wish-title"
             [class.max-frei]="wish.imageFolder === FOLDERS.MAX_FREU">
          {{ wish.title }}
        </div>
      </ng-template>
      
      <div class="wish-text" [class.max-frei]="wish.imageFolder === FOLDERS.MAX_FREU">
         <ng-container *ngFor="let line of getTextAsArray(wish.text)">
             <p *ngIf="line.trim(); else addBr">{{ line }}</p>
             <ng-template #addBr>
                 <p class="break"> </p>
             </ng-template>
         </ng-container>
      </div>

      <div class="wish-sky" *ngIf="getSky() as sky">{{ sky }}</div>

      <div class="wish-picture">
        <app-blurhash-image
           [src]="getImageUrl()"
           alt="Wish Picture" 
           [blurhash]="getBlurhash()" 
           [imageWidth]="getImageDims()?.width"
           [imageHeight]="getImageDims()?.height" 
           [width]="32" [height]="32">
        </app-blurhash-image>
      </div>
    </div>
  `,
    styles: [`
    .wish-result {
        text-align: center;
        margin-bottom: 30px;
        max-width: 550px;
        margin-left: auto;
        margin-right: auto;
    }

    .wish-title {
        text-align: center;
        font-weight: bold;
        font-style: normal;
        font-size: 2em !important;
        font-family: 'Hanzi', sans-serif;
        font-optical-sizing: auto;
        font-variation-settings: "wdth" 100;
        margin-bottom: 8px;
        text-transform: uppercase;

        /* Button-style green gradient fill. */
        background-image: linear-gradient(180deg,
            #2a5520 0%,
            #204318 40%,
            #1a3d14 72%,
            #12300e 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        -webkit-text-fill-color: transparent;
        text-shadow: none;

        /* Dark teal-green, matching the intro heading. */
        background-image: linear-gradient(180deg,
            #2d4b46 0%,
            #22393a 50%,
            #1b302e 100%);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        -webkit-text-fill-color: transparent;
        text-shadow: none;
        filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.35));
    }

    .wish-title.max-frei {
        font-family: 'Barkentina', cursive;
    }

    .wish-title.harry-potter {
        font-family: 'HarryPotter', sans-serif;
    }

    /* Heading artwork used for Harry-Potter wishes (matches the intro banner). */
    .wish-title-img {
        display: block;
        width: 100%;
        max-width: 460px;
        height: auto;
        margin: 0 auto 8px;
    }

    .wish-text {
        margin-top: 40px;
        max-width: 620px;
        font-family: 'Barkentina', serif;
        margin-bottom: 60px;
        margin-left: auto;
        margin-right: auto;
        text-shadow: none;

        p {
            margin: 0px;
            margin-top: 5px;
            color: #52260e;
            font-weight: bold;
        }

        p.break {
            margin: 22px;
        }
    }

    .wish-text.max-frei {
        font-family: 'Barkentina', cursive;
        font-size: 1.3em;
    }

    /* The sky the wish was drawn under. */
    .wish-sky {
        margin: -34px auto 26px;
        font-family: 'Barkentina', serif;
        font-size: .92em;
        letter-spacing: .06em;
        color: #6f9086;
        text-shadow: none;
    }

    .wish-picture {
        margin-top: 18px;
        width: 100%;
    }

    ::ng-deep .wish-picture img {
         max-width: 100%;
         height: auto;
    }

    @media (max-width: 480px) {
        .wish-title {
            font-size: 28px !important;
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
export class WishResultComponent {
    @Input({ required: true }) wish!: Wish;

    FOLDERS = FOLDERS;
    ASSETS = ASSETS;
    private wishService = inject(WishService);

    getTextAsArray(text: string | string[]): string[] {
        return Array.isArray(text) ? text : [text];
    }

    getImageUrl(): string {
        return `${ASSETS.BASE_PATH}${this.wish.imageFolder}/webp/${this.wish.image}.webp`;
    }

    getBlurhash(): string {
        return this.wishService.getBlurhash(this.blurhashKey());
    }

    getImageDims() {
        return this.wishService.getImageDimensions(this.blurhashKey());
    }

    /** e.g. "Луна в Раке · растущая" — the sky the wish was drawn under. */
    getSky(): string {
        return this.wishService.skyReading()?.description ?? '';
    }

    /** Blurhash keys are bare for the wishes folder and prefixed with the folder name otherwise. */
    private blurhashKey(): string {
        return this.wish.imageFolder === FOLDERS.WISHES
            ? String(this.wish.image)
            : `${this.wish.imageFolder}/${this.wish.image}`;
    }
}
