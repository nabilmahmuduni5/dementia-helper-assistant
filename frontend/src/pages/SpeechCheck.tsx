import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { SpeechPicture } from "../components/ParkPicture.tsx";
import { Screen } from "../components/Shell.tsx";
import { Button, ButtonLink, Problem } from "../components/ui.tsx";
import { request, type CheckAnswer, type SpeechStatus } from "../lib/api.ts";
import { AudioProblem, clock, MAX_SECONDS, MIN_SECONDS, prepare, type Prepared } from "../lib/audio.ts";
import { useSubmit } from "../lib/useSubmit.ts";

interface Start { forWhom?: "me" | "other" | "example"; caseId?: string; code?: string; pairId?: string }
type Phase = "ready" | "recording" | "preparing" | "recorded";

const WHY_OFF = {
  OFF: "The speech check is not switched on yet. On a computer of your own, see the README, step \"Speech check\".",
  LOADING: "The speech check is starting. This takes up to a few minutes the first time. Try again soon.",
  NO_MODEL: "The speech model file is missing. See the README, step \"Speech model\".",
  OLD_MODEL: "The speech model file is from an older export, without the \"too different\" check. Run the new export cell on Kaggle and replace the file. See the README, step \"Speech model\".",
  LOAD_FAILED: "The speech model could not be loaded. Look at the terminal for the reason.",
} as const;

// FR-16 to FR-18: record or upload, check the recording, then send it
export function SpeechCheck() {
  const start = (useLocation().state ?? {}) as Start;
  const navigate = useNavigate();
  const [status, setStatus] = useState<SpeechStatus | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [english, setEnglish] = useState(false);
  const [consentError, setConsentError] = useState<string>();
  const [phase, setPhase] = useState<Phase>("ready");
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [problem, setProblem] = useState<string>();
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [playUrl, setPlayUrl] = useState<string>();
  const recorder = useRef<{ stop: () => void } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const { busy, error, fields, run } = useSubmit();
  const canRecord = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";
  const me = start.forWhom === "me";

  useEffect(() => { request<SpeechStatus>("GET", "/api/checks/speech/status").then(setStatus, () => setStatus({ available: false, reason: "OFF" })); }, []);
  useEffect(() => () => { recorder.current?.stop(); }, []);
  useEffect(() => () => { if (playUrl) URL.revokeObjectURL(playUrl); }, [playUrl]);

  if (!start.forWhom && !start.caseId) return <Navigate to="/check/new" replace />;
  if (!status) return <p className="text-quiet">Loading…</p>;
  if (!status.available) {
    return (
      <Screen title="The speech check is not ready" text={<p>{WHY_OFF[status.reason]}</p>}>
        {start.pairId && <ButtonLink to={`/both/${start.pairId}`}>See the MRI result</ButtonLink>}
        <ButtonLink look={start.pairId ? "second" : "main"} to="/account">Back to my checks</ButtonLink>
      </Screen>
    );
  }

  const consentOk = () => {
    if (agreed && english) return true;
    setConsentError(!agreed ? "Please confirm that the speaker agrees to be recorded." : "The speech check works only in English.");
    return false;
  };

  const use = async (blob: Blob) => {
    setPhase("preparing");
    setProblem(undefined);
    try {
      const p = await prepare(blob);
      setPrepared(p);
      setPlayUrl(URL.createObjectURL(p.wav));
      setPhase("recorded");
    } catch (e) {
      setProblem(e instanceof AudioProblem ? e.message : "We could not read this recording. Please try again.");
      setPhase("ready");
    }
  };

  const record = async () => {
    if (!consentOk()) return;
    setProblem(undefined);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      setProblem("The microphone could not be used. Allow the microphone for this site, or upload a recording instead.");
      return;
    }
    const chunks: Blob[] = [];
    const mr = new MediaRecorder(stream);
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    ctx.createMediaStreamSource(stream).connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const began = Date.now();
    const tick = window.setInterval(() => {
      const s = (Date.now() - began) / 1000;
      setSeconds(s);
      analyser.getByteTimeDomainData(samples);
      setLevel(Math.min(1, (Math.max(...samples) - 128) / 64));
      if (s >= MAX_SECONDS) mr.stop();
    }, 200);
    mr.ondataavailable = (e) => chunks.push(e.data);
    mr.onstop = () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
      recorder.current = null;
      void use(new Blob(chunks, { type: mr.mimeType }));
    };
    recorder.current = { stop: () => mr.state !== "inactive" && mr.stop() };
    mr.start(1000);
    setSeconds(0);
    setPhase("recording");
  };

  const send = () => run(async () => {
    if (!prepared || !consentOk()) return;
    const q = new URLSearchParams({
      consent: "yes", english: "yes",
      ...(start.pairId ? { pairId: start.pairId } : start.caseId ? { caseId: start.caseId } : { forWhom: start.forWhom === "other" ? "other" : "me" }),
    });
    const r = await request<CheckAnswer>("POST", `/api/checks/speech?${q}`, prepared.wav);
    navigate(start.pairId ? `/both/${start.pairId}` : `/checks/${r.check.id}`, { replace: true });
  });

  const again = () => { setPrepared(null); setPlayUrl(undefined); setPhase("ready"); setProblem(undefined); };

  return (
    <Screen
      title="Describe this picture"
      petals={{ ready: 2, recording: 3, preparing: 4, recorded: 5 }[phase]}
      text={
        <>
          {start.pairId ? <p className="font-bold text-quiet">Part 2 of 2: speech check</p> : start.code && <p>Checking {start.code.replace("-", "\u2011")} again.</p>}
          <p>Tell us everything you see happening in the picture, in English. Talk for 1 to 2 minutes, as you normally would. There are no right or wrong answers.</p>
        </>
      }
    >
      <SpeechPicture />

      <fieldset className="space-y-2.5">
        <legend className="font-bold">Before you start</legend>
        {[
          [agreed, setAgreed, me ? "I agree to be recorded for this check." : "The speaker agrees to be recorded for this check."],
          [english, setEnglish, me ? "I will speak in English." : "The speaker will speak in English."],
        ].map(([value, set, label]) => (
          <label key={label as string} className="flex cursor-pointer items-start gap-3 rounded-lg border-2 border-line px-4 py-3">
            <input type="checkbox" checked={value as boolean} onChange={(e) => { (set as (v: boolean) => void)(e.target.checked); setConsentError(undefined); }} className="mt-1 size-5 shrink-0 accent-action" />
            <span>{label as string}</span>
          </label>
        ))}
        {consentError && <p role="alert" className="font-bold text-alarm">{consentError}</p>}
        <p className="text-quiet">The recording is used only for this check and deleted as soon as the result is ready.</p>
      </fieldset>

      {problem && <p role="alert" className="rounded-lg border-2 border-alarm px-4 py-3 font-bold text-alarm">{problem}</p>}

      {phase === "ready" && (
        <>
          {canRecord
            ? <Button onClick={record}>Start recording</Button>
            : <p className="rounded-lg bg-sky/40 px-4 py-3">This browser cannot record here. Upload a recording instead.</p>}
          <div>
            <Button look="second" onClick={() => consentOk() && file.current?.click()}>Upload a recording</Button>
            <input ref={file} type="file" accept="audio/*,.wav,.mp3,.m4a,.webm" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void use(f); e.target.value = ""; }} />
            <p className="mt-1.5 text-quiet">WAV, MP3, M4A or WebM, from {MIN_SECONDS} seconds to 5 minutes long.</p>
          </div>
        </>
      )}

      {phase === "recording" && (
        <div className="space-y-4 rounded-lg border-2 border-action px-4 py-4" role="status">
          <p className="flex items-center gap-3 text-lg font-bold">
            <span className="size-3 animate-pulse rounded-full bg-alarm" aria-hidden />
            Recording {clock(seconds)}
          </p>
          <div className="h-3 overflow-hidden rounded-full bg-sky" aria-hidden><div className="h-full bg-petal transition-[width]" style={{ width: `${Math.round(level * 100)}%` }} /></div>
          <p className="text-quiet">{seconds < MIN_SECONDS ? `Keep talking: at least ${MIN_SECONDS - Math.floor(seconds)} more seconds.` : "You can stop whenever you are done. It stops by itself at 5 minutes."}</p>
          <Button onClick={() => recorder.current?.stop()}>Stop</Button>
        </div>
      )}

      {phase === "preparing" && <p role="status" className="text-quiet">Checking the recording…</p>}

      {phase === "recorded" && prepared && (
        <div className="space-y-4">
          <div className="rounded-lg border-2 border-sky px-4 py-3">
            <p className="font-bold">Your recording, {clock(prepared.seconds)} long</p>
            <audio controls src={playUrl} className="mt-2 w-full" />
          </div>
          <Problem error={error} />
          {fields.recording && <p role="alert" className="font-bold text-alarm">{fields.recording}</p>}
          <Button busy={busy} onClick={send}>Send for checking</Button>
          <Button look="second" onClick={again}>Record again</Button>
        </div>
      )}

      {phase !== "recording" && (start.pairId
        ? <ButtonLink look="second" to={`/both/${start.pairId}`}>Skip the speech check</ButtonLink>
        : <ButtonLink look="second" to="/account">Cancel</ButtonLink>)}
    </Screen>
  );
}
