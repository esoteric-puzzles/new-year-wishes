import {
    AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, OnDestroy, ViewChild
} from '@angular/core';
import { CommonModule } from '@angular/common';

/**
 * The "Омут предсказаний" crystal ball with emerald "ink" (a raymarched WebGL
 * shader). Shown as a full-screen overlay (transparent background, so the page
 * background image stays visible) while a prediction is being prepared.
 *
 * The animation loop is started in ngAfterViewInit and stopped in ngOnDestroy,
 * so nothing runs while the ball is hidden.
 */
@Component({
    selector: 'app-fortune-ball',
    standalone: true,
    imports: [CommonModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
    <div class="ball-overlay" [class.leaving]="leaving">
      <div class="ball">
        <canvas #ink></canvas>
        <div class="glass"></div>
        <div class="ornament"></div>
      </div>
    </div>
  `,
    styles: [`
    .ball-overlay {
        position: fixed;
        inset: 0;
        display: grid;
        place-items: center;
        /* Above the page content: app-root > * forces z-index 1 on this host */
        z-index: 100;
        opacity: 1;
        transition: opacity .8s ease;
    }

    .ball-overlay.leaving {
        opacity: 0;
    }

    .ball {
        position: relative;
        width: min(min(76vw, 76vh), 570px);
        aspect-ratio: 1;
        border-radius: 50%;
        overflow: hidden;
        isolation: isolate;
        background: #092522;
        box-shadow: 0 35px 110px #000e, 0 0 90px #72e6c84a, inset 0 0 70px #a5ffe533;
        border: 3px solid transparent;
        background-clip: padding-box;
        animation: ball-in .7s ease both;
    }

    @keyframes ball-in {
        from { opacity: 0; transform: scale(.94); }
        to   { opacity: 1; transform: scale(1); }
    }

    canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
    }

    .glass {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        pointer-events: none;
        z-index: 2;
        background:
            radial-gradient(ellipse 34% 15% at 27% 14%, #fffbe6a0 0%, #fff2c02a 42%, transparent 76%),
            radial-gradient(ellipse 78% 78% at 50% 54%, transparent 58%, #07171488 100%),
            linear-gradient(132deg, #fff3c41c 0%, transparent 28%, transparent 72%, #ffe8a31c 100%);
        box-shadow: inset 0 0 0 1px #fff0bd70, inset 0 0 25px #e6bd642e, inset 0 -18px 34px #0008;
    }

    .glass:before {
        content: "";
        position: absolute;
        inset: 0;
        border-radius: 50%;
        border: 7px solid transparent;
        background: linear-gradient(132deg, #6f481d 0%, #b1843d 12%, #e0c17a 23%, #8b642e 36%, #c6a15b 49%, #f0d99a 57%, #98713a 70%, #d0ad68 84%, #725020 100%) border-box;
        -webkit-mask: linear-gradient(#000 0 0) padding-box, linear-gradient(#000 0 0);
        -webkit-mask-composite: xor;
        mask-composite: exclude;
        opacity: .98;
        pointer-events: none;
        filter: drop-shadow(0 0 3px #b58b4c55);
    }

    .ornament {
        position: absolute;
        z-index: 3;
        inset: 1.6%;
        border-radius: 50%;
        pointer-events: none;
        background:
            repeating-conic-gradient(from 2deg, #f8df9b00 0deg 7deg, #f4d27a55 7.15deg 7.45deg, #fff1bd00 7.7deg 15deg),
            radial-gradient(circle at 50% 50%, transparent 0 68.5%, #f2d38a12 69%, transparent 70%),
            radial-gradient(circle at 50% 50%, transparent 0 76%, #f4d88b20 76.2%, transparent 76.7%);
        -webkit-mask: radial-gradient(circle, #0000 0 70%, #000 70.5% 98%, #0000 99%);
        mask: radial-gradient(circle, #0000 0 70%, #000 70.5% 98%, #0000 99%);
        opacity: .8;
    }
  `]
})
export class FortuneBallComponent implements AfterViewInit, OnDestroy {
    /** When true, the ball fades out (used for the cross-fade into the wish). */
    @Input() leaving = false;

    @ViewChild('ink', { static: true }) canvasRef!: ElementRef<HTMLCanvasElement>;

    private gl?: WebGLRenderingContext;
    private raf = 0;
    private start = 0;
    private resize = () => { };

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
        // free the GL context
        const lose = this.gl?.getExtension('WEBGL_lose_context');
        lose?.loseContext();
        this.gl = undefined;
    }

    private uRes: WebGLUniformLocation | null = null;
    private uTime: WebGLUniformLocation | null = null;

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
        const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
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
            console.error('[fortune-ball] WebGL error', e);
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

float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),
                mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),
                mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float v=0.,a=.5; for(int i=0;i<4;i++){v+=a*noise(p);p*=2.02;a*=.5;} return v; }
vec3 inkColor(float v){
  vec3 abyss=vec3(.006,.035,.15);
  vec3 teal=vec3(.008,.20,.52);
  vec3 jade=vec3(.015,.57,.88);
  vec3 silver=vec3(.42,.91,1.0);
  vec3 c=mix(abyss,teal,smoothstep(.02,.43,v));
  c=mix(c,jade,smoothstep(.30,.70,v)*.92);
  c=mix(c,silver,smoothstep(.67,.96,v)*.82);
  return c;
}
float volume(vec3 p,float t,out float fil){
  vec3 slowDrift=vec3(t*.075,t*.17,t*.035);
  vec3 midDrift=vec3(-t*.17,t*.34,t*.12);
  vec3 fastDrift=vec3(t*.29,t*.58,-t*.25);
  vec3 warp=vec3(
    fbm(p*1.7+vec3(0.,t*.19,3.))-.5,
    fbm(p*1.7+vec3(5.,-t*.27,1.))-.5,
    fbm(p*1.7+vec3(2.,4.,t*.16))-.5
  );
  vec3 q=p+warp*1.18;
  q.y += t*.19;
  q.x += .20*sin(q.y*2.7-t*.45)+.10*sin(q.y*5.0+t*.32);
  q.z += .17*cos(q.y*2.2+t*.38)+.08*sin(q.y*4.4-t*.29);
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
  vec2 screen=(uv-.5)*2.;
  screen.x*=resolution.x/resolution.y;
  float rr=dot(screen,screen);
  if(rr>1.){ gl_FragColor=vec4(.003,.012,.018,1.); return; }
  float t=time;
  vec3 ro=vec3(0.,0.,2.65);
  vec3 rd=normalize(vec3(screen*1.05,-1.85));
  float b=dot(ro,rd);
  float sphereRadius=1.72;
  float c=dot(ro,ro)-sphereRadius*sphereRadius;
  float disc=b*b-c;
  float nearT=max(0.,-b-sqrt(max(disc,0.)));
  float farT=-b+sqrt(max(disc,0.));
  vec3 accum=vec3(0.);
  float trans=1.;
  float glow=0.;
  float best=0.;
  for(int i=0;i<42;i++){
    float f=(float(i)+.5)/42.;
    float dist=mix(nearT,farT,f);
    vec3 pos=(ro+rd*dist)/sphereRadius;
    float fil;
    float den=volume(pos*1.18,t,fil);
    float depthFade=smoothstep(nearT,nearT+.20,dist)*(1.-.20*f);
    float density=den*depthFade*.105;
    vec3 col=inkColor(.22+den*.72+fil*.10);
    float light=pow(max(fil-.62,0.)*2.8,2.);
    col+=vec3(.10,.66,1.0)*light*.72;
    float a=clamp(density,0.,.20);
    accum+=trans*col*a;
    trans*=1.-a;
    glow+=light*trans*.002;
    best=max(best,den);
  }
  vec3 water=vec3(.004,.018,.075);
  vec3 col=accum+water*trans;
  col+=vec3(.035,.36,.95)*glow;
  float innerLight=pow(max(best-.58,0.)*2.0,2.);
  col+=vec3(.025,.24,.82)*innerLight*.22;
  float edge=smoothstep(.58,1.,sqrt(rr));
  col*=1.-.16*edge;
  float grain=hash(vec3(floor(uv*resolution*.34),floor(t*2.)));
  col+=vec3(.12,.52,1.0)*step(.997,grain)*.25;
  gl_FragColor=vec4(col,1.);
}
`;
