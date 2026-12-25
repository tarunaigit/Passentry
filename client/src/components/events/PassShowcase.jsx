import { PortalIcon } from "../ui/PortalIcon";
import React, { useId, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  eventDateIST,
  festivalDays,
  hasOpenPasses,
} from "../../utils/festivalDays";
import { formatINR, formatISTTimeOnly } from "../../utils/format";

// Keep the two photographs clipped independently so that the foreground pass,
// the audience and the stage lights can move at different depths.
function CrowdPhotos() {
  const id = useId().replaceAll(":", "");
  return (
    <svg aria-hidden="true" viewBox="157 111 979 835" className="crowd-photos">
      <defs>
        <clipPath id={id + "-stage"}>
          <path d="M605 133 Q606 112 629 113 L1112 137 Q1136 138 1135 160 L1120 453 Q1119 478 1096 477 L925 468 905 392 700 395 592 401 Z" />
        </clipPath>
        <clipPath id={id + "-crowd"}>
          <path d="M455 716 Q455 699 479 698 L732 685 798 695 813 902 Q814 924 792 926 L490 945 Q466 946 465 922 Z" />
        </clipPath>
        <radialGradient id={id + "-glow"}>
          <stop stopColor="white" />
          <stop offset=".28" stopColor="#ffebaa" stopOpacity=".66" />
          <stop offset="1" stopColor="#f299ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {["stage", "crowd"].map((layer) => (
        <g
          key={layer}
          className={"concert-" + layer}
          clipPath={"url(#" + id + "-" + layer + ")"}
        >
          <image width="1236" height="1094" href="/passentry-concerts.png" />
          <g fill={"url(#" + id + "-glow)"} className="concert-lights">
            {(layer === "stage"
              ? [
                  [769, 225],
                  [937, 234],
                  [850, 322],
                ]
              : [
                  [569, 742],
                  [676, 738],
                ]
            ).map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r="68" />
            ))}
          </g>
          {layer === "stage" && (
            <g className="stage-sparks">
              {Array.from({ length: 22 }, (_, i) => (
                <rect
                  key={i}
                  x={650 + ((i * 79) % 452)}
                  y={142 + ((i * 61) % 144)}
                  width={(i % 3) + 2}
                  height={(i % 4) + 3}
                  rx="1"
                  fill={["#fff", "#fbc4f7", "#ffedac"][i % 3]}
                  style={{
                    animationDelay: -i * 0.53 + "s",
                    animationDuration: 3 + (i % 4) * 0.64 + "s",
                  }}
                />
              ))}
            </g>
          )}
        </g>
      ))}
    </svg>
  );
}

function useShowcaseMotion() {
  const ref = useRef(null);
  useEffect(() => {
    const scene = ref.current;
    const observer = new IntersectionObserver(([entry]) => {
      scene.classList.toggle("scene-hidden", !entry.isIntersecting);
    });
    observer.observe(scene);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const scene = ref.current;
    const motion = window.matchMedia("(prefers-reduced-motion: no-preference)");
    let frame;
    let touchStart;
    let dragged = false;
    function start({ clientX, clientY, pointerId, pointerType, isPrimary }) {
      if (!isPrimary) return;
      dragged = false;
      if (pointerType === "touch") {
        touchStart = { clientX, clientY, pointerId };
      }
    }
    function track({ clientX, clientY, pointerId, pointerType, isPrimary }) {
      if (!isPrimary) return;
      if (pointerType === "touch") {
        if (touchStart?.pointerId !== pointerId) return;
        dragged ||=
          Math.hypot(
            clientX - touchStart.clientX,
            clientY - touchStart.clientY,
          ) > 9;
        if (!dragged) return;
      }
      if (!motion.matches) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = scene.getBoundingClientRect();
        const limit = (n) => Math.max(-1, Math.min(1, n));
        scene.style.setProperty(
          "--pan-x",
          limit(((clientX - box.left) / box.width) * 2 - 1),
        );
        scene.style.setProperty(
          "--pan-y",
          limit(((clientY - box.top) / box.height) * 2 - 1),
        );
      });
    }
    function reset() {
      cancelAnimationFrame(frame);
      scene.style.removeProperty("--pan-x");
      scene.style.removeProperty("--pan-y");
    }
    function endTouch({ pointerId }) {
      if (touchStart?.pointerId !== pointerId) return;
      touchStart = undefined;
      reset();
    }
    function preventDragClick(event) {
      if (dragged && event.detail !== 0) {
        event.preventDefault();
      }
      dragged = false;
    }
    scene.addEventListener("pointerdown", start);
    scene.addEventListener("pointermove", track);
    scene.addEventListener("pointerleave", reset);
    scene.addEventListener("pointerup", endTouch);
    scene.addEventListener("pointercancel", endTouch);
    scene.addEventListener("click", preventDragClick, true);
    motion.addEventListener("change", reset);
    return () => {
      reset();
      scene.removeEventListener("pointerdown", start);
      scene.removeEventListener("pointermove", track);
      scene.removeEventListener("pointerleave", reset);
      scene.removeEventListener("pointerup", endTouch);
      scene.removeEventListener("pointercancel", endTouch);
      scene.removeEventListener("click", preventDragClick, true);
      motion.removeEventListener("change", reset);
    };
  }, []);
  return ref;
}

export function featuredEvent(events) {
  const available = events.filter((e) => hasOpenPasses(e));
  return (
    available.find((e) => e.category === "Proshow") ||
    available.find((e) => e.featured) ||
    available[0] ||
    events[0]
  );
}

export function PassShowcase({ events, highlight = featuredEvent(events) }) {
  const ref = useShowcaseMotion();
  const groups = new Map();
  for (const ev of events) {
    const key = eventDateIST(ev.startsAt);
    if (!groups.has(key) || ev === highlight) groups.set(key, ev);
  }
  const days = festivalDays([...groups.keys()]);
  const day =
    highlight && days.find((d) => d.key === eventDateIST(highlight.startsAt));
  const note =
    highlight && hasOpenPasses(highlight)
      ? highlight.seatsLeft + " seats left · " + highlight.title
      : highlight?.title;
  const path = highlight ? "/events/" + highlight._id : "/schedule";
  const open = events.filter((e) => hasOpenPasses(e));
  const seats = open.reduce((sum, ev) => sum + ev.seatsLeft, 0);
  return (
    <div className="showcase" ref={ref}>
      <div className="back-sheet" />
      <div className="colour-sheet" />
      <div className="glass-sheet" />
      <CrowdPhotos />
      <Link to={path} className="floating-note hot-note">
        <span aria-hidden="true">
          <PortalIcon name="flame" size="1em" />
        </span>
        <div>
          <b>{note || "Elysium"}</b>
          {highlight
            ? formatISTTimeOnly(highlight.startsAt)
            : "Explore the festival schedule"}
        </div>
      </Link>
      <Link
        to={path}
        className="sample-ticket"
        aria-label={highlight ? "Preview " + highlight.title : "View schedule"}
      >
        <div className="foil">
          <div className="foil-main">
            <b>PASSENTRY</b>
            <span>STUDENT EVENT PASS</span>
            <div className="foil-details">
              <QRCodeSVG
                value={new URL(path, window.location.origin).href}
                marginSize={2}
                size={110}
                aria-hidden="true"
              />
              <div>
                <strong>
                  {highlight ? highlight.category + " Entry" : "Festival entry"}
                </strong>
                <small>Event</small>
                <b>Passentry</b>
              </div>
            </div>
          </div>
          <div className="foil-stub">
            <img src="/icon.svg" alt="" />
            {day ? (
              <>
                <span>
                  {day.date.toLocaleDateString("en-GB", {
                    month: "short",
                    timeZone: "UTC",
                  })}
                </span>
                <b>{day.date.getUTCDate()}</b>
              </>
            ) : (
              <b>’26</b>
            )}
          </div>
        </div>
      </Link>
      <Link to="/schedule" className="floating-note mini-days">
        {days.slice(0, 3).map(({ key }, i) => (
          <div key={key}>
            <b>DAY {i + 1}</b>
            <span>{groups.get(key).title.split(":")[0]}</span>
          </div>
        ))}
        {!days.length && <div>Festival schedule</div>}
      </Link>
      <Link to={path} className="floating-note price-note">
        {highlight
          ? "Student Price: " + formatINR(highlight.price)
          : "Digital student passes"}
      </Link>
      <Link to="/explore" className="floating-note seats-note">
        <span className="material-symbols-outlined" aria-hidden="true">
          group
        </span>
        {open.length
          ? seats.toLocaleString("en-IN") +
            " seats across " +
            open.length +
            (open.length === 1 ? " event" : " events")
          : "Explore campus events"}
      </Link>
    </div>
  );
}
