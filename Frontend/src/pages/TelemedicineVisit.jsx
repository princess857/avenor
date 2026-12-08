import { useCallback, useEffect, useState } from "react";
import { Video, Clock, UserCheck, AlertCircle, CheckCircle, XCircle, Loader2, ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { apiRequest, patientSessionKey } from "../lib/api";
import VideoCall from "../components/VideoCall";

export default function TelemedicineVisit() {
  const { sessionId } = useParams();
  const [session, setSession] = useState(null);
  const [tokenData, setTokenData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);
  const [participants, setParticipants] = useState([]);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    const fetchSession = async () => {
      setLoading(true);
      setError("");
      try {
        const { data } = await apiRequest(`/telemedicine/sessions/${sessionId}`, {
          sessionKey: patientSessionKey,
        });
        if (active) setSession(data);
      } catch (err) {
        if (active) setError(err.message || "Unable to load session details.");
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchSession();
    return () => { active = false; };
  }, [sessionId]);

  const joinSession = useCallback(async () => {
    if (!sessionId) return;
    setLoading(true);
    setError("");
    try {
      const { data } = await apiRequest(`/telemedicine/sessions/${sessionId}/token`, {
        sessionKey: patientSessionKey,
      });
      setTokenData(data);
      setJoined(true);
    } catch (err) {
      setError(err.message || "Unable to join video call. Please try again.");
      setJoined(false);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  const handleLeave = useCallback(() => {
    setJoined(false);
    setTokenData(null);
  }, []);

  const handleParticipantsChange = useCallback((action, participant) => {
    if (action === "joined") {
      setParticipants((prev) => [...prev, participant]);
    } else if (action === "left") {
      setParticipants((prev) => prev.filter((p) => p.id !== participant.id));
    } else if (action === "updated") {
      setParticipants(participant);
    }
  }, []);

  const getStatusColor = (status) => {
    switch (status) {
      case "Scheduled": return "text-amber-600 bg-amber-50 border-amber-200";
      case "In Progress": return "text-green-600 bg-green-50 border-green-200";
      case "Completed": return "text-blue-600 bg-blue-50 border-blue-200";
      case "Cancelled": return "text-red-600 bg-red-50 border-red-200";
      default: return "text-slate-600 bg-slate-50 border-slate-200";
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case "Scheduled": return <Clock className="w-4 h-4" />;
      case "In Progress": return <Video className="w-4 h-4" />;
      case "Completed": return <CheckCircle className="w-4 h-4" />;
      case "Cancelled": return <XCircle className="w-4 h-4" />;
      default: return <AlertCircle className="w-4 h-4" />;
    }
  };

  const formatDateTime = (isoString) => {
    if (!isoString) return "TBD";
    const date = new Date(isoString);
    return date.toLocaleString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    });
  };

  const canJoin = session && ["Scheduled", "In Progress"].includes(session.status);

  if (loading && !session) {
    return (
      <div className="min-h-[60vh] bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-10 h-10 animate-spin text-[#003B3D]" />
      </div>
    );
  }

  return (
    <div className="min-h-[70vh] bg-slate-50 px-4 py-12 sm:px-6">
      <main className="mx-auto max-w-4xl">
        <header className="mb-8 flex items-center gap-4">
          <Link
            to="/patient-portal"
            className="p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 transition"
            aria-label="Back to patient portal"
          >
            <ArrowLeft className="w-5 h-5 text-slate-600" />
          </Link>
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-[#8A5A10]">Avenor International Hospital</p>
            <h1 className="mt-1 font-serif text-2xl font-bold text-[#003B3D]">Telemedicine Visit</h1>
          </div>
        </header>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700" role="alert">
            {error}
          </div>
        )}

        {session && !joined && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-[#003B3D]">
                  <Video className="w-5 h-5" />
                  <span>Virtual Consultation</span>
                </div>
                <h2 className="mt-2 font-serif text-xl font-bold text-slate-900">{session.providerName}</h2>
                <p className="mt-1 text-sm text-slate-600">Scheduled for {formatDateTime(session.scheduledAt)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border ${getStatusColor(session.status)}`}>
                  {getStatusIcon(session.status)}
                  {session.status}
                </span>
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Patient</p>
                <p className="mt-1 font-medium text-slate-900">{session.patientName}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Provider</p>
                <p className="mt-1 font-medium text-slate-900">{session.providerName}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Appointment</p>
                <p className="mt-1 font-medium text-slate-900">{session.appointmentId}</p>
              </div>
            </div>

            {canJoin && (
              <div className="mt-6 pt-6 border-t border-slate-200">
                <button
                  onClick={joinSession}
                  disabled={loading}
                  className="w-full sm:w-auto bg-[#003B3D] text-white px-6 py-3 rounded-xl font-semibold hover:bg-[#002B30] transition disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Joining...
                    </>
                  ) : (
                    <>
                      <Video className="w-5 h-5" />
                      Join Video Call
                    </>
                  )}
                </button>
                <p className="mt-3 text-xs text-slate-500 text-center">
                  Your camera will be off by default. You can enable it once joined.
                </p>
              </div>
            )}

            {!canJoin && session.status === "Completed" && (
              <div className="mt-6 pt-6 border-t border-slate-200 text-center">
                <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-3" />
                <h3 className="font-semibold text-slate-900">Visit Completed</h3>
                <p className="mt-1 text-sm text-slate-600">This telemedicine session has ended.</p>
              </div>
            )}

            {!canJoin && session.status === "Cancelled" && (
              <div className="mt-6 pt-6 border-t border-slate-200 text-center">
                <XCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
                <h3 className="font-semibold text-slate-900">Visit Cancelled</h3>
                <p className="mt-1 text-sm text-slate-600">This telemedicine session was cancelled.</p>
              </div>
            )}
          </section>
        )}

        {joined && tokenData && session && (
          <section className="rounded-2xl overflow-hidden shadow-xl">
            <div className="bg-slate-900 px-4 py-3 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Video className="w-6 h-6 text-white" />
                <div>
                  <h2 className="font-semibold text-white">{session.providerName}</h2>
                  <p className="text-xs text-slate-400">Virtual Consultation · {session.status}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <UserCheck className="w-4 h-4" />
                <span>{participants.length} participant{participants.length !== 1 ? "s" : ""}</span>
              </div>
            </div>
            <VideoCall
              meetingUrl={tokenData.meetingUrl}
              token={tokenData.token}
              userName={session.patientName}
              isOwner={tokenData.isOwner}
              onLeave={handleLeave}
              onParticipantsChange={handleParticipantsChange}
            />
          </section>
        )}

        {!session && !joined && (
          <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <Video className="w-16 h-16 text-slate-300 mx-auto mb-4" />
            <h2 className="font-serif text-xl font-bold text-slate-900">No Session Selected</h2>
            <p className="mt-2 text-slate-600">Select a telemedicine session from your patient portal to join a video visit.</p>
            <Link
              to="/patient-portal"
              className="mt-6 inline-block bg-[#003B3D] text-white px-6 py-3 rounded-xl font-semibold hover:bg-[#002B30] transition"
            >
              Go to Patient Portal
            </Link>
          </section>
        )}
      </main>
    </div>
  );
}