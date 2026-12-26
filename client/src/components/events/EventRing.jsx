import React, { useCallback, useEffect, useRef, useState } from "react";
import "./EventRing.css";

const DURATION_MS = 650;

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
});

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

function formatStartsAt(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${dateFmt.format(date)} · ${timeFmt.format(date)} IST`;
}

function formatPrice(price) {
  if (!price || Number(price) <= 0) return "Register free";
  return `₹${Number(price).toLocaleString("en-IN")}`;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

// Wrap a delta into [-count/2, +count/2] so rotation always takes the shortest path.
function shortestDelta(from, to, count) {
  let diff = ((to - from) % count + count) % count;
  if (diff > count / 2) diff -= count;
  return diff;
}

export function EventRing({ events = [], onBook }) {
  const count = events.length;
  const stageRef = useRef(null);
  const rafRef = useRef(null);
  const currentRef = useRef(0);
  const dragRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startPhase: 0,
    moved: false,
    lastX: 0,
    lastTime: 0,
    velocity: 0,
  });

  // Single animated number representing the continuous ring index.
  const [phase, setPhase] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [size, setSize] = useState({ width: 640, height: 460 });

  // Measure container with ResizeObserver so the ellipse fits mobile & desktop.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        const w = rect.width;
        const h = w < 460 ? 336 : w < 640 ? 380 : 468;
        setSize({ width: w, height: h });
      }
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const rotateTo = useCallback(
    (targetIdx) => {
      if (count < 2) return;
      const normalizedTarget = ((targetIdx % count) + count) % count;
      setActiveIndex(normalizedTarget);

      if (rafRef.current) cancelAnimationFrame(rafRef.current);

      const start = currentRef.current;
      const delta = shortestDelta(start, normalizedTarget, count);
      if (Math.abs(delta) < 0.0001) {
        currentRef.current = normalizedTarget;
        setPhase(normalizedTarget);
        return;
      }

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        currentRef.current = normalizedTarget;
        setPhase(normalizedTarget);
        return;
      }

      const startTime = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - startTime) / DURATION_MS);
        const value = start + delta * easeOutCubic(progress);
        currentRef.current = value;
        setPhase(value);
        if (progress < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          currentRef.current = normalizedTarget;
          setPhase(normalizedTarget);
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [count],
  );

  // Auto-rotate endlessly across all screen sizes (never stops after a click/tap).
  // Resets the 4.5s countdown whenever the active card changes or while dragging.
  useEffect(() => {
    if (count < 2 || dragging) return;
    const motion = window.matchMedia?.("(prefers-reduced-motion: no-preference)");
    if (motion && !motion.matches) return;
    const timer = setInterval(() => {
      if (dragRef.current.active) return;
      rotateTo(Math.round(currentRef.current) + 1);
    }, 4500);
    return () => clearInterval(timer);
  }, [count, dragging, activeIndex, rotateTo]);

  // Clamp if the events list shrinks.
  useEffect(() => {
    if (count > 0 && activeIndex >= count) {
      currentRef.current = 0;
      setActiveIndex(0);
      setPhase(0);
    }
  }, [activeIndex, count]);

  if (!count) {
    return (
      <div className="event-ring">
        <div className="event-ring-empty">No upcoming events to display.</div>
      </div>
    );
  }

  // Responsive horizontal stacked coverflow sizing (never-ending loop, inline vertically).
  const winW = typeof window !== "undefined" ? window.innerWidth : 1280;
  const isTabletSide = winW >= 821 && winW <= 1023;
  const isCompact = !isTabletSide && size.width < 520;
  const cardWidth = Math.round(
    isTabletSide
      ? Math.min(312, Math.max(256, size.width * 0.72))
      : isCompact
        ? Math.min(286, Math.max(228, size.width * 0.7))
        : Math.min(340, Math.max(280, size.width * 0.54)),
  );
  // Desktop (>=1024) and mobile (<=820) stay 100% untouched; only 821–1023px tablet side-by-side gets balanced spacing.
  const stepX = isTabletSide
    ? Math.round(Math.max(54, Math.min(82, (size.width - cardWidth * 0.86) * 0.44)))
    : isCompact
      ? Math.max(54, Math.round(size.width / 2 - (cardWidth * 0.84) / 2 - 4))
      : Math.max(138, Math.min(cardWidth * 0.62, size.width * 0.29));

  const handlePointerDown = (e) => {
    if (count < 2 || !e.isPrimary || e.button !== 0) return;
    if (e.target.closest("button")) return;
    // Keep a tap on the pressed card even if it moves before pointerup.
    const target = e.target.closest(".event-ring-card") || e.currentTarget;
    target.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startPhase: currentRef.current,
      moved: false,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocity: 0,
    };
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 6) {
      // Only a real drag should interrupt the rotation. A tap on the
      // incoming front card must let it finish moving into place.
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      drag.startPhase = currentRef.current;
      drag.moved = true;
      setDragging(true);
      try {
        stageRef.current?.setPointerCapture(e.pointerId);
      } catch {
        /* Ignore capture errors */
      }
    }
    if (!drag.moved) return;

    const now = performance.now();
    const dt = Math.max(8, now - drag.lastTime);
    drag.velocity = (e.clientX - drag.lastX) / dt; // px per ms
    drag.lastX = e.clientX;
    drag.lastTime = now;

    // Follow finger/mouse smoothly in real time (drag left -> advance index).
    const nextPhase = drag.startPhase - dx / (stepX * 1.15);
    currentRef.current = nextPhase;
    setPhase(nextPhase);
  };

  const finishDrag = (e) => {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;
    const wasMoved = drag.moved;
    drag.active = false;
    drag.pointerId = null;
    setDragging(false);

    if (!wasMoved) return;

    try {
      stageRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* Ignore release errors */
    }

    // Momentum flick bias + animate directly from the live dragged phase to the target index.
    const flickBias = Math.abs(drag.velocity) > 0.35 ? -Math.sign(drag.velocity) * 0.45 : 0;
    const rawTarget = Math.round(currentRef.current + flickBias);
    const normalizedTarget = ((rawTarget % count) + count) % count;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const start = currentRef.current;
    const delta = rawTarget - start;
    const startTime = performance.now();

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || Math.abs(delta) < 0.001) {
      currentRef.current = normalizedTarget;
      setPhase(normalizedTarget);
      setActiveIndex(normalizedTarget);
    } else {
      const tick = (now) => {
        const progress = Math.min(1, (now - startTime) / DURATION_MS);
        const value = start + delta * easeOutCubic(progress);
        currentRef.current = value;
        setPhase(value);
        if (progress < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          currentRef.current = normalizedTarget;
          setPhase(normalizedTarget);
          setActiveIndex(normalizedTarget);
          rafRef.current = null;
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    }

    // Keep moved flag true briefly so the trailing click event is suppressed.
    setTimeout(() => {
      dragRef.current.moved = false;
    }, 0);
  };

  return (
    <div
      className="event-ring"
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured campus events"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          rotateTo(activeIndex - 1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          rotateTo(activeIndex + 1);
        }
      }}
    >
      <div
        ref={stageRef}
        className="event-ring-stage"
        data-dragging={dragging ? "true" : "false"}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          "--ring-h": `${size.height}px`,
          "--card-w": `${cardWidth}px`,
        }}
      >
        {events.map((event, index) => {
          // Continuous signed shortest circular offset (-count/2 .. +count/2) so wrapping never ends.
          const raw = ((index - phase) % count + count) % count;
          const offset = raw > count / 2 ? raw - count : raw;
          const abs = Math.abs(offset);

          // Smooth 3-card infinite coverflow: only center (0) and immediate left/right (±1) visible.
          const x = Math.sign(offset) * (abs <= 1 ? abs * stepX : stepX + (abs - 1) * (stepX * 0.48));
          const scale = isCompact
            ? Math.max(0.78, 1 - abs * 0.16)
            : Math.max(0.76, 1 - abs * 0.14);
          const opacity = isCompact
            ? abs > 1.2
              ? 0
              : abs <= 1
                ? 1 - abs * 0.62
                : Math.max(0, 0.38 * (1 - (abs - 1) / 0.2))
            : abs > 1.38
              ? 0
              : abs <= 1
                ? 1 - abs * 0.28
                : Math.max(0, 0.72 * (1 - (abs - 1) / 0.38));
          const zIndex = Math.round(100 - abs * 25);
          // Continuous 0..1 focus factor so the gradient border & glow fade smoothly as you drag/rotate.
          const focus = Math.max(0, Math.min(1, 1 - abs));
          const isFront = index === activeIndex;

          const isFree = !event.price || Number(event.price) <= 0;
          const priceText = formatPrice(event.price);
          const seatsLeft = Number(event.seatsLeft ?? 0);
          const hasSeats = seatsLeft > 0;
          const key = event._id || event.id || `${event.title}-${index}`;

          return (
            <article
              key={key}
              className="event-ring-card"
              data-front={isFront ? "true" : "false"}
              data-active={focus >= 0.35 ? "true" : "false"}
              aria-hidden={!isFront}
              style={{
                "--focus": focus.toFixed(3),
                transform: `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, 0px, 0) scale(${scale.toFixed(3)})`,
                opacity: opacity.toFixed(3),
                zIndex,
                pointerEvents: opacity > 0 ? "auto" : "none",
                animationDelay: `${(-index * 0.9).toFixed(1)}s`,
              }}
              onClick={
                !isFront
                  ? () => {
                      if (dragRef.current.moved) return;
                      rotateTo(index);
                    }
                  : undefined
              }
            >
              <div className="event-ring-media">
                <img
                  src={event.image || event.posterUrl || "/posters/concert.jpg"}
                  alt={event.title}
                  loading={isFront ? "eager" : "lazy"}
                  fetchpriority={isFront ? "high" : abs > 1 ? "low" : "auto"}
                  decoding="async"
                  draggable={false}
                />
                {event.category && (
                  <span className="event-ring-cat">{event.category}</span>
                )}
                <span
                  className="event-ring-seats"
                  data-empty={!hasSeats}
                >
                  <i aria-hidden="true" />
                  {hasSeats
                    ? `${seatsLeft.toLocaleString("en-IN")} seats left`
                    : "Sold out"}
                </span>
              </div>

              <div className="event-ring-body">
                {event.startsAt && (
                  <span className="event-ring-date">
                    {formatStartsAt(event.startsAt)}
                  </span>
                )}
                <h3 className="event-ring-title">{event.title}</h3>
                {event.venue && (
                  <span className="event-ring-venue">{event.venue}</span>
                )}

                <div className="event-ring-actions">
                  <div className="event-ring-ticket">
                    <div>
                      <strong>Event Ticket</strong>
                      <small>Instant QR entry</small>
                    </div>
                    <span
                      className="event-ring-price"
                      data-free={isFree}
                    >
                      {priceText}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="event-ring-book"
                    tabIndex={isFront ? 0 : -1}
                    disabled={!hasSeats && !isFree}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (dragRef.current.moved) return;
                      if (!isFront) {
                        rotateTo(index);
                        return;
                      }
                      onBook?.(event);
                    }}
                  >
                    {isFree ? "Register free" : `Book · ${priceText}`}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {count > 1 && (
        <div className="event-ring-dots" aria-label="Choose an event">
          {events.map((event, index) => (
            <button
              key={event._id || event.id || index}
              type="button"
              className="event-ring-dot"
              aria-label={`Show ${event.title}`}
              aria-current={index === activeIndex ? "true" : undefined}
              onClick={() => rotateTo(index)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default EventRing;
