"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { chromeText } from "@/lib/survey/chrome";
import { MAX_ATTACHMENT_BYTES, MAX_RECORD_MS } from "@/lib/survey/limits";
import { allowsAudio, stepIsRequired, surveySteps } from "@/lib/survey/steps";
import { surveyText } from "@/lib/survey/text";
import type { SurveyConfig, SurveyFile, SurveyLanguage, SurveyQuestion } from "@/lib/survey/types";
import { MAX_FILE_BYTES } from "@/lib/survey/validate";

type Recording = {
  blob: Blob;
  url: string;
  contentType: string;
};

type Props = {
  survey: SurveyConfig;
  lang: SurveyLanguage;
};

function pickRecorderMime() {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac", "audio/ogg"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function formatClock(ms: number) {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

async function fileToPayload(key: string, file: Blob, filename: string, contentType: string): Promise<SurveyFile> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return {
    key,
    filename,
    contentType,
    byteLength: bytes.byteLength,
    dataBase64: btoa(binary),
  };
}

export function SurveyForm({ survey, lang }: Props) {
  const steps = useMemo(() => surveySteps(survey.questions), [survey.questions]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [invalid, setInvalid] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [status, setStatus] = useState<"form" | "success" | "error">("form");
  const [serverError, setServerError] = useState("");
  const [fileNote, setFileNote] = useState("");
  const [sending, setSending] = useState(false);
  const [recordings, setRecordings] = useState<Record<string, Recording>>({});
  const [creativeFiles, setCreativeFiles] = useState<Record<string, File>>({});
  const [recordingKey, setRecordingKey] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const [startedAt, setStartedAt] = useState(0);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const formId = useId();
  const step = steps[index] || [];
  const required = stepIsRequired(step);
  const last = index === steps.length - 1;
  const basic = step.some((question) => question.group === "basic");

  useEffect(() => {
    setStartedAt(Date.now());
  }, []);

  useEffect(() => {
    return () => {
      stopTimer();
      recorderRef.current?.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      Object.values(recordings).forEach((item) => URL.revokeObjectURL(item.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cleanup on unmount only
  }, []);

  function stopTimer() {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function value(question: SurveyQuestion) {
    return answers[question.key] || "";
  }

  function update(key: string, next: string) {
    setAnswers((current) => ({ ...current, [key]: next }));
    setInvalid((current) => current.filter((item) => item !== key));
  }

  function validateStep() {
    const missing = step
      .filter((question) => question.required && question.type !== "section" && question.type !== "file" && !value(question).trim())
      .map((question) => question.key);
    setInvalid(missing);
    if (missing[0]) document.getElementById(`${formId}-${missing[0]}`)?.focus();
    return missing.length === 0;
  }

  function go(nextIndex: number, skip: boolean) {
    if (nextIndex > index && required && !skip && !validateStep()) return;
    if (skip && required) return;
    setInvalid([]);
    setIndex(Math.max(0, Math.min(steps.length - 1, nextIndex)));
  }

  function clearRecording(key: string) {
    setRecordings((current) => {
      const existing = current[key];
      if (existing) URL.revokeObjectURL(existing.url);
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  async function startRecording(question: SurveyQuestion) {
    setFileNote("");
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setFileNote(chromeText("unsupported", lang));
      return;
    }
    if (recordingKey) {
      stopRecording();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickRecorderMime();
      const options: MediaRecorderOptions = { audioBitsPerSecond: 24_000 };
      if (mimeType) options.mimeType = mimeType;
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, options);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type = recorder.mimeType || mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        stopTimer();
        setRecordingKey(null);
        setElapsedMs(0);
        if (!blob.size) return;
        const url = URL.createObjectURL(blob);
        setRecordings((current) => {
          const previous = current[question.key];
          if (previous) URL.revokeObjectURL(previous.url);
          return { ...current, [question.key]: { blob, url, contentType: type } };
        });
        setFileNote(chromeText("saved", lang));
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      setRecordingKey(question.key);
      startedAtRef.current = Date.now();
      setElapsedMs(0);
      timerRef.current = window.setInterval(() => {
        const elapsed = Date.now() - startedAtRef.current;
        setElapsedMs(elapsed);
        if (elapsed >= MAX_RECORD_MS) {
          setFileNote(chromeText("tooLong", lang));
          stopRecording();
        }
      }, 250);
    } catch {
      setFileNote(chromeText("denied", lang));
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (recorder.state !== "inactive") recorder.stop();
  }

  function onFile(question: SurveyQuestion, file: File | undefined) {
    if (!file) return;
    if (question.accept === "image/*" && !file.type.startsWith("image/")) {
      setFileNote(chromeText("notImage", lang));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setFileNote(chromeText("fileTooLarge", lang));
      return;
    }
    setCreativeFiles((current) => ({ ...current, [question.key]: file }));
    setFileNote(file.name);
  }

  async function submit() {
    setConfirming(false);
    setStatus("form");
    setServerError("");
    setSending(true);

    const website = (document.getElementById(`${formId}-website`) as HTMLInputElement | null)?.value || "";
    const files: SurveyFile[] = [];
    try {
      for (const [key, recording] of Object.entries(recordings)) {
        const ext = recording.contentType.includes("mp4") || recording.contentType.includes("aac") ? "m4a" : recording.contentType.includes("ogg") ? "ogg" : "webm";
        files.push(await fileToPayload(`${key}__audio`, recording.blob, `audio-${key}.${ext}`, recording.contentType));
      }
      for (const [key, file] of Object.entries(creativeFiles)) {
        files.push(await fileToPayload(key, file, file.name, file.type || "application/octet-stream"));
      }
    } catch {
      setSending(false);
      setServerError(chromeText("fileTooLarge", lang));
      setStatus("error");
      return;
    }

    const total = files.reduce((sum, file) => sum + file.byteLength, 0);
    if (total > MAX_ATTACHMENT_BYTES) {
      setSending(false);
      setServerError(chromeText("attachmentsTooLarge", lang));
      setStatus("error");
      return;
    }

    try {
      const response = await fetch("/api/stories/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers,
          files,
          website,
          startedAt,
          language: lang,
          idempotencyKey,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (response.ok) {
        setStatus("success");
        setSending(false);
        return;
      }
      setServerError(body.error || chromeText("emailFailed", lang));
      setStatus("error");
    } catch {
      setServerError(chromeText("emailFailed", lang));
      setStatus("error");
    }
    setSending(false);
  }

  if (status === "success") {
    return (
      <div className="formSuccess" role="status">
        <h3>{surveyText(survey.thankYouTitle, lang) || chromeText("thankYou", lang)}</h3>
        <p>{surveyText(survey.thankYouBody, lang) || chromeText("received", lang)}</p>
        <p>{surveyText(survey.thankYouNote, lang) || chromeText("reviewed", lang)}</p>
      </div>
    );
  }

  return (
    <form className="surveyForm" onSubmit={(event) => event.preventDefault()} noValidate>
      <div className="surveyProgressRow">
        <div className="surveySegments" aria-hidden="true">
          {steps.map((_, stepIndex) => (
            <span key={stepIndex} className={stepIndex < index ? "done" : stepIndex === index ? "active" : ""} />
          ))}
        </div>
        <p className="surveyProgress" aria-live="polite">
          {index + 1} {chromeText("of", lang)} {steps.length}
        </p>
      </div>
      {invalid.length > 0 ? (
        <p className="surveyHint" role="alert">
          {chromeText("requiredHint", lang)}
        </p>
      ) : null}
      {status === "error" ? (
        <p className="surveyHint" role="alert">
          {serverError}
        </p>
      ) : null}
      <div className="visuallyHidden" aria-hidden="true">
        <label htmlFor={`${formId}-website`}>Website</label>
        <input id={`${formId}-website`} name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {basic ? <h2 className="surveyStepTitle">{chromeText("basicTitle", lang)}</h2> : null}
      <div className={basic ? "surveyBasic" : "surveyPromptStep"}>
        {step.map((question) => (
          <QuestionField
            key={question.key}
            formId={formId}
            question={question}
            lang={lang}
            value={value(question)}
            invalid={invalid.includes(question.key)}
            basic={basic}
            onChange={update}
            onFile={onFile}
            recording={recordingKey === question.key}
            elapsedMs={recordingKey === question.key ? elapsedMs : 0}
            saved={recordings[question.key]}
            onRecord={() => (recordingKey === question.key ? stopRecording() : startRecording(question))}
            onDeleteRecording={() => clearRecording(question.key)}
          />
        ))}
      </div>
      {fileNote ? (
        <p className="surveyFileNote" role="status">
          {fileNote}
        </p>
      ) : null}
      {last ? <p className="surveySubmitNote">{surveyText(survey.submitNote, lang)}</p> : null}
      <div className="surveyActions">
        {index > 0 ? (
          <button type="button" className="surveyBack" onClick={() => go(index - 1, false)}>
            {chromeText("back", lang)}
          </button>
        ) : (
          <span />
        )}
        {!last && !required ? (
          <button type="button" className="surveySkip" onClick={() => go(index + 1, true)}>
            {chromeText("skip", lang)}
          </button>
        ) : null}
        {!last ? (
          <button type="button" className="surveyNext" onClick={() => go(index + 1, false)}>
            {chromeText("next", lang)}
          </button>
        ) : null}
        {last ? (
          <button type="button" className="surveyNext" disabled={sending} onClick={() => setConfirming(true)}>
            {sending ? chromeText("sending", lang) : chromeText("submit", lang)}
          </button>
        ) : null}
      </div>
      {confirming ? (
        <div className="surveyDialog" role="dialog" aria-modal="true" aria-labelledby={`${formId}-confirm`}>
          <h3 id={`${formId}-confirm`}>{surveyText(survey.confirmationTitle, lang)}</h3>
          <p>{surveyText(survey.confirmationBody, lang)}</p>
          <div className="surveyActions">
            <button type="button" className="surveySkip" disabled={sending} onClick={() => setConfirming(false)}>
              {chromeText("cancel", lang)}
            </button>
            <button type="button" className="surveyNext" disabled={sending} onClick={submit}>
              {sending ? chromeText("sending", lang) : chromeText("confirm", lang)}
            </button>
          </div>
        </div>
      ) : null}
    </form>
  );
}

function basicSpan(key: string) {
  if (["age", "gender", "race-ethnicity", "years-us", "years-city", "education"].includes(key)) return "surveySpan3";
  if (["country", "language-spoken"].includes(key)) return "surveySpan2";
  return "surveySpan6";
}

function QuestionField({
  formId,
  question,
  lang,
  value,
  invalid,
  basic,
  onChange,
  onFile,
  recording,
  elapsedMs,
  saved,
  onRecord,
  onDeleteRecording,
}: {
  formId: string;
  question: SurveyQuestion;
  lang: SurveyLanguage;
  value: string;
  invalid: boolean;
  basic: boolean;
  onChange: (key: string, value: string) => void;
  onFile: (question: SurveyQuestion, file: File | undefined) => void;
  recording: boolean;
  elapsedMs: number;
  saved?: Recording;
  onRecord: () => void;
  onDeleteRecording: () => void;
}) {
  const id = `${formId}-${question.key}`;
  const label = surveyText(question.label, lang);
  const description = surveyText(question.description, lang);
  const placeholder = surveyText(question.placeholder, lang) || (question.type === "textarea" ? chromeText("answerPlaceholder", lang) : "");
  const span = basic ? basicSpan(question.key) : "";
  if (question.type === "section") return <h2 className="surveyStepTitle">{label}</h2>;
  if (question.type === "radio") {
    return (
      <fieldset id={id} className={`surveyChoice ${span}${question.key === "voted" ? " surveyDivider" : ""}${invalid ? " surveyInvalid" : ""}`}>
        <legend>{label}</legend>
        {description ? <p>{description}</p> : null}
        <div className="surveyChoiceRow">
          {question.options?.map((option) => (
            <label key={option.value} className={value === option.value ? "isSelected" : ""}>
              <input
                type="radio"
                name={question.key}
                value={option.value}
                checked={value === option.value}
                required={question.required}
                onChange={() => onChange(question.key, option.value)}
              />
              {surveyText(option.label, lang)}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <div className={`surveyField ${span}`}>
      {question.type === "file" ? null : basic ? <label htmlFor={id}>{label}</label> : <h2 className="surveyStepTitle" id={`${id}-label`}>{label}</h2>}
      {description ? <p id={`${id}-hint`} className={basic ? undefined : "surveyPromptSub"}>{description}</p> : null}
      {question.type === "textarea" ? (
        <textarea
          id={id}
          name={question.key}
          value={value}
          placeholder={placeholder}
          required={question.required}
          aria-invalid={invalid}
          aria-labelledby={basic ? undefined : `${id}-label`}
          aria-describedby={description ? `${id}-hint` : undefined}
          onChange={(event) => onChange(question.key, event.target.value)}
        />
      ) : null}
      {question.type === "select" ? (
        <select id={id} name={question.key} value={value} required={question.required} aria-invalid={invalid} onChange={(event) => onChange(question.key, event.target.value)}>
          <option value="">{placeholder}</option>
          {question.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {surveyText(option.label, lang)}
            </option>
          ))}
        </select>
      ) : null}
      {question.type === "file" ? (
        <label className="surveyUpload" htmlFor={id}>
          <input id={id} className="visuallyHidden" name={question.key} type="file" accept={question.accept || undefined} onChange={(event) => onFile(question, event.target.files?.[0])} />
          {label}
        </label>
      ) : null}
      {question.type === "text" || question.type === "email" ? (
        <input
          id={id}
          name={question.key}
          type={question.type}
          value={value}
          placeholder={placeholder}
          required={question.required}
          aria-invalid={invalid}
          autoComplete={question.type === "email" ? "email" : "off"}
          onChange={(event) => onChange(question.key, event.target.value)}
        />
      ) : null}
      {allowsAudio(question) ? (
        <div className="surveyRecorder">
          <p className="surveyOr">{chromeText("or", lang)}</p>
          <button type="button" className={`surveyRecord${recording ? " isRecording" : ""}`} onClick={onRecord}>
            {recording ? (
              <>
                <span className="surveyRecordDot" aria-hidden="true" />
                {chromeText("stopRecord", lang)} · {formatClock(elapsedMs)}
              </>
            ) : (
              chromeText(saved ? "reRecord" : "record", lang)
            )}
          </button>
          {recording ? <p className="surveyRecordingStatus">{chromeText("listening", lang)}</p> : null}
          {saved ? (
            <div className="surveyAudioPreview">
              <audio controls src={saved.url} preload="metadata" />
              <button type="button" className="surveyDeleteAudio" onClick={onDeleteRecording}>
                {chromeText("deleteRecording", lang)}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
