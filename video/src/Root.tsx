import { getAudioDurationInSeconds } from '@remotion/media-utils';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { useEffect, useState, type ComponentType } from 'react';
import { AbsoluteFill, Audio, Composition, continueRender, delayRender, Sequence, staticFile, type CalculateMetadataFunction } from 'remotion';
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
  music: string | null;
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
      const seconds = a ? LEAD + a.seconds + TAIL : s.seconds;
      return { src: a?.src ?? null, frames: Math.round(seconds * FPS) + CROSS };
    }),
  );
  const music = (await probe('music'))?.src ?? null;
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

function Demo({ clips, music }: Props) {
  useFont();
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
      {music ? <Audio src={music} volume={0.12} loop /> : null}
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
