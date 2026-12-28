import React, { useEffect, useRef, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { toast } from "../../utils/toast";
import { Layout } from "../../components/layout/Layout";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import {
  AsyncButton,
  ButtonSpinner,
  MetricSkeleton,
  Skeleton,
  SkeletonLines,
} from "../../components/ui/Skeleton";
import "./gate-scanner.css";

function TerminalIcon({ path }) {
  return (
    <svg
      aria-hidden="true"
      width="1.3em"
      height="1.3em"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

const cameraName = (label) =>
  label && !/[\\/]/.test(label)
    ? label.replace(/\s*\([\da-f]{4}:[\da-f]{4}\)$/i, "")
    : "Gate camera";
const time = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});
const clock = (date) => time.format(new Date(date));

export function GateScannerPage() {
  const { user } = useAuth();
  const [devices, setDevices] = useState([]);
  const [hasTorch, setHasTorch] = useState(false);
  const [loading, setLoading] = useState(true);

  const [statusPending, setStatusPending] = useState(false);
  const loadingGate = loading || statusPending;
  const [events, setEvents] = useState([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [statusData, setStatusData] = useState({
    checkedInCount: 0,
    totalTickets: 0,
    recentScans: [],
  });
  const [lastResult, setLastResult] = useState(null);
  const [manualCode, setManualCode] = useState("");
  const [torchOn, setTorchOn] = useState(false);
  const feedRef = useRef(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const sync = () =>
      setExpanded(document.fullscreenElement === feedRef.current);
    const escape = (e) => {
      if (e.key === "Escape" && !document.fullscreenElement) setExpanded(false);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  async function expandFeed() {
    const feed = feedRef.current;
    try {
      await feed.requestFullscreen();
    } catch {
      // Use the browser viewport on phones without element fullscreen support.
      if (feedRef.current === feed) setExpanded(true);
    }
  }
  const [facingMode, setFacingMode] = useState("environment");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [verifying, setVerifying] = useState(false);

  const decoder = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const mountedRef = useRef(true);
  const lastScannedRef = useRef({ payload: "", time: 0 });
  const selectedEventRef = useRef("");

  const isAuthorized = user && (user.role === "staff" || user.role === "admin");

  const selectEvent = (id) => {
    setStatusPending(true);
    selectedEventRef.current = id;
    setSelectedEventId(id);
    setManualCode("");
    setStatusData({ checkedInCount: 0, totalTickets: 0, recentScans: [] });
    setLastResult(null);
    lastScannedRef.current = { payload: "", time: 0 };
  };

  useEffect(() => {
    let cancelled = false;
    async function loadEvents() {
      if (!isAuthorized) return;
      const data = await apiFetch("/api/scanner/events");
      if (cancelled) return;
      const available = data.events || [];
      setEvents(available);
      if (available.length >= 1) selectEvent(available[0]._id);
    }
    loadEvents()
      .catch((err) => {
        if (!cancelled) toast.error(err.message, { toastId: "scanner-events" });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthorized]);

  const loadStatus = useCallback(async () => {
    if (!isAuthorized || !selectedEventId) return;
    try {
      const data = await apiFetch(
        `/api/scanner/status?eventId=${selectedEventId}`,
      );
      if (selectedEventRef.current === selectedEventId) setStatusData(data);
    } finally {
      if (selectedEventRef.current === selectedEventId) setStatusPending(false);
    }
  }, [isAuthorized, selectedEventId]);

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden)
        loadStatus().catch((err) =>
          toast.error(err.message, { toastId: "scanner-status" }),
        );
    };
    refresh();
    const timer = setInterval(refresh, 10000);
    return () => clearInterval(timer);
  }, [loadStatus]);

  const verifyTicket = useCallback(
    async (rawInput) => {
      if (
        !selectedEventId ||
        selectedEventRef.current !== selectedEventId ||
        !rawInput?.trim() ||
        verifying
      )
        return;
      setVerifying(true);
      try {
        const res = await apiFetch("/api/scanner/verify", {
          method: "POST",
          body: JSON.stringify({
            eventId: selectedEventId,
            input: rawInput.trim(),
          }),
        });
        if (selectedEventRef.current !== selectedEventId) return;
        setLastResult(res);
        await loadStatus();
      } catch (err) {
        if (document.fullscreenElement) await document.exitFullscreen();
        setExpanded(false);
        toast.error(err.message || "Scan unavailable.");
      } finally {
        setVerifying(false);
      }
    },
    [selectedEventId, verifying, loadStatus],
  );

  useEffect(() => {
    mountedRef.current = true;
    import("jsqr")
      .then((mod) => {
        decoder.current = mod.default;
      })
      .catch(() => {});
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setHasTorch(false);
    setCameraActive(false);
    setCameraStarting(false);

    setTorchOn(false);
  }, []);

  const startCamera = async (overrideFacing) => {
    if (cameraStarting) return;
    const targetFacing = overrideFacing || facingMode;
    if (cameraActive) stopCamera();
    setCameraStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new DOMException(
          "Camera API unavailable",
          window.isSecureContext ? "NotSupportedError" : "SecurityError",
        );
      }
      if (!decoder.current) decoder.current = (await import("jsqr")).default;
      const video = videoRef.current;
      if (!mountedRef.current || !video) return;

      const tryCamera = async (constraints) => {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: constraints,
          audio: false,
        });
        let timer;
        try {
          if (videoRef.current !== video)
            throw new DOMException("Scanner closed", "AbortError");
          streamRef.current = stream;
          video.srcObject = stream;
          await Promise.race([
            video.play(),
            new Promise((_, reject) => {
              timer = window.setTimeout(
                () =>
                  reject(new DOMException("Preview timed out", "TimeoutError")),
                8000,
              );
            }),
          ]);
          if (
            !video.videoWidth ||
            stream.getVideoTracks()[0]?.readyState !== "live"
          ) {
            throw new DOMException(
              "Camera returned no video",
              "NotReadableError",
            );
          }
        } catch (error) {
          stream.getTracks().forEach((track) => track.stop());
          if (video.srcObject === stream) video.srcObject = null;
          if (streamRef.current === stream) streamRef.current = null;
          throw error;
        } finally {
          window.clearTimeout(timer);
        }
      };

      try {
        await tryCamera(
          ["environment", "user"].includes(targetFacing)
            ? { facingMode: { ideal: targetFacing } }
            : { deviceId: { exact: targetFacing } },
        );
      } catch (firstError) {
        const cannotRetry = (error) =>
          videoRef.current !== video ||
          [
            "NotAllowedError",
            "PermissionDeniedError",
            "SecurityError",
          ].includes(error.name);
        if (cannotRetry(firstError)) throw firstError;
        const devices = await navigator.mediaDevices.enumerateDevices();
        let lastError = firstError;
        for (const device of devices.filter(
          (d) => d.kind === "videoinput" && d.deviceId,
        )) {
          try {
            await tryCamera({ deviceId: { exact: device.deviceId } });
            break;
          } catch (error) {
            if (cannotRetry(error)) throw error;
            lastError = error;
          }
        }
        if (!streamRef.current) throw lastError;
      }

      if (videoRef.current !== video) return;
      const track = streamRef.current.getVideoTracks()[0];
      setHasTorch(Boolean(track.getCapabilities?.().torch));
      setFacingMode(track.getSettings().deviceId || targetFacing);
      navigator.mediaDevices
        .enumerateDevices()
        .then((list) =>
          setDevices(list.filter((d) => d.kind === "videoinput" && d.deviceId)),
        )
        .catch(() => {});
      track.onended = stopCamera;
      setCameraActive(true);
    } catch (err) {
      if (!mountedRef.current) return;
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        toast.error(
          "Camera permission blocked. Allow camera access and retry.",
        );
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        toast.error(
          "Camera could not deliver video. Close other camera apps and retry.",
        );
      } else if (name === "TimeoutError") {
        toast.error("Camera preview timed out. Check your webcam and retry.");
      } else if (name === "SecurityError") {
        toast.error("Camera requires HTTPS or localhost.");
      } else {
        toast.error("No working camera detected. Use manual pass code below.");
      }
      setCameraActive(false);
    } finally {
      if (mountedRef.current) setCameraStarting(false);
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    let rafId = null;
    let previousFrame = 0;
    const scanFrame = (timestamp) => {
      if (verifying || timestamp - previousFrame < 100) {
        rafId = requestAnimationFrame(scanFrame);
        return;
      }
      previousFrame = timestamp;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (
        video &&
        canvas &&
        decoder.current &&
        video.readyState >= video.HAVE_CURRENT_DATA &&
        video.videoWidth > 0
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = decoder.current(
          imageData.data,
          imageData.width,
          imageData.height,
        );
        if (
          code?.data &&
          selectedEventId &&
          selectedEventRef.current === selectedEventId
        ) {
          const now = Date.now();
          if (code.data !== lastScannedRef.current.payload) {
            lastScannedRef.current.payload = code.data;
            verifyTicket(code.data);
          }
          lastScannedRef.current.time = now;
        } else if (Date.now() - lastScannedRef.current.time > 900)
          lastScannedRef.current.payload = "";
      }
      rafId = requestAnimationFrame(scanFrame);
    };
    rafId = requestAnimationFrame(scanFrame);
    return () => cancelAnimationFrame(rafId);
  }, [cameraActive, selectedEventId, verifyTicket]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hasTorch) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
      if (track.readyState === "live")
        setTorchOn(track.getSettings().torch ?? !torchOn);
    } catch {
      toast.error("This camera could not change the flashlight.");
    }
  };

  const switchCamera = () => {
    const next = devices.length
      ? devices[
          (devices.findIndex((d) => d.deviceId === facingMode) + 1) %
            devices.length
        ].deviceId
      : facingMode === "environment"
        ? "user"
        : "environment";
    setFacingMode(next);
    if (cameraActive) startCamera(next);
  };

  const selectedEvent = events.find((e) => e._id === selectedEventId);
  const recentScans = statusData.recentScans || [];
  const gate = selectedEvent?.gate || "Gate";

  const resultLabel = (result) => {
    if (result === "VALID") return "Approved";
    if (result === "WRONG_EVENT") return "Wrong Event";
    if (result === "ALREADY_USED") return "Duplicate";
    return "Invalid";
  };

  const verdictText = (result) => {
    if (result === "VALID") return "Pass Valid · Entry Approved";
    if (result === "WRONG_EVENT") return "Wrong Event · Check Gate";
    if (result === "ALREADY_USED") return "Duplicate Pass · Already Checked In";
    return "Invalid Pass · Entry Denied";
  };

  return (
    <Layout
      pageLoading={loading && isAuthorized}
      className="operations scanner-page"
      headerBadge="Gate crew"
      showPageHeading={false}
    >
      <main className="scanner-main">
        {!isAuthorized ? (
          <section
            className="scanner-card"
            style={{
              maxWidth: 520,
              margin: "40px auto",
              textAlign: "center",
              justifyItems: "center",
            }}
          >
            <h1 style={{ margin: 0, fontSize: 22 }}>
              Gate staff sign-in required
            </h1>
            <p style={{ margin: 0, color: "var(--muted)" }}>
              Only authorized gatekeepers or admins can verify student QR
              passes.
            </p>
            <Link to="/login" className="pe-primary" style={{ marginTop: 6 }}>
              Go to login
            </Link>
          </section>
        ) : (
          <>
            {/* Header + 3 Mini KPIs */}
            <header className="scanner-head gate-heading">
              <div className="scanner-head-left">
                <div className="scanner-title-row">
                  <h1>
                    Live QR <span>Scanner</span>
                  </h1>
                  {loading ? (
                    <Skeleton width={128} height={24} variant="pill" />
                  ) : (
                    <span
                      className="scanner-live-chip"
                      data-live={cameraActive}
                    >
                      {selectedEvent?.gate || "No Gate Selected"} ·{" "}
                      {cameraActive ? "Live Gate Mode" : "Standby"}
                    </span>
                  )}
                </div>
                <p>
                  Scan student QR passes in real time, verify campus IDs, and
                  monitor gate entry flow.
                </p>
              </div>
              <div
                className="scanner-kpis"
                aria-label="Gate metrics"
                aria-busy={loadingGate}
              >
                <div className="scanner-kpi" data-tone="green">
                  <strong>
                    {loadingGate ? (
                      <MetricSkeleton />
                    ) : (
                      statusData.checkedInCount
                    )}
                  </strong>
                  <small>Checked In</small>
                </div>
                <div className="scanner-kpi">
                  <strong>
                    {loadingGate ? (
                      <MetricSkeleton />
                    ) : (
                      (statusData.scansPerMinute ?? 0)
                    )}
                  </strong>
                  <small>Scans/Min</small>
                </div>
                <div className="scanner-kpi" data-tone="red">
                  <strong>
                    {loadingGate ? (
                      <MetricSkeleton />
                    ) : (
                      (statusData.rejectedCount ?? 0)
                    )}
                  </strong>
                  <small>Rejected Pass</small>
                </div>
              </div>
            </header>

            <div className="scanner-grid">
              {/* Left: Camera Feed + Manual Entry */}
              <section
                className="scanner-card"
                aria-label="Live camera scanner"
              >
                <div className="scanner-card-head">
                  <h2>
                    <svg
                      viewBox="0 0 24 24"
                      width="18"
                      height="18"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                      <circle cx="12" cy="13" r="3" />
                    </svg>
                    Camera feed
                  </h2>
                  {loading ? (
                    <Skeleton width="52%" height={36} />
                  ) : (
                    <FestivalSelect
                      className="scanner-event"
                      title={
                        selectedEvent &&
                        [selectedEvent.title, selectedEvent.venue].join(" · ")
                      }
                      aria-label="Assigned event"
                      placeholder="No assigned events"
                      disabled={!events.length || verifying}
                      value={selectedEventId || undefined}
                      onValueChange={selectEvent}
                    >
                      {events.map((ev) => (
                        <FestivalOption value={ev._id} key={ev._id}>
                          {ev.gate} · {ev.title} · {ev.venue}
                        </FestivalOption>
                      ))}
                    </FestivalSelect>
                  )}
                </div>

                <div
                  ref={feedRef}
                  className="scanner-feed"
                  data-active={cameraActive}
                >
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    style={{
                      opacity: cameraActive ? 1 : 0,
                      pointerEvents: cameraActive ? "auto" : "none",
                    }}
                  />
                  <canvas ref={canvasRef} style={{ display: "none" }} />
                  <span className="scanner-feed-label">
                    Align student QR pass inside the box
                  </span>

                  {cameraActive && (
                    <div className="scanner-reticle" aria-hidden="true">
                      <span className="scanner-laser" />
                    </div>
                  )}

                  {cameraActive && lastResult && (
                    <div
                      key={lastResult.log._id}
                      className="scanner-feedback"
                      data-approved={lastResult.result === "VALID"}
                    >
                      {resultLabel(lastResult.result)} ·{" "}
                      {lastResult.holderName || lastResult.ticketCode}
                    </div>
                  )}
                  {!cameraActive && (
                    <div className="scanner-standby">
                      <div className="scanner-qr-stage" aria-hidden="true">
                        <span className="scanner-qr-corner scanner-qr-corner--tl" />
                        <span className="scanner-qr-corner scanner-qr-corner--tr" />
                        <span className="scanner-qr-corner scanner-qr-corner--bl" />
                        <span className="scanner-qr-corner scanner-qr-corner--br" />
                        <svg
                          className="scanner-standby-qr"
                          viewBox="0 0 120 120"
                          width="96"
                          height="96"
                          fill="currentColor"
                          aria-hidden="true"
                        >
                          <rect
                            x="8"
                            y="8"
                            width="32"
                            height="32"
                            rx="4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="7"
                          />
                          <rect x="18" y="18" width="12" height="12" rx="2" />
                          <rect
                            x="80"
                            y="8"
                            width="32"
                            height="32"
                            rx="4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="7"
                          />
                          <rect x="90" y="18" width="12" height="12" rx="2" />
                          <rect
                            x="8"
                            y="80"
                            width="32"
                            height="32"
                            rx="4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="7"
                          />
                          <rect x="18" y="90" width="12" height="12" rx="2" />
                          <rect x="52" y="12" width="8" height="8" rx="1.5" />
                          <rect x="64" y="12" width="8" height="8" rx="1.5" />
                          <rect x="52" y="26" width="8" height="8" rx="1.5" />
                          <rect x="64" y="34" width="8" height="8" rx="1.5" />
                          <rect x="12" y="52" width="8" height="8" rx="1.5" />
                          <rect x="26" y="52" width="8" height="8" rx="1.5" />
                          <rect x="38" y="52" width="8" height="8" rx="1.5" />
                          <rect x="52" y="52" width="16" height="16" rx="2.5" />
                          <rect x="74" y="52" width="8" height="8" rx="1.5" />
                          <rect x="90" y="52" width="8" height="8" rx="1.5" />
                          <rect x="102" y="52" width="8" height="8" rx="1.5" />
                          <rect x="18" y="64" width="8" height="8" rx="1.5" />
                          <rect x="52" y="76" width="8" height="8" rx="1.5" />
                          <rect x="68" y="76" width="16" height="8" rx="1.5" />
                          <rect x="92" y="76" width="18" height="8" rx="1.5" />
                          <rect x="52" y="92" width="8" height="18" rx="1.5" />
                          <rect x="68" y="92" width="10" height="10" rx="1.5" />
                          <rect x="84" y="92" width="12" height="18" rx="1.5" />
                          <rect x="102" y="98" width="8" height="12" rx="1.5" />
                        </svg>
                        <span className="scanner-stage-laser" />
                      </div>
                    </div>
                  )}
                </div>

                <form
                  className="scanner-manual"
                  onSubmit={(e) => {
                    e.preventDefault();
                    verifyTicket(manualCode);
                    setManualCode("");
                  }}
                >
                  <input
                    id="d-manual-code"
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    aria-label="Pass code"
                    placeholder="Enter Pass Code (e.g. PE-8942-WC)"
                  />
                  <button
                    type="submit"
                    disabled={
                      verifying || !selectedEventId || !manualCode.trim()
                    }
                    className="pe-primary"
                  >
                    {verifying ? (
                      <>
                        <ButtonSpinner size={13} /> Checking…
                      </>
                    ) : (
                      "Verify & Check In"
                    )}
                  </button>
                </form>

                <div className="scanner-tools">
                  <div
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      type="button"
                      disabled={cameraStarting || !selectedEventId}
                      onClick={cameraActive ? stopCamera : () => startCamera()}
                      className="pe-primary scanner-start-btn"
                    >
                      {cameraStarting ? (
                        <>
                          <ButtonSpinner /> Starting…
                        </>
                      ) : cameraActive ? (
                        "Stop Camera"
                      ) : (
                        "Start Camera"
                      )}
                    </button>
                    <AsyncButton
                      type="button"
                      className="scanner-expand"
                      disabled={!hasTorch}
                      title={
                        hasTorch
                          ? "Toggle flashlight"
                          : "Flashlight unavailable on this camera"
                      }
                      aria-pressed={torchOn}
                      onClick={toggleTorch}
                      icon={
                        <svg
                          viewBox="0 0 24 24"
                          width="14"
                          height="14"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                        </svg>
                      }
                    >
                      {torchOn ? "Flash ON" : "Flash OFF"}
                    </AsyncButton>
                  </div>
                  <FestivalSelect
                    aria-label="Camera device"
                    className="scanner-device-select"
                    title={cameraName(
                      devices.find((d) => d.deviceId === facingMode)?.label,
                    )}
                    value={facingMode}
                    onValueChange={(next) => {
                      setFacingMode(next);
                      if (cameraActive) startCamera(next);
                    }}
                  >
                    {devices.length ? (
                      devices.map((d, i) => (
                        <FestivalOption key={d.deviceId} value={d.deviceId}>
                          {cameraName(d.label)}
                          {devices.length > 1 && " · " + (i + 1)}
                        </FestivalOption>
                      ))
                    ) : (
                      <>
                        <FestivalOption value="environment">
                          Rear camera
                        </FestivalOption>
                        <FestivalOption value="user">
                          Front camera
                        </FestivalOption>
                      </>
                    )}
                  </FestivalSelect>
                </div>
              </section>

              {/* Right: Last Scan Validation + Recent Entry Log */}
              <div className="scanner-right">
                <section
                  className="scanner-card"
                  aria-label="Last scan validation result"
                  aria-live="polite"
                >
                  <div className="scanner-card-head">
                    <h2>Last Scan Validation Result</h2>
                  </div>
                  {!lastResult ? (
                    <div className="scanner-result">
                      <div className="scanner-result-ready">
                        <svg
                          viewBox="0 0 24 24"
                          width="28"
                          height="28"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.9"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          style={{ color: "var(--action)", flexShrink: 0 }}
                        >
                          <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                          <rect x="7" y="7" width="10" height="10" rx="1" />
                        </svg>
                        <div>
                          <strong>
                            {loading ? (
                              <Skeleton width={110} height={20} />
                            ) : selectedEventId ? (
                              "Ready to Verify"
                            ) : (
                              "Select an Event"
                            )}
                          </strong>
                          <span>
                            Scan a student QR code or enter a pass code manually
                            to see validation details.
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div
                      className="scanner-result"
                      data-state={lastResult.result}
                    >
                      <div className="scanner-result-top">
                        <div className="scanner-result-status">
                          <span
                            className="scanner-result-icon"
                            aria-hidden="true"
                          >
                            {lastResult.result === "VALID" ? (
                              <svg
                                viewBox="0 0 24 24"
                                width="15"
                                height="15"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            ) : (
                              <svg
                                viewBox="0 0 24 24"
                                width="15"
                                height="15"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <line x1="12" y1="8" x2="12" y2="12.5" />
                                <line x1="12" y1="16.5" x2="12.01" y2="16.5" />
                              </svg>
                            )}
                          </span>
                          <div className="scanner-result-verdict">
                            <strong>{verdictText(lastResult.result)}</strong>
                            <span>
                              {resultLabel(lastResult.result)} · Entry{" "}
                              {lastResult.result === "VALID"
                                ? "Allowed"
                                : "Denied"}
                            </span>
                          </div>
                        </div>
                        {lastResult.ticketCode && (
                          <code className="scanner-result-code">
                            {lastResult.ticketCode}
                          </code>
                        )}
                      </div>

                      {lastResult.verified ? (
                        <div className="scanner-result-person">
                          <div className="scanner-result-identity">
                            <h3 className="scanner-result-name">
                              {lastResult.holderName}
                            </h3>
                            <span className="scanner-result-sub">
                              {[
                                lastResult.department,
                                lastResult.rollNumber &&
                                  `Roll ${lastResult.rollNumber}`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </div>
                          {lastResult.passType && (
                            <span className="scanner-result-type">
                              {lastResult.passType}
                            </span>
                          )}
                        </div>
                      ) : (
                        <p className="scanner-result-unverified-note">
                          Unverified pass details are hidden for security.
                        </p>
                      )}

                      <dl className="scanner-result-grid">
                        <div>
                          <dt>Gate</dt>
                          <dd>{lastResult.gate || selectedEvent?.gate || "—"}</dd>
                        </div>
                        <div>
                          <dt>Scan Time</dt>
                          <dd>
                            {lastResult.log?.scannedAt
                              ? `${clock(lastResult.log.scannedAt)} IST`
                              : "—"}
                          </dd>
                        </div>
                        <div>
                          <dt>Check-In</dt>
                          <dd>
                            {lastResult.verified
                              ? lastResult.checkInStatus || "—"
                              : "Denied"}
                          </dd>
                        </div>

                        {lastResult.verified && (
                          <>
                            <div>
                              <dt>Event</dt>
                              <dd>{lastResult.eventName || "—"}</dd>
                            </div>
                            <div>
                              <dt>Venue</dt>
                              <dd>{lastResult.venue || "—"}</dd>
                            </div>
                            <div>
                              <dt>Department</dt>
                              <dd>{lastResult.department || "—"}</dd>
                            </div>
                          </>
                        )}
                      </dl>

                      {(lastResult.groupTotal > 1 ||
                        (lastResult.result === "ALREADY_USED" &&
                          lastResult.previousCheckedInAt) ||
                        (lastResult.result !== "VALID" &&
                          lastResult.message)) && (
                        <div className="scanner-result-notes">
                          {lastResult.groupTotal > 1 && (
                            <span>
                              <b>Group entries left:</b>{" "}
                              {lastResult.groupRemaining} of{" "}
                              {lastResult.groupTotal}
                            </span>
                          )}
                          {lastResult.result === "ALREADY_USED" &&
                            lastResult.previousCheckedInAt && (
                              <span>
                                <b>Previous check-in:</b>{" "}
                                {clock(lastResult.previousCheckedInAt)} IST
                              </span>
                            )}
                          {lastResult.result !== "VALID" &&
                            lastResult.message && (
                              <span>
                                <b>Reason:</b> {lastResult.message}
                              </span>
                            )}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                <section className="scanner-card" aria-label="Recent entry log">
                  <div className="scanner-card-head">
                    <h2>
                      Recent Entry Log{" "}
                      {selectedEvent?.gate ? `(${selectedEvent.gate})` : ""}
                    </h2>
                    <Link
                      to="/scanner/history"
                      className="secondary-action scanner-view-all"
                    >
                      View All
                    </Link>
                  </div>
                  {loadingGate ? (
                    <SkeletonLines label="Loading recent scans…" height={44} />
                  ) : recentScans.length === 0 ? (
                    <div className="pe-empty-inline">
                      <div className="pe-empty-icon" aria-hidden="true">
                        <svg
                          viewBox="0 0 24 24"
                          width="28"
                          height="28"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" />
                          <rect x="7" y="7" width="4" height="4" rx="1" />
                          <rect x="13" y="7" width="4" height="4" rx="1" />
                          <rect x="7" y="13" width="4" height="4" rx="1" />
                          <rect x="13" y="13" width="4" height="4" rx="1" />
                        </svg>
                      </div>
                      <strong>No scans yet</strong>
                      <span>Verified tickets will appear here live.</span>
                    </div>
                  ) : (
                    <ul className="scanner-log">
                      {recentScans.slice(0, 3).map((scan) => (
                        <li key={scan._id}>
                          <div className="scanner-log-left">
                            <span
                              className="scanner-dot"
                              data-result={scan.result}
                              aria-hidden="true"
                            />
                            <div className="scanner-log-info">
                              <strong>
                                {scan.holderName}
                                {scan.rollNumber ? ` · ${scan.rollNumber}` : ""}
                              </strong>
                              <small>
                                <code>{scan.ticketCode}</code>
                                {scan.department && ` · ${scan.department}`}
                              </small>
                            </div>
                          </div>
                          <div className="scanner-log-right">
                            <span className="scanner-log-time">
                              {clock(scan.scannedAt)}
                            </span>
                            <span
                              className="scanner-log-badge"
                              data-result={scan.result}
                            >
                              <TerminalIcon
                                path={
                                  scan.result === "VALID"
                                    ? "M5 12l4 4L20 5"
                                    : "M12 3 2 21h20L12 3Zm0 6v5m0 3v.1"
                                }
                              />
                              {resultLabel(scan.result)}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </Layout>
  );
}
