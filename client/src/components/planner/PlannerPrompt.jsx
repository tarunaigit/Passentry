import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ButtonSpinner } from "../ui/Skeleton";
import { PortalIcon } from "../ui/PortalIcon";
import { PlanSentence, sentenceData } from "./PlanSentence";
import { eventDateIST, festivalDays } from "../../utils/festivalDays";
import "../../pages/student/planner.css";

export function HomePlanner({ events }) {
  const navigate = useNavigate();
  const days = festivalDays(
    [
      ...new Set(
        events
          .filter(
            (e) =>
              Date.parse(e.endsAt) > Date.now() &&
              !["Completed", "Cancelled"].includes(e.status),
          )
          .map((e) => eventDateIST(e.startsAt)),
      ),
    ].sort(),
  );
  return (
    <section className="planner home-planner">
      <div className="festival-width">
        <PlannerPrompt
          heading="h2"
          days={days}
          onGenerate={(question, choices) =>
            navigate("/planner", {
              state: { question, choices },
            })
          }
        />
      </div>
    </section>
  );
}

export function PlannerPrompt({
  organizer,
  onModeChange,
  onGenerate,
  generating = false,
  onEdit,
  initialQuestion = "",
  initialFields,
  days = [],
  heading: Title = "h1",
}) {
  const promptRef = useRef(null);
  const [question, setQuestion] = useState(initialQuestion);
  const [fields, setFields] = useState(initialFields || {});
  const guided = !organizer;
  const sentence = sentenceData(fields, days);
  const text = guided ? sentence.question : question.trim();
  const suggestions = [
    "Rank upcoming events by capacity filled and flag busy entry gates.",
    "Check the festival schedule for overlapping venues and shared gate queues.",
  ];
  return (
    <>
      {Title && (
        <header className="strategy-heading">
          <div>
            <span>Smart Fest Strategist</span>
            <Title>
              <PortalIcon name="brain" size={34} /> Smart Fest &amp;{" "}
              <span>Pass Planner</span>
            </Title>
            <p>
              Plan campus schedules, compare group pass budgets, and check venue
              and gate capacity.
            </p>
          </div>
          {onModeChange && (
            <div role="group" aria-label="Planner mode">
              {["Student Itinerary", "Organizer Strategy"].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={Boolean(i) === organizer}
                  onClick={() => onModeChange(Boolean(i))}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </header>
      )}
      <form
        className="planner-prompt"
        onSubmit={(e) => {
          e.preventDefault();
          if (text) onGenerate(text, guided ? sentence.choices : undefined);
        }}
      >
        {guided ? (
          <PlanSentence
            fields={fields}
            setFields={(next) => {
              setFields(next);
              onEdit?.();
            }}
            days={days}
          />
        ) : (
          <>
            {suggestions.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setQuestion(example);
                  promptRef.current.focus();
                }}
              >
                {example}
              </button>
            ))}
            <textarea
              aria-label="Planner request"
              placeholder="Ask about venue clashes, entry queues or event capacity…"
              ref={promptRef}
              maxLength={500}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
          </>
        )}
        <footer>
          <p>
            {guided ? (
              <span aria-live="polite">
                {text || "Choose all six options. The budget covers everyone."}
              </span>
            ) : (
              "Uses the live festival catalog and on-device planning"
            )}
          </p>
          <button
            className="pe-primary"
            type="submit"
            disabled={!text}
            aria-busy={generating}
          >
            {generating ? (
              <ButtonSpinner />
            ) : (
              <PortalIcon name="sparkles" size={18} />
            )}{" "}
            Generate Plan
          </button>
        </footer>
      </form>
    </>
  );
}
