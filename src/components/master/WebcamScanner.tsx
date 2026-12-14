import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";

interface WebcamScannerProps {
  paused: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onScanWire: (raw: string) => void;
}

const SCAN_COOLDOWN_MS = 2500;
const FRAME_INTERVAL_MS = 85;

export function WebcamScanner({
  paused,
  muted,
  onToggleMute,
  onScanWire,
}: WebcamScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastScanRef = useRef<{ raw: string; at: number }>({ raw: "", at: 0 });
  const onScanRef = useRef(onScanWire);
  onScanRef.current = onScanWire;

  const [cameraActive, setCameraActive] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function startStream() {
      if (!cameraActive) {
        stopCurrentStream();
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Camera API unavailable in this browser. Use Manual QR Paste below.",
        );
        return;
      }

      try {
        setCameraError(null);
        stopCurrentStream();

        const constraints: MediaStreamConstraints = {
          video: selectedDeviceId
            ? { deviceId: { exact: selectedDeviceId } }
            : { facingMode: "environment" },
          audio: false,
        };

        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (navigator.mediaDevices.enumerateDevices) {
          const all = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) {
            setDevices(all.filter((d) => d.kind === "videoinput"));
          }
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : "Could not access webcam.";
          setCameraError(
            `Webcam unavailable (${message}). Allow camera permission or use Manual QR Paste below.`,
          );
        }
      }
    }

    function stopCurrentStream() {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    }

    void startStream();

    return () => {
      cancelled = true;
      stopCurrentStream();
    };
  }, [cameraActive, selectedDeviceId]);

  useEffect(() => {
    if (!cameraActive || paused || cameraError) return;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) return;

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const code = jsQR(imageData.data, width, height, {
        inversionAttempts: "dontInvert",
      });

      if (code?.data) {
        const now = Date.now();
        const isCooldownActive =
          code.data === lastScanRef.current.raw &&
          now - lastScanRef.current.at < SCAN_COOLDOWN_MS;
        if (!isCooldownActive) {
          lastScanRef.current = { raw: code.data, at: now };
          onScanRef.current(code.data);
        }
      }
    }, FRAME_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [cameraActive, paused, cameraError]);

  return (
    <div className="panel-card">
      <div className="field-card__header">
        <span className="field-label" style={{ marginBottom: 0 }}>
          Live Webcam QR Scanner
        </span>
        <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
          {paused ? "Paused (Conflict)" : cameraActive ? "Scanning" : "Paused"}
        </span>
      </div>

      <div className="scanner-viewport">
        {cameraError ? (
          <p style={{ padding: 16, textAlign: "center", color: "var(--text-secondary)" }}>
            {cameraError}
          </p>
        ) : (
          <>
            <video ref={videoRef} className="scanner-video" muted playsInline />
            <div className="scanner-reticle" aria-hidden="true" />
          </>
        )}
        <canvas ref={canvasRef} style={{ display: "none" }} />
      </div>

      <div className="scanner-controls">
        <button
          type="button"
          className="btn btn--secondary"
          onClick={() => setCameraActive((prev) => !prev)}
        >
          {cameraActive ? "Pause Camera" : "Start Camera"}
        </button>

        <button type="button" className="btn btn--secondary" onClick={onToggleMute}>
          {muted ? "Beep: Muted" : "Beep: On"}
        </button>

        {devices.length > 1 && (
          <select
            aria-label="Select webcam"
            className="select-input"
            style={{ flex: 1, minHeight: 48 }}
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
          >
            <option value="">Default Camera</option>
            {devices.map((dev, idx) => (
              <option key={dev.deviceId} value={dev.deviceId}>
                {dev.label || `Camera ${idx + 1}`}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}
