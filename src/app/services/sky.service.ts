import { Injectable } from '@angular/core';
import { EclipticGeoMoon, MoonPhase, SiderealTime } from 'astronomy-engine';

/** A snapshot of the sky at the moment a wish is generated. */
export interface SkyReading {
    /** Moon ecliptic longitude, 0..360. */
    moonLon: number;
    /** Moon ecliptic latitude. */
    moonLat: number;
    /** Moon phase, 0..1 (0 = new, 0.5 = full). */
    phase: number;
    /** Zodiac sign of the Moon, 0..11 (0 = Aries). */
    signIndex: number;
    /** e.g. "Рак". */
    signName: string;
    /** e.g. "растущая". */
    phaseName: string;
    /** e.g. "Луна в Раке · растущая". */
    description: string;
    /** 32-bit fingerprint of the whole reading. */
    hash: number;
}

const SIGNS = [
    'Овен', 'Телец', 'Близнецы', 'Рак', 'Лев', 'Дева',
    'Весы', 'Скорпион', 'Стрелец', 'Козерог', 'Водолей', 'Рыбы'
];

/** FNV-1a over the raw IEEE-754 bits of the given numbers. */
function fnv1a(values: number[]): number {
    let h = 2166136261 >>> 0;
    const buf = new Float64Array(1);
    const words = new Uint32Array(buf.buffer);
    for (const value of values) {
        buf[0] = value;
        for (let i = 0; i < 2; i++) {
            h ^= words[i];
            h = Math.imul(h, 16777619) >>> 0;
        }
    }
    return h >>> 0;
}

/** sfc32: a small, fast, high-quality PRNG (returns [0,1)). */
function sfc32(a: number, b: number, c: number, d: number): () => number {
    return () => {
        a |= 0; b |= 0; c |= 0; d |= 0;
        const t = (a + b | 0) + d | 0;
        d = d + 1 | 0;
        a = b ^ (b >>> 9);
        b = (c + (c << 3)) | 0;
        c = (c << 21) | (c >>> 11);
        c = (c + t) | 0;
        return (t >>> 0) / 4294967296;
    };
}

function phaseName(phase: number): string {
    if (phase < 0.03 || phase > 0.97) { return 'новолуние'; }
    if (phase < 0.22) { return 'растущая'; }
    if (phase < 0.28) { return 'полнолуние'; }
    if (phase < 0.47) { return 'убывающая'; }
    if (phase < 0.53) { return 'полнолуние'; }
    return 'убывающая';
}

/**
 * Reads the current sky and turns it into a "mood" that biases the wish and
 * fog generation, while a crypto-seeded sfc32 PRNG keeps the result random.
 */
@Injectable({ providedIn: 'root' })
export class SkyService {
    /** Snapshot of the sky right now. */
    read(date: Date = new Date()): SkyReading {
        const moon = EclipticGeoMoon(date);
        const moonLon = ((moon.lon % 360) + 360) % 360;
        const moonLat = moon.lat;
        const phase = (((MoonPhase(date) % 360) + 360) % 360) / 360;
        const signIndex = Math.floor(moonLon / 30) % 12;
        const signName = SIGNS[signIndex];
        const name = phaseName(phase);
        const sidereal = SiderealTime(date);

        return {
            moonLon,
            moonLat,
            phase,
            signIndex,
            signName,
            phaseName: name,
            description: `Луна в ${signName}е · ${name}`,
            hash: fnv1a([moonLon, moonLat, phase, sidereal])
        };
    }

    /**
     * A fresh sfc32 generator: crypto entropy mixed with the sky fingerprint,
     * so the result is random but "under this sky".
     */
    makeRng(reading?: SkyReading): () => number {
        const words = new Uint32Array(3);
        try {
            window.crypto.getRandomValues(words);
        } catch {
            for (let i = 0; i < 3; i++) { words[i] = Math.floor(Math.random() * 4294967296); }
        }
        const sky = reading?.hash ?? 0;
        return sfc32(
            words[0] ^ sky,
            words[1] ^ Math.imul(sky, 0x9e3779b1),
            words[2],
            sky ^ 0x85ebca6b
        );
    }

    /**
     * Picks an index in [0, count) with a sky-shaped bias: a "band" of the list
     * centred on the Moon's position is more likely, but the exact pick is random.
     */
    pickIndex(count: number, reading: SkyReading): number {
        if (count <= 1) { return 0; }
        const rnd = this.makeRng(reading);
        const centre = reading.moonLon / 360;

        const weights: number[] = new Array(count);
        let total = 0;
        for (let i = 0; i < count; i++) {
            let d = Math.abs(i / count - centre);
            d = Math.min(d, 1 - d);                       // circular distance, 0..0.5
            const w = 0.15 + 0.85 * (1 - d * 2) ** 2;     // peak at the centre
            weights[i] = w;
            total += w;
        }

        let r = rnd() * total;
        for (let i = 0; i < count; i++) {
            r -= weights[i];
            if (r <= 0) { return i; }
        }
        return count - 1;
    }
}
