import {
  EventPoster,
  DEFAULT_POSTER,
} from "../../components/events/EventPoster";
import {
  FestivalSelect,
  FestivalOption,
} from "../../components/ui/FestivalSelect";
import { PortalIcon } from "../../components/ui/PortalIcon";
import {
  ButtonSpinner,
  Skeleton,
  EventEditorSkeleton,
  CancelledBookingsSkeleton,
} from "../../components/ui/Skeleton";
import "./event-editor.css";
import { toast } from "../../utils/toast";
import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Layout } from "../../components/layout/Layout";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useChoiceMenu } from "../../hooks/useChoiceMenu";
import { useApi } from "../../hooks/useApi";
import {
  formatINR,
  formatISTDateTime,
  toISTInputValue,
} from "../../utils/format";

export function CreateEditEventPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [original, setOriginal] = useState(null);
  const [reason, setReason] = useState("");
  const cancelDialog = useRef(null);
  const posterInput = useRef(null);
  const [gate, setGate] = useState("Gate 2");
  const [gates, setGates] = useState(["Gate 1", "Gate 2", "Gate 3"]);
  const [ready, setReady] = useState(!isEdit);
  const [failed, setFailed] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const draft = !isEdit ? location.state?.draft : null;
  const minimumStart = toISTInputValue(new Date());

  const [staff, setStaff] = useState(null);
  const [assignedStaff, setAssignedStaff] = useState([]);
  useEffect(() => {
    if (user?.role === "admin")
      apiFetch("/api/admin/staff")
        .then((data) => setStaff(data.staff))
        .catch((err) => {
          setStaff([]);
          toast.error(err.message);
        });
  }, [user?.role]);
  const [title, setTitle] = useState(draft?.title ?? "");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Cultural");
  const [venue, setVenue] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [registrationDeadline, setRegistrationDeadline] = useState("");
  const [capacity, setCapacity] = useState(draft?.capacity ?? 200);
  const [bookedCount, setBookedCount] = useState(0);
  const [price, setPrice] = useState(draft?.price ?? 299);
  const [status, setStatus] = useState("Draft");
  const [posterUrl, setPosterUrl] = useState(DEFAULT_POSTER);
  const [uploadFilename, setUploadFilename] = useState("");
  const [uploadProgress, setUploadProgress] = useState(100);
  const [savingAction, setSavingAction] = useState(null);
  const saving = savingAction !== null;
  const [eventOffers, setEventOffers] = useState(isEdit ? null : []);

  useEffect(() => {
    if (!isEdit || user?.role !== "admin") return;
    apiFetch("/api/admin/offers")
      .then(({ offers }) => {
        setEventOffers(
          (offers || []).filter((o) =>
            (o.eventIds || []).some((eid) => String(eid) === String(id)),
          ),
        );
      })
      .catch(() => setEventOffers([]));
  }, [id, isEdit, user?.role]);

  useEffect(() => {
    if (!isEdit) return;
    apiFetch(`/api/events/${id}`)
      .then(({ event }) => {
        setOriginal(event);
        setReady(true);
        const currentGate = event.gate?.trim() || "Gate 2";
        setGate(currentGate);
        setGates((options) =>
          options.includes(currentGate) ? options : [...options, currentGate],
        );
        setTitle(event.title);
        setAssignedStaff(event.assignedStaff || []);
        setDescription(event.description);
        setCategory(event.category);
        setVenue(event.venue);
        setStartsAt(toISTInputValue(event.startsAt));
        setEndsAt(toISTInputValue(event.endsAt));
        setRegistrationDeadline(
          event.registrationDeadline
            ? toISTInputValue(event.registrationDeadline)
            : "",
        );
        setCapacity(event.capacity);
        setBookedCount(event.bookedCount);
        setPrice(event.price);
        setStatus(event.status);
        setPosterUrl(event.posterUrl);
      })
      .catch((err) => {
        setFailed(true);
        toast.error(err.message);
      });
  }, [id, isEdit]);

  const handlePosterFile = async (file) => {
    if (!file || busy) return;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      file.size > 2 * 1024 * 1024
    ) {
      toast.error("File must be JPG, PNG, or WEBP and under 2 MB.");
      return;
    }
    setUploadFilename(file.name);
    setUploadProgress(35);
    try {
      const formData = new FormData();
      formData.append("poster", file);
      const data = await apiFetch("/api/events/upload-poster", {
        method: "POST",
        body: formData,
      });
      setPosterUrl(data.url);
      setUploadProgress(100);
    } catch (err) {
      toast.error(err.message || "Upload failed.");
      setUploadProgress(0);
    }
  };

  const handleSubmit = async (targetStatus) => {
    if (title.trim().length < 3 || title.trim().length > 100) {
      toast.error("Title must be between 3 and 100 characters.");
      return;
    }
    if (!description.trim() || !venue.trim()) {
      toast.error("Description and venue are required.");
      return;
    }
    if (!startsAt || !endsAt) {
      toast.error("Enter both the start and end date and time (IST).");
      return;
    }
    const toEventISO = (value) =>
      new Date(value.length === 16 ? value + ":00+05:30" : value + "+05:30");
    const start = toEventISO(startsAt);
    const end = toEventISO(endsAt);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
      toast.error("Enter valid start and end dates and times (IST).");
      return;
    }
    const startIso = start.toISOString();
    const endIso = end.toISOString();
    if (end <= start) {
      toast.error("End time must be after the start time.");
      return;
    }
    if (
      Number(capacity) < Math.max(1, bookedCount) ||
      Number(capacity) > 10000
    ) {
      toast.error(
        `Capacity must be between ${Math.max(1, bookedCount)} and 10,000.`,
      );
      return;
    }

    setSavingAction(targetStatus === "Draft" ? "draft" : "save");
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        assignedStaff,
        gate: gate.trim(),
        venue: venue.trim(),
        startsAt: startIso,
        endsAt: endIso,
        registrationDeadline: registrationDeadline
          ? toEventISO(registrationDeadline).toISOString()
          : null,
        capacity: Number(capacity),
        price: Number(price),
        status: targetStatus,
        posterUrl,
      };
      if (isEdit) {
        await apiFetch(`/api/events/${id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/events", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      navigate("/admin#dashboard");
    } catch (err) {
      toast.error(err.message || "Could not save event.");
    } finally {
      setSavingAction(null);
    }
  };

  const handleCancelEvent = async () => {
    if (!isEdit || busy || !reason.trim()) return;
    setSavingAction("cancel");
    try {
      await apiFetch(`/api/events/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: reason.trim(), confirmed: true }),
      });
      toast.success("Event cancelled.");
      navigate("/admin/events#events");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingAction(null);
    }
  };

  const uploading = uploadProgress === 35;
  const busy = saving || uploading || status === "Cancelled";
  const publish = !isEdit || status === "Draft";
  const amount = Number(price) * Number(capacity);
  const count = (value) => Number(value).toLocaleString("en-IN");
  const choosePoster = () => posterInput.current?.click();
  const backLink = (
    <Link className="ee-btn ee-back" to="/admin/events#events">
      <PortalIcon name="previous" size={15} />
      Back to Events
    </Link>
  );

  return (
    <Layout className="editor-page">
      <main className="event-editor">
        {failed && backLink}
        {!ready ? (
          failed ? (
            <p role="status">Could not load event details.</p>
          ) : (
            <EventEditorSkeleton />
          )
        ) : original?.status === "Cancelled" ? (
          <CancelledEvent event={original} staff={staff} backLink={backLink} />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) return;
              if (!gate.trim()) return toast.error("Enter an access gate.");
              const draftSave = e.nativeEvent.submitter?.value === "draft";
              handleSubmit(
                draftSave ? "Draft" : publish ? "Published" : status,
              );
            }}
          >
            {/* Implicit submission should never unpublish an event. */}
            <button type="submit" hidden disabled={busy} value="save">
              Save
            </button>
            <header className="ee-header">
              <div>
                <div className="ee-row">
                  <h1>
                    {isEdit ? "Edit" : "Create"} <span>Event</span>
                  </h1>
                  <span
                    className={
                      status === "Published"
                        ? "admin-pill admin-pill--green"
                        : "admin-pill"
                    }
                  >
                    {isEdit ? status : "New event"}
                  </span>
                </div>
                <p>Set event details, timing, pricing and gate access.</p>
              </div>
              <div className="ee-row ee-actions">
                {backLink}
                <button
                  className="ee-btn"
                  disabled={busy}
                  type="submit"
                  value="draft"
                >
                  {savingAction === "draft" && <ButtonSpinner />} Save Draft
                </button>
                <button
                  className="pe-primary ee-primary"
                  type="submit"
                  disabled={busy}
                  value="save"
                >
                  {savingAction === "save" ? (
                    <>
                      <ButtonSpinner size={14} /> Saving…
                    </>
                  ) : publish ? (
                    <>
                      Publish Event <PortalIcon name="send" size={16} />
                    </>
                  ) : (
                    <>
                      Save Changes <PortalIcon name="check" size={16} />
                    </>
                  )}
                </button>
              </div>
            </header>
            <div className="ee-grid">
              <fieldset
                className="ee-stack ee-fields"
                disabled={saving || status === "Cancelled"}
              >
                <section className="ee-card">
                  <div className="ee-card-head">
                    <span className="ee-head-icon" aria-hidden="true">
                      <PortalIcon name="pen" size={16} />
                    </span>
                    <h2>Basic Information</h2>
                  </div>
                  <label>
                    Event Title <em>*</em>
                    <small className="ee-count" aria-hidden="true">
                      {title.length} / 100
                    </small>
                    <input
                      id="d-title"
                      required
                      minLength={3}
                      maxLength={100}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter event title"
                    />
                  </label>
                  <label>
                    Description <em>*</em>
                    <small className="ee-count" aria-hidden="true">
                      {count(description.length)} / 2,000
                    </small>
                    <textarea
                      id="d-desc"
                      rows={3}
                      required
                      maxLength={2000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the event, eligibility, rules & guidelines, and entry instructions."
                    />
                  </label>
                  <div className="ee-pair">
                    <label>
                      Category <em>*</em>
                      <FestivalSelect
                        id="d-cat"
                        value={category}
                        onValueChange={setCategory}
                      >
                        {[
                          "Cultural",
                          "Tech",
                          "Workshops",
                          "Proshow",
                          "Gaming",
                          "Sports",
                        ].map((c) => (
                          <FestivalOption key={c} value={c}>
                            {c}
                          </FestivalOption>
                        ))}
                      </FestivalSelect>
                    </label>
                    <label>
                      Venue <em>*</em>
                      <span className="ee-input">
                        <input
                          id="d-venue"
                          required
                          value={venue}
                          onChange={(e) => setVenue(e.target.value)}
                          placeholder="Main auditorium"
                        />
                        <PortalIcon name="pin" size={16} />
                      </span>
                    </label>
                  </div>
                </section>

                <section className="ee-card">
                  <div className="ee-card-head">
                    <span className="ee-head-icon" aria-hidden="true">
                      <PortalIcon name="calendar" size={16} />
                    </span>
                    <h2>Schedule &amp; Capacity</h2>
                  </div>
                  <div className="ee-pair">
                    <label>
                      Starts At (IST) <em>*</em>
                      <input
                        id="d-start"
                        required
                        type="datetime-local"
                        min={isEdit ? undefined : minimumStart}
                        value={startsAt}
                        onChange={(e) => setStartsAt(e.target.value)}
                      />
                    </label>
                    <label>
                      Ends At (IST) <em>*</em>
                      <input
                        id="d-end"
                        required
                        type="datetime-local"
                        min={startsAt || minimumStart}
                        value={endsAt}
                        onChange={(e) => setEndsAt(e.target.value)}
                      />
                    </label>
                  </div>
                  <label>
                    Registration Deadline (IST)
                    <input
                      id="d-deadline"
                      type="datetime-local"
                      value={registrationDeadline}
                      onChange={(e) => setRegistrationDeadline(e.target.value)}
                    />
                    <small>Optional · defaults to event end</small>
                  </label>
                  <div className="ee-pair">
                    <label>
                      Total Capacity <em>*</em>
                      <span className="ee-input">
                        <input
                          id="d-cap"
                          type="number"
                          required
                          min={Math.max(1, bookedCount)}
                          max={10000}
                          value={capacity}
                          onChange={(e) => setCapacity(e.target.value)}
                        />
                        <PortalIcon name="group" size={16} />
                      </span>
                      <small>
                        {count(bookedCount)} booked · 10,000 maximum
                      </small>
                    </label>
                    <label>
                      Ticket Price (INR) <em>*</em>
                      <input
                        id="d-price"
                        type="number"
                        min={0}
                        max={50000}
                        step="0.01"
                        required
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                      />
                      <small>Set 0 for a free pass</small>
                    </label>
                  </div>
                </section>

                <section className="ee-card">
                  <div className="ee-card-head">
                    <span className="ee-head-icon" aria-hidden="true">
                      <PortalIcon name="id" size={16} />
                    </span>
                    <h2>Gate Staff &amp; Access</h2>
                  </div>
                  <div className="ee-pair">
                    {staff === null ? (
                      <Skeleton height={64} />
                    ) : (
                      <GatekeeperPicker
                        staff={staff}
                        selected={assignedStaff}
                        setSelected={setAssignedStaff}
                      />
                    )}
                    <label>
                      Entry Gate <em>*</em>
                      <FestivalSelect
                        id="d-gate"
                        value={gate}
                        onValueChange={setGate}
                      >
                        {gates.map((name) => (
                          <FestivalOption key={name} value={name}>
                            {name}
                          </FestivalOption>
                        ))}
                      </FestivalSelect>
                    </label>
                  </div>
                </section>
              </fieldset>

              <aside>
                <section className="ee-card">
                  <div className="ee-card-head">
                    <span className="ee-head-icon" aria-hidden="true">
                      <PortalIcon name="category" size={16} />
                    </span>
                    <h2>Event Poster</h2>
                  </div>
                  <EventPoster
                    event={{ title, category, posterUrl }}
                    alt="Event poster preview"
                    className="ee-preview"
                  />
                  <input
                    hidden
                    ref={posterInput}
                    id="poster-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      handlePosterFile(e.target.files[0]);
                      e.target.value = "";
                    }}
                  />
                  <button
                    className="ee-drop"
                    type="button"
                    disabled={busy}
                    onClick={choosePoster}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handlePosterFile(e.dataTransfer.files[0]);
                    }}
                  >
                    {uploading ? (
                      <>
                        <ButtonSpinner /> Uploading…
                      </>
                    ) : (
                      <>
                        <strong>
                          <svg
                            width="17"
                            height="17"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5" />
                          </svg>
                          {isEdit ? "Change poster" : "Upload poster"}
                        </strong>
                        <small>
                          Drop or browse &middot; JPG, PNG or WebP up to 2 MB
                        </small>
                      </>
                    )}
                  </button>
                  {uploadFilename && (
                    <small role="status">
                      {uploadProgress === 0
                        ? "Upload failed"
                        : uploading
                          ? "Uploading"
                          : "Uploaded"}{" "}
                      · {uploadFilename}
                    </small>
                  )}
                </section>

                <section className="ee-card ee-summary">
                  <div className="ee-card-head">
                    <span className="ee-head-icon" aria-hidden="true">
                      <PortalIcon name="ticket" size={16} />
                    </span>
                    <h2>Pass Summary</h2>
                  </div>
                  <dl>
                    <dt>Ticket type</dt>
                    <dd>{Number(price) ? "Event Ticket" : "Free Entry"}</dd>
                    <dt>Ticket price</dt>
                    <dd>{Number(price) ? formatINR(price) : "Free"}</dd>
                    <dt>Total capacity</dt>
                    <dd>{count(capacity)} passes</dd>
                    <dt>Booked passes</dt>
                    <dd>{count(bookedCount)}</dd>
                    <dt>Available passes</dt>
                    <dd>
                      {count(
                        Math.max(0, Number(capacity) - Number(bookedCount)),
                      )}
                    </dd>
                    <dt>Max. revenue (before offers)</dt>
                    <dd>{amount ? formatINR(amount) : "₹0"}</dd>
                  </dl>
                  <div className="ee-summary-foot">
                    <span>
                      <PortalIcon name="group" size={15} />
                      {assignedStaff.length}{" "}
                      {assignedStaff.length === 1
                        ? "gatekeeper"
                        : "gatekeepers"}{" "}
                      assigned
                    </span>
                    <span className="admin-pill admin-pill--violet">
                      {gate.trim() || "Unassigned"}
                    </span>
                  </div>
                </section>

                <section className="ee-card ee-offers-card">
                  <div className="ee-card-head ee-card-head--split">
                    <div className="ee-card-head-left">
                      <span className="ee-head-icon" aria-hidden="true">
                        <PortalIcon name="gift" size={16} />
                      </span>
                      <h2>Discounts &amp; Offers</h2>
                    </div>
                    <Link to="/admin/offers" className="ee-manage-link">
                      Manage Offers <PortalIcon name="external" size={13} />
                    </Link>
                  </div>
                  {eventOffers === null ? (
                    <Skeleton height={48} />
                  ) : eventOffers.length === 0 ? (
                    <p className="ee-offers-empty">
                      No discounts attached to this event yet.
                    </p>
                  ) : (
                    <div className="ee-offers-list">
                      {eventOffers.map((offer) => {
                        const tier = offer.tiers?.[0];
                        const isGroup = offer.kind === "group";
                        const pct =
                          tier?.mode === "percent"
                            ? `${tier.value}% off`
                            : tier?.value
                              ? `₹${Math.round(tier.value / 100)} off`
                              : "Offer";
                        const stateTone =
                          offer.state === "Active"
                            ? "admin-pill--green"
                            : offer.state === "Scheduled"
                              ? "admin-pill--amber"
                              : "admin-pill--slate";
                        return (
                          <div className="ee-offer-row" key={offer._id}>
                            <span
                              className={`ee-offer-icon ${isGroup ? "ee-offer-icon--group" : "ee-offer-icon--early"}`}
                              aria-hidden="true"
                            >
                              <PortalIcon
                                name={isGroup ? "group" : "bolt"}
                                size={15}
                              />
                            </span>
                            <div className="ee-offer-meta">
                              <strong>
                                {isGroup ? "Group Squad" : "Early Bird"}
                              </strong>
                              <small>
                                {isGroup
                                  ? `${offer.minSize || 3} or more students`
                                  : offer.ticketLimit
                                    ? `First ${offer.ticketLimit} tickets`
                                    : "Limited time"}
                              </small>
                            </div>
                            <div className="ee-offer-value">
                              <strong>{pct}</strong>
                              <small className={"admin-pill " + stateTone}>
                                {offer.state ||
                                  (offer.active ? "Active" : "Inactive")}
                              </small>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {isEdit &&
                  status !== "Completed" &&
                  Date.parse(original?.startsAt) > Date.now() && (
                    <button
                      type="button"
                      className="ee-btn ee-danger"
                      disabled={busy}
                      onClick={() => cancelDialog.current.showModal()}
                    >
                      {savingAction === "cancel" ? (
                        <ButtonSpinner />
                      ) : (
                        <PortalIcon name="cancel" size={16} />
                      )}
                      Cancel Event
                    </button>
                  )}
              </aside>
            </div>
          </form>
        )}
        {isEdit && status !== "Cancelled" && (
          <dialog
            ref={cancelDialog}
            aria-labelledby="cancel-title"
            className="ee-card"
          >
            <h2 id="cancel-title">Cancel this event?</h2>
            <p>
              This permanently cancels {title}, invalidates all passes and
              closes group invitations. The college handles paid ticket
              enquiries.
            </p>
            <label className="ee-fields">
              Cancellation reason shown to students
              <textarea
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="ee-row">
              <button
                type="button"
                autoFocus
                onClick={() => cancelDialog.current.close()}
                className="ee-btn"
              >
                Keep event
              </button>
              <button
                type="button"
                disabled={busy || !reason.trim()}
                onClick={() => {
                  cancelDialog.current.close();
                  handleCancelEvent();
                }}
                className="ee-btn ee-danger"
              >
                Yes, cancel event
              </button>
            </div>
          </dialog>
        )}
      </main>
    </Layout>
  );
}

function GatekeeperPicker({ staff, selected, setSelected }) {
  const { open, rootProps, triggerProps, panel } = useChoiceMenu();
  const names = staff
    .filter((member) => selected.includes(member._id))
    .map((member) => member.name);
  const summary =
    selected.length === 0
      ? "Select gatekeepers"
      : selected.length === 1 && names.length
        ? names[0]
        : selected.length + " selected";

  return (
    <div className="ee-crew" {...rootProps}>
      <label htmlFor="d-crew">Assigned Gatekeepers</label>
      <button
        id="d-crew"
        type="button"
        className="festival-select"
        {...triggerProps}
        data-state={open ? "open" : "closed"}
        aria-describedby="d-crew-summary"
      >
        <span id="d-crew-summary">{summary}</span>
        <span className="festival-select-arrow">
          <PortalIcon name="more" size={16} />
        </span>
      </button>
      {open && (
        <div
          ref={panel}
          className="ee-crew-options"
          role="group"
          aria-label="Assigned Gatekeepers"
        >
          {staff.map((member) => (
            <label key={member._id}>
              <input
                type="checkbox"
                checked={selected.includes(member._id)}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setSelected((current) =>
                    checked
                      ? [...current, member._id]
                      : current.filter((id) => id !== member._id),
                  );
                }}
              />
              {member.name}
            </label>
          ))}
          {!staff.length && <small>No staff available</small>}
        </div>
      )}
    </div>
  );
}

function CancelledEvent({ event, staff, backLink }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useApi(
    "/api/admin/bookings?eventId=" + event._id + "&page=" + page,
  );
  const crew = staff?.filter((person) =>
    event.assignedStaff?.includes(person._id),
  );
  return (
    <>
      <header className="ee-header">
        <div>
          <h1>
            Event <span>Details</span>
          </h1>
          <p>
            Cancelled on{" "}
            {event.cancelledAt
              ? formatISTDateTime(event.cancelledAt)
              : "an unrecorded date"}
          </p>
        </div>
        {backLink}
      </header>
      <div className="ee-grid">
        <section className="ee-card ee-fields">
          <section>
            <h2>Cancellation reason</h2>
            <p>{event.cancellationReason || "No reason recorded."}</p>
          </section>
          <section>
            <h2>Booking history &amp; payments</h2>
            {loading ? (
              <CancelledBookingsSkeleton count={3} />
            ) : error ? (
              <button className="ee-btn" onClick={refetch}>
                Retry loading bookings
              </button>
            ) : !data?.bookings.length ? (
              <p>No bookings for this event.</p>
            ) : (
              <>
                {data.bookings.map((booking) => (
                  <article className="ee-rules" key={booking._id}>
                    <b>
                      {booking.studentName} &middot; {booking.studentEmail}
                    </b>
                    <p>
                      {formatISTDateTime(booking.createdAt)} &middot;{" "}
                      {booking.quantity} pass(es) &middot;{" "}
                      {booking.bookingStatus}
                    </p>
                    <p>
                      {formatINR(booking.amount)} &middot;{" "}
                      {booking.paymentStatus}
                    </p>
                    <small>
                      Order ID &middot; {booking.razorpayOrderId || booking._id}
                    </small>
                    {booking.razorpayPaymentId && (
                      <div>
                        <small>
                          Payment ID &middot; {booking.razorpayPaymentId}
                        </small>
                      </div>
                    )}
                  </article>
                ))}
                {data.pagination.totalPages > 1 && (
                  <div className="ee-row ee-rules">
                    <button
                      className="ee-btn"
                      disabled={page === 1}
                      onClick={() => setPage(page - 1)}
                    >
                      Previous
                    </button>
                    <span>
                      {page} / {data.pagination.totalPages}
                    </span>
                    <button
                      className="ee-btn"
                      disabled={page >= data.pagination.totalPages}
                      onClick={() => setPage(page + 1)}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </section>
        <aside>
          <section className="ee-card ee-summary">
            <EventPoster
              event={event}
              alt={event.title}
              className="ee-preview"
            />
            <h2>{event.title}</h2>
            <p>{event.description}</p>
            <dl>
              <dt>Category</dt>
              <dd>{event.category}</dd>
              <dt>Venue</dt>
              <dd>{event.venue}</dd>
              <dt>Starts</dt>
              <dd>{formatISTDateTime(event.startsAt)}</dd>
              <dt>Ends</dt>
              <dd>{formatISTDateTime(event.endsAt)}</dd>
              <dt>Capacity</dt>
              <dd>{event.capacity}</dd>
              <dt>Ticket price</dt>
              <dd>{formatINR(event.price)}</dd>
              <dt>Entry gate</dt>
              <dd>{event.gate}</dd>
              <dt>Gate staff</dt>
              <dd>
                {crew ? (
                  crew.map((p) => p.name).join(", ") || "None"
                ) : (
                  <Skeleton height={16} />
                )}
              </dd>
            </dl>
          </section>
        </aside>
      </div>
    </>
  );
}
