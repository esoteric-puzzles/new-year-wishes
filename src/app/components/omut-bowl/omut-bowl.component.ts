import {
    AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, inject, Input, OnDestroy, Output, ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { SkyService } from '../../services/sky.service';

/** The bowl artwork (transparent opening) drawn over the animated ink. */
const BOWL_IMAGE = 'assets/images/omut/bowl.webp';

/**
 * The "Омут" magical bowl: animated "ink" (a WebGL shader) with the bowl
 * artwork laid on top, so the ink fills the bowl's opening with a natural edge.
 *
 * A fresh crypto seed is generated on every mount and used to rotate/offset the
 * noise domain, so the fog structure is genuinely new each time (not just the
 * same swirl shifted). The animation loop starts in ngAfterViewInit and stops
 * in ngOnDestroy.
 */
@Component({
    selector: 'app-omut-bowl',
    standalone: true,
    imports: [CommonModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
    <div class="bowl-overlay" [class.inline]="inline" [class.leaving]="leaving" [class.diving]="diving">
      <div class="bowl-stack">
        <img class="instruction" *ngIf="showCta" [class.ready]="ctaReady" [src]="INSTRUCTION_IMAGE"
             alt="Вглядывайтесь в узоры Омута и позвольте сознанию успокоиться. Когда ваше подсознание подаст вам знак, окунитесь в Омут.">
        <div class="bowl" #bowlEl>
          <canvas #ink></canvas>
          <img class="frame" [src]="BOWL_IMAGE" alt="">
        </div>
        <button *ngIf="showCta" class="cta" [class.ready]="ctaReady" type="button" (click)="cta.emit()"
                [attr.aria-label]="ctaLabel">
          <img [src]="OPEN_IMAGE" alt="">
        </button>
      </div>
    </div>
  `,
    styles: [`
    .bowl-overlay {
        position: fixed;
        inset: 0;
        display: grid;
        place-items: center;
        /* Above the page content (app-root > * forces z-index 1 on the host) */
        z-index: 100;
        opacity: 1;
        transition: opacity .8s ease;
        pointer-events: none;
    }

    .bowl-overlay.leaving { opacity: 0; }

    /* Inline mode: the bowl sits inside the page (e.g. on the intro) instead of
       covering the screen. */
    .bowl-overlay.inline {
        position: relative;
        inset: auto;
        z-index: auto;
        display: block;
        width: 100%;
    }

    .bowl-overlay.inline .bowl {
        width: 100%;
        max-width: none;
        animation: none;
    }

    .bowl-stack {
        display: flex;
        flex-direction: column;
        align-items: center;
        /* Close to the bowl (the button used to sit too low). */
        gap: clamp(4px, 1.2vh, 14px);
        animation: stack-in 1.3s cubic-bezier(.2, .7, .2, 1);
    }

    @keyframes stack-in {
        from { opacity: 0; transform: scale(.9); }
        to   { opacity: 1; transform: scale(1); }
    }

    /* "ОТКРЫТЬ ПРЕДСКАЗАНИЕ" button under the bowl */
    .cta {
        background: none;
        border: 0;
        padding: 0;
        cursor: pointer;
        width: min(360px, 68vw);
        pointer-events: auto;
        line-height: 0;
        /* Hidden until the bowl has fully appeared. */
        opacity: 0;
        transition: opacity .6s ease, filter .15s ease, transform .1s ease;
    }

    .cta.ready { opacity: 1; }

    .cta:hover { filter: brightness(1.1) drop-shadow(0 0 12px rgba(240, 205, 110, .35)); }
    .cta:active { transform: translateY(1px); filter: brightness(.95); }
    .cta img { width: 100%; height: auto; display: block; }

    /* The instruction plaque. */
    .instruction {
        width: min(74vw, 560px);
        height: auto;
        display: block;
        opacity: 0;
        transition: opacity .6s ease;
        filter: drop-shadow(0 6px 16px rgba(0, 0, 0, .45));
    }

    .instruction.ready { opacity: 1; }

    .bowl {
        position: relative;
        width: min(78vw, max(200px, calc(100vh - 360px)), 620px);
        aspect-ratio: 1;
        isolation: isolate;
        filter: drop-shadow(0 28px 48px #000b);
        transform-origin: 50% 50%;
    }

    /* "Dive in": the ink spills out of the ring and floods the whole screen. */
    .bowl-overlay.diving .bowl {
        transform: scale(var(--dive-scale, 5));
        transition: transform 1.9s cubic-bezier(.33, 0, .2, 1);
        will-change: transform;
    }

    /* The ring scales together with the ink (it grows past the screen edges,
       so we end up "inside" the omut). */
    .bowl-overlay.diving .instruction,
    .bowl-overlay.diving .cta {
        opacity: 0;
        transform: translateY(10px);
        transition: opacity .5s ease, transform .5s ease;
    }

    canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
        z-index: 1;
    }

    .frame {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        z-index: 2;
        pointer-events: none;
    }

    @media (max-width: 520px) {
        .bowl { width: min(96vw, 78vh); }
    }
  `]
})
export class OmutBowlComponent implements AfterViewInit, OnDestroy {
    /** When true, the bowl fades out (used for the cross-fade into the wish). */
    @Input() leaving = false;

    /** When true, render the bowl in place (not as a full-screen overlay). */
    @Input() inline = false;

    /** When true, show the button under the bowl. */
    @Input() showCta = false;

    /** When true, the button under the bowl fades in (after the bowl appeared). */
    @Input() ctaReady = false;

    /** When true, play the "dive into the omut" transition. */
    private _diving = false;
    @Input() set diving(value: boolean) {
        this._diving = value;
        if (value) { this.prepareDive(); }
    }
    get diving(): boolean { return this._diving; }

    /** Label for the CTA (accessibility). */
    @Input() ctaLabel = 'Открыть предсказание';

    /** Emitted when the CTA button is pressed. */
    @Output() cta = new EventEmitter<void>();

    readonly OPEN_IMAGE = 'assets/images/button/dive.webp';
    /** Instruction plaque shown above the bowl. */
    readonly INSTRUCTION_IMAGE = 'assets/images/omut/instruction.webp';

    private sky = inject(SkyService);

    readonly BOWL_IMAGE = BOWL_IMAGE;

    @ViewChild('ink', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;
    @ViewChild('bowlEl') bowlEl?: ElementRef<HTMLElement>;

    /**
     * Computes how far to scale the bowl so its ink opening covers the whole
     * viewport (the ring then fades away, leaving just the flooding ink).
     */
    private prepareDive(): void {
        const el = this.bowlEl?.nativeElement;
        if (!el) { return; }
        const rect = el.getBoundingClientRect();
        const halfDiagonal = Math.sqrt(window.innerWidth ** 2 + window.innerHeight ** 2) / 2;
        const openingRadius = 0.745 * rect.width / 2;
        const scale = openingRadius > 0 ? (halfDiagonal / openingRadius) * 1.1 : 5;
        el.style.setProperty('--dive-scale', String(scale));
    }

    private gl?: WebGLRenderingContext;
    private raf = 0;
    private start = 0;
    private resize = () => { };
    private uRes: WebGLUniformLocation | null = null;
    private uTime: WebGLUniformLocation | null = null;

    private readonly onVisibility = () => {
        if (document.hidden) {
            cancelAnimationFrame(this.raf);
        } else {
            this.start = 0;
            this.raf = requestAnimationFrame(this.frame);
        }
    };

    ngAfterViewInit(): void {
        this.init();
        document.addEventListener('visibilitychange', this.onVisibility);
    }

    ngOnDestroy(): void {
        document.removeEventListener('visibilitychange', this.onVisibility);
        cancelAnimationFrame(this.raf);
        window.removeEventListener('resize', this.resize);
        this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
        this.gl = undefined;
    }

    private readonly frame = (now: number) => {
        const gl = this.gl;
        if (!gl) { return; }
        if (!this.start) { this.start = now; }
        this.resize();
        if (this.uTime) { gl.uniform1f(this.uTime, (now - this.start) / 1000); }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        this.raf = requestAnimationFrame(this.frame);
    };

    private init(): void {
        const canvas = this.canvasRef.nativeElement;
        const gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'high-performance' });
        if (!gl) { return; }
        this.gl = gl;

        try {
            const program = gl.createProgram()!;
            gl.attachShader(program, this.compile(gl.VERTEX_SHADER, VERTEX_SHADER)!);
            gl.attachShader(program, this.compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER)!);
            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
                throw new Error(gl.getProgramInfoLog(program) || 'link error');
            }
            gl.useProgram(program);

            const buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
            const pos = gl.getAttribLocation(program, 'position');
            gl.enableVertexAttribArray(pos);
            gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

            this.uRes = gl.getUniformLocation(program, 'resolution');
            this.uTime = gl.getUniformLocation(program, 'time');

            // Fresh seed each mount: crypto entropy mixed with the current sky,
            // so the fog is random but "drawn under this sky".
            const uSeed = gl.getUniformLocation(program, 'seed');
            if (uSeed) {
                const rnd = this.sky.makeRng(this.sky.read());
                gl.uniform3f(uSeed, rnd() * 31.7, rnd() * 47.3, rnd() * 63.1);
            }

            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

            this.resize = () => {
                const dpr = Math.min(window.devicePixelRatio || 1, 1.35);
                const r = canvas.getBoundingClientRect();
                const w = Math.max(2, Math.floor(r.width * dpr));
                const h = Math.max(2, Math.floor(r.height * dpr));
                if (canvas.width !== w || canvas.height !== h) {
                    canvas.width = w;
                    canvas.height = h;
                    gl.viewport(0, 0, w, h);
                }
                if (this.uRes) { gl.uniform2f(this.uRes, canvas.width, canvas.height); }
            };

            window.addEventListener('resize', this.resize);
            this.raf = requestAnimationFrame(this.frame);
        } catch (e) {
            console.error('[omut-bowl] WebGL error', e);
        }
    }

    private compile(type: number, src: string): WebGLShader | null {
        const gl = this.gl!;
        const shader = gl.createShader(type);
        if (!shader) { return null; }
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(shader) || 'compile error');
        }
        return shader;
    }
}

const VERTEX_SHADER = `
attribute vec2 position; varying vec2 uv;
void main(){ uv=position*.5+.5; gl_Position=vec4(position,0.,1.); }
`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 uv;
uniform vec2 resolution;
uniform float time;
uniform vec3 seed;

float hash(vec3 p){
 p=fract(p*.3183099+.1);p*=17.;
 return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
float noise(vec3 x){
 vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
               mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
           mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
               mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){
 float v=0.,a=.5;
 for(int i=0;i<4;i++){v+=a*noise(p);p*=2.02;a*=.5;}
 return v;
}
vec3 inkColor(float v){
 vec3 abyss=vec3(.003,.018,.085);
 vec3 teal=vec3(.008,.16,.40);
 vec3 cyan=vec3(.012,.48,.78);
 vec3 silver=vec3(.36,.86,1.);
 vec3 c=mix(abyss,teal,smoothstep(.02,.43,v));
 c=mix(c,cyan,smoothstep(.30,.70,v)*.92);
 c=mix(c,silver,smoothstep(.67,.96,v)*.82);
 return c;
}
float volume(vec3 p,float t,out float fil){
 p+=seed;
 vec3 slowDrift=vec3(t*.075,t*.17,t*.035);
 vec3 midDrift=vec3(-t*.17,t*.34,t*.12);
 vec3 fastDrift=vec3(t*.29,t*.58,-t*.25);
 vec3 warp=vec3(
   fbm(p*1.7+vec3(0.,t*.19,3.))-.5,
   fbm(p*1.7+vec3(5.,-t*.27,1.))-.5,
   fbm(p*1.7+vec3(2.,4.,t*.16))-.5
 );
 vec3 q=p+warp*1.18;
 q.y+=t*.19;
 q.x+=.20*sin(q.y*2.7-t*.45)+.10*sin(q.y*5.0+t*.32);
 q.z+=.17*cos(q.y*2.2+t*.38)+.08*sin(q.y*4.4-t*.29);
 q.xy+=.15*vec2(sin(q.z*2.1+t*.3),cos(q.z*1.9-t*.25));
 q.yz+=.12*vec2(sin(q.x*2.8+t*.42),cos(q.x*2.2-t*.33));
 vec3 flameP=vec3(q.x*1.12,q.y*.76,q.z*1.12);
 float body=fbm(flameP*1.48+slowDrift);
 float folds=fbm(flameP*3.0+warp*1.6+midDrift);
 float threads=1.-abs(2.*fbm(flameP*5.8+fastDrift)-1.);
 float wisps=1.-abs(2.*fbm(flameP*9.4+vec3(-t*.43,t*.72,t*.39))-1.);
 float field=body*.53+folds*.28+threads*.13+wisps*.06;
 float threshold=.49+.045*sin(t*.38+q.y*1.9)+.025*sin(q.x*3.0-t*.28);
 float d=smoothstep(threshold-.09,threshold+.10,field);
 fil=smoothstep(.60,.91,threads)*smoothstep(.37,.70,folds);
 float lace=smoothstep(.65,.94,wisps)*smoothstep(.38,.68,body);
 float tongues=smoothstep(.48,.72,folds)*smoothstep(.42,.68,body);
 d=clamp(d*.88+fil*.36+lace*.22+tongues*.12,0.,1.);
 return d;
}
void main(){
 vec2 p=(uv-.5)*2.;
 p.x*=resolution.x/resolution.y;

 // Extend the animated surface to the exact inner edge of the ring artwork.
 float opening=.745;
 vec2 q=p/opening;
 float r=sqrt(dot(q,q));
 if(r>1.015){gl_FragColor=vec4(0.0);return;}

 float t=time;
 // A fresh domain seed changes the actual cloud structure on every page load.
 // Rotate and offset the noise field (not the bowl mask), then give each
 // frequency band its own seeded offset so the initial swirls are genuinely new.
 float seedAngle=seed.z*0.37;
 mat2 seedRotation=mat2(cos(seedAngle),-sin(seedAngle),sin(seedAngle),cos(seedAngle));
 vec2 seedShift=vec2(seed.x*1.73+seed.z*.31,seed.y*1.91-seed.z*.27);
 vec2 flow=seedRotation*q+seedShift;
 flow+=.17*vec2(
   sin(q.y*2.6+t*.20)+.42*sin(q.y*6.4-t*.16),
   cos(q.x*2.4-t*.17)+.38*cos(q.x*5.8+t*.19)
 );
 vec2 warp=vec2(
   fbm(vec3(flow*1.85+vec2(2.7,1.3)+seedShift.yx*.37,t*.105+seed.x)),
   fbm(vec3(flow*1.85+vec2(7.1,4.6)-seedShift*.29,-t*.12+seed.y))
 )-.5;
 vec2 w=flow+warp*.62;
 float broad=fbm(vec3(w*2.15+vec2(t*.025,-t*.035)+seedShift*.19,t*.09+seed.z));
 float middle=fbm(vec3(w*4.25+vec2(-t*.11,t*.15)-seedShift.yx*.23,-t*.16+seed.x*.7));
 float fine=fbm(vec3(w*8.6+vec2(t*.20,-t*.18)+seedShift*.11,t*.24+seed.y*.8));
 float threadNoise=fbm(vec3(w*6.3+vec2(-t*.18,t*.27)+seedShift.yx*.31,t*.29+seed.z*.6));
 float threads=1.-abs(2.*threadNoise-1.);
 float hairNoise=fbm(vec3(w*12.8+vec2(t*.29,-t*.25)-seedShift*.17,-t*.33+seed.x*.9));
 float hairs=1.-abs(2.*hairNoise-1.);

 float cloud=smoothstep(.22,.78,broad*.58+middle*.42);
 float folds=smoothstep(.28,.78,middle*.62+fine*.38);
 float softCloud=smoothstep(.18,.72,broad*.72+middle*.28);
 float filaments=smoothstep(.48,.88,threads)*smoothstep(.24,.70,broad);
 float hairlines=smoothstep(.62,.94,hairs)*smoothstep(.28,.72,middle);

 vec3 midnight=vec3(.008,.075,.19);
 vec3 ocean=vec3(.012,.28,.57);
 vec3 bright=vec3(.035,.55,.88);
 vec3 ice=vec3(.42,.88,1.0);
 vec3 col=mix(midnight,ocean,softCloud*.88+.12);
 col=mix(col,bright,cloud*.55+folds*.30);
 col=mix(col,ice,filaments*.43+hairlines*.28);

 float centerGlow=exp(-dot(q*vec2(.88,1.02),q*vec2(.88,1.02))*1.65);
 float glowPattern=.22+softCloud*.30+filaments*.34+hairlines*.18;
 col+=vec3(.10,.48,.82)*centerGlow*glowPattern*.58;
 col+=vec3(.055,.34,.68)*(filaments*.40+hairlines*.26);

 // Let the same moving ink reach the inner wall. The outermost part is
 // gently lifted toward the bowl's reflected cyan, instead of falling into
 // the dark values that created the eyeliner-like ring.
 float edgeBand=smoothstep(.66,.98,r);
 float edgeNoise=fbm(vec3(q*vec2(7.0,7.8)+vec2(t*.12,-t*.16),t*.19));
 float edgeThreads=1.-abs(2.*fbm(vec3(q*10.5+vec2(-t*.20,t*.24),t*.26))-1.);
 float tendrils=smoothstep(.48,.82,edgeThreads)*smoothstep(.35,.72,edgeNoise);

 // A soft luminance floor only near the perimeter; the cloud structure
 // and its motion remain unchanged in the main body of the ink.
 float edgeLift=smoothstep(.72,1.0,r);
 vec3 reflectedBlue=vec3(.018,.235,.43);
 col=mix(col,max(col,reflectedBlue),edgeLift*.82);

 float rimGlow=edgeBand*(.22+.38*edgeNoise+.46*tendrils);
 col+=vec3(.035,.34,.68)*rimGlow*.58;
 col=mix(col,vec3(.20,.70,.94),edgeBand*tendrils*.20);

 // Keep full coverage up to the lip, then use a very short antialiased
 // alpha transition so no dark fringe is produced by a hard circular cut.
 float alpha=1.-smoothstep(1.006,1.018,r);
 gl_FragColor=vec4(col,alpha);
}
`;
