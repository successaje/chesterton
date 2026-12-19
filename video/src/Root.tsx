import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { useEffect, useState, type ComponentType } from 'react';
import { AbsoluteFill, Audio, Composition, interpolate, continueRender, delayRender, Sequence, staticFile, type CalculateMetadataFunction } from 'remotion';
import { FONT } from './kit';
import { Agents, Bitbucket, Built, Close, ColdOpen, Guard, Incidents, Meet, Problem, PutUp, WakeUp, type SceneProps } from './scenes';

const FPS = 30;
const CROSS = 14; // frames each transition overlaps
const LEAD = 0.5; // seconds of silence before each voice clip
const TAIL = 0.9; // seconds after it

/** The scenes in order, each with its voice clip and a length to use until the clip exists. */
const SCENES: Array<{ id: string; vo: string; seconds: number; C: ComponentType<SceneProps> }> = [
  { id: 'cold-open', vo: 'vo-01', seconds: 10, C: ColdOpen },
  { id: 'problem', vo: 'vo-02', seconds: 15, C: Problem },
  { id: 'meet', vo: 'vo-03', seconds: 15, C: Meet },
  { id: 'put-up', vo: 'vo-04', seconds: 22, C: PutUp },
  { id: 'guard', vo: 'vo-05', seconds: 24, C: Guard },
  { id: 'wake-up', vo: 'vo-06', seconds: 26, C: WakeUp },
  { id: 'incidents', vo: 'vo-07', seconds: 17, C: Incidents },
  { id: 'agents', vo: 'vo-08', seconds: 18, C: Agents },
  { id: 'bitbucket', vo: 'vo-09', seconds: 13, C: Bitbucket },
  { id: 'built', vo: 'vo-10', seconds: 15, C: Built },
  { id: 'close', vo: 'vo-11', seconds: 6, C: Close },
];

interface Props {
  [key: string]: unknown;
  clips: Array<{ src: string | null; frames: number }>;
  music: { src: string; frames: number } | null;
}

async function probe(name: string): Promise<{ src: string; seconds: number } | null> {
  for (const ext of ['mp3', 'wav', 'm4a']) {
    const src = staticFile(`${name}.${ext}`);
    try {
      const head = await fetch(src, { method: 'HEAD' });
      if (!head.ok) continue;
      return { src, seconds: await getAudioDurationInSeconds(src) };
    } catch {
      // not there
    }
  }
  return null;
}

const calculateMetadata: CalculateMetadataFunction<Props> = async () => {
  const clips = await Promise.all(
    SCENES.map(async (s) => {
      const a = await probe(`vo/${s.vo}`);
      // The close holds a little longer, so the music can land.
      const seconds = a ? LEAD + a.seconds + TAIL + (s.id === 'close' ? 1.6 : 0) : s.seconds;
      return { src: a?.src ?? null, frames: Math.round(seconds * FPS) + CROSS };
    }),
  );
  const m = await probe('music');
  const music = m ? { src: m.src, frames: Math.floor(m.seconds * FPS) } : null;
  const total = clips.reduce((n, c) => n + c.frames, 0) - CROSS * (clips.length - 1);
  return { durationInFrames: total, props: { clips, music } };
};

function useFont() {
  const [handle] = useState(() => delayRender('Loading Inter'));
  useEffect(() => {
    const face = new FontFace('Inter', `url(${staticFile('fonts/inter.woff2')}) format('woff2')`, { weight: '100 900' });
    face
      .load()
      .then((f) => {
        document.fonts.add(f);
        continueRender(handle);
      })
      .catch(() => continueRender(handle));
  }, [handle]);
}

const BED = 0.11; // music under the voice
const OPEN = 0.2; // music on its own, before the first line and after the last

/**
 * The music bed. It swells at the open and the close, and if the track is shorter
 * than the video a second copy crossfades in from part-way through, so there is no
 * audible restart.
 */
function Music({ src, frames, total }: { src: string; frames: number; total: number }) {
  const X = 4 * FPS; // crossfade length
  const shape = (f: number) => {
    const g = f;
    const intro = interpolate(g, [0, 12, LEAD * FPS, LEAD * FPS + 20], [0, OPEN, OPEN, BED], CLAMP);
    const outro = interpolate(g, [total - 5.5 * FPS, total - 4 * FPS, total - 2 * FPS, total], [BED, OPEN, OPEN, 0], CLAMP);
    return g < total / 2 ? intro : outro;
  };
  if (frames >= total) return <Audio src={src} volume={shape} />;
  const join = frames - X; // where the second copy starts
  const skip = Math.min(30 * FPS, Math.max(0, frames - (total - join) - X)); // start the second copy mid-track
  return (
    <>
      <Sequence durationInFrames={frames}>
        <Audio src={src} volume={(f) => shape(f) * interpolate(f, [join, frames], [1, 0], CLAMP)} />
      </Sequence>
      <Sequence from={join}>
        <Audio src={src} startFrom={skip} volume={(f) => shape(f + join) * interpolate(f, [0, X], [0, 1], CLAMP)} />
      </Sequence>
    </>
  );
}

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

function Demo({ clips, music }: Props) {
  useFont();
  const total = clips.reduce((n, c) => n + c.frames, 0) - CROSS * (clips.length - 1);
  const last = clips.length - 1;
  return (
    <AbsoluteFill style={{ fontFamily: FONT, background: '#12100d' }}>
      <TransitionSeries>
        {SCENES.flatMap((s, i) => {
          const clip = clips[i] ?? { src: null, frames: s.seconds * FPS };
          const seq = (
            <TransitionSeries.Sequence key={s.id} durationInFrames={clip.frames} name={s.id}>
              <s.C dur={clip.frames} />
              {clip.src ? (
                <Sequence from={Math.round(LEAD * FPS)} name={`${s.vo}`}>
                  <Audio src={clip.src} />
                </Sequence>
              ) : null}
            </TransitionSeries.Sequence>
          );
          return i < last ? [seq, <TransitionSeries.Transition key={`${s.id}-t`} presentation={fade()} timing={linearTiming({ durationInFrames: CROSS })} />] : [seq];
        })}
      </TransitionSeries>
      {music ? <Music {...music} total={total} /> : null}
    </AbsoluteFill>
  );
}

export function Root() {
  return (
    <Composition
      id="Demo"
      component={Demo}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={SCENES.reduce((n, s) => n + s.seconds * FPS, 0)}
      defaultProps={{ clips: [], music: null } as Props}
      calculateMetadata={calculateMetadata}
    />
  );
}
