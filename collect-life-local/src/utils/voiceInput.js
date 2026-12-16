import { getFirstSarvamKey, transcribeAudioWithSarvam } from '../services/llmRouter.js';

/**
 * Unified voice capture helper for collect-life Voice Agent.
 * Uses MediaRecorder -> Sarvam Saaras v4 STT (/api/sarvam/stt) when available,
 * gracefully falling back to the browser Web Speech API (SpeechRecognition).
 */
export function startVoiceCapture({
  languageCode = 'en-IN',
  mode = 'codemix',
  sarvamEnvStatus = null,
  llmConfig = null,
  onTranscript,
  onStatusChange,
  onError,
}) {
  let stopped = false;
  let mediaRecorder = null;
  let stream = null;
  let recognition = null;
  let chunks = [];

  const canTrySarvamStt =
    Boolean(sarvamEnvStatus?.proxyAvailable && sarvamEnvStatus?.envKeysCount > 0) ||
    Boolean(sarvamEnvStatus?.proxyAvailable && getFirstSarvamKey(llmConfig, 'voice'));

  function cleanupMedia() {
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      stream = null;
    }
  }

  function startBrowserRecognition() {
    const SpeechRec =
      typeof window !== 'undefined'
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;
    if (!SpeechRec) {
      onError?.('Microphone speech recognition is not supported in this browser.');
      onStatusChange?.('idle');
      return;
    }

    try {
      recognition = new SpeechRec();
      recognition.lang = languageCode || 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      onStatusChange?.('listening-browser');

      recognition.onresult = (event) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim() || '';
        onStatusChange?.('idle');
        if (transcript) {
          onTranscript?.(transcript, 'browser-speech');
        }
      };
      recognition.onerror = (event) => {
        onStatusChange?.('idle');
        if (event?.error && event.error !== 'no-speech' && event.error !== 'aborted') {
          onError?.(`Voice input error: ${event.error}`);
        }
      };
      recognition.onend = () => {
        if (!stopped) onStatusChange?.('idle');
      };
      recognition.start();
    } catch (err) {
      onStatusChange?.('idle');
      onError?.(err?.message || 'Could not start voice recognition.');
    }
  }

  async function startSarvamRecording() {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startBrowserRecognition();
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      mediaRecorder = chosenType
        ? new MediaRecorder(stream, { mimeType: chosenType })
        : new MediaRecorder(stream);

      chunks = [];
      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      mediaRecorder.onstop = async () => {
        cleanupMedia();
        if (chunks.length === 0) {
          onStatusChange?.('idle');
          return;
        }
        onStatusChange?.('transcribing');
        try {
          const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
          const res = await transcribeAudioWithSarvam({
            audioBlob: blob,
            model: 'saaras:v4',
            mode,
            languageCode: '',
            configOverride: llmConfig,
          });
          onStatusChange?.('idle');
          if (res.transcript) {
            onTranscript?.(res.transcript, res.model || 'saaras:v4');
          } else {
            onError?.('Could not hear speech clearly. Please try again.');
          }
        } catch (err) {
          onStatusChange?.('idle');
          onError?.(err?.message || 'Sarvam Saaras transcription failed.');
        }
      };

      mediaRecorder.start();
      onStatusChange?.('listening-sarvam');
    } catch (err) {
      cleanupMedia();
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        onStatusChange?.('idle');
        onError?.('Microphone permission denied. Allow mic access or type your request.');
        return;
      }
      startBrowserRecognition();
    }
  }

  if (canTrySarvamStt) {
    startSarvamRecording();
  } else {
    startBrowserRecognition();
  }

  return {
    stop() {
      stopped = true;
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        try {
          mediaRecorder.stop();
        } catch {
          cleanupMedia();
          onStatusChange?.('idle');
        }
        return;
      }
      cleanupMedia();
      if (recognition) {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
        recognition = null;
      }
      onStatusChange?.('idle');
    },
  };
}
