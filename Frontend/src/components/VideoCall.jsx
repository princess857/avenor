import { useEffect, useRef, useState } from "react";
import DailyIframe from "@daily-co/daily-js";

export default function VideoCall({
  meetingUrl,
  token,
  userName,
  isOwner = false,
  onJoin,
  onLeave,
  onError,
  onParticipantsChange,
}) {
  const containerRef = useRef(null);
  const callRef = useRef(null);
  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(!hasConfigError);
  const [error, setError] = useState(null);

  const hasConfigError = !meetingUrl || !token;

  useEffect(() => {
    if (hasConfigError) {
      return;
    }

    const call = DailyIframe.createFrame(containerRef.current, {
      iframeStyle: {
        width: "100%",
        height: "100%",
        border: "none",
        borderRadius: "12px",
      },
      dailyConfig: {
        userName: userName || "Guest",
        enableAudio: true,
        enableVideo: true,
        startAudioOff: !isOwner,
        startVideoOff: true,
        showLeaveButton: true,
        hideLogoutButton: true,
      },
    });

    callRef.current = call;

    call.on("joined-meeting", () => {
      setJoined(true);
      setLoading(false);
      onJoin?.();
    });

    call.on("left-meeting", () => {
      setJoined(false);
      onLeave?.();
    });

    call.on("error", (err) => {
      console.error("Daily.co error:", err);
      setError(err.msg || "Video call error");
      onError?.(err);
    });

    call.on("participant-joined", (evt) => {
      onParticipantsChange?.("joined", evt.participant);
    });

    call.on("participant-left", (evt) => {
      onParticipantsChange?.("left", evt.participant);
    });

    call.on("participants-updated", (evt) => {
      onParticipantsChange?.("updated", evt.participants);
    });

    call.join({ url: meetingUrl, token })
      .catch((err) => {
        console.error("Failed to join meeting:", err);
        setError(err.msg || "Failed to join video call");
        setLoading(false);
      });

    return () => {
      call.destroy();
    };
  }, [meetingUrl, token, userName, isOwner, onJoin, onLeave, onError, onParticipantsChange, hasConfigError]);

  const toggleAudio = () => {
    callRef.current?.toggleAudio();
  };

  const toggleVideo = () => {
    callRef.current?.toggleVideo();
  };

  const leaveCall = () => {
    callRef.current?.leave();
  };

  const screenShare = () => {
    callRef.current?.startScreenShare();
  };

  if (hasConfigError) {
    return (
      <div className="flex flex-col items-center justify-center h-[500px] bg-slate-50 rounded-2xl p-8 text-center">
        <svg className="w-16 h-16 text-red-500 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <h3 className="text-lg font-semibold text-slate-900 mb-2">Unable to Join Call</h3>
        <p className="text-slate-600 mb-4">Meeting URL or token not provided</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[500px] bg-slate-50 rounded-2xl">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#003B3D] border-t-transparent mx-auto mb-4" />
          <p className="text-slate-600">Joining video call...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-[500px] bg-slate-50 rounded-2xl p-8 text-center">
        <svg className="w-16 h-16 text-red-500 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <h3 className="text-lg font-semibold text-slate-900 mb-2">Unable to Join Call</h3>
        <p className="text-slate-600 mb-4">{error}</p>
        <button
          onClick={() => window.location.reload()}
          className="bg-[#003B3D] text-white px-6 py-2 rounded-lg font-medium hover:bg-[#002B30] transition"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="relative bg-slate-900 rounded-2xl overflow-hidden">
      <div ref={containerRef} className="w-full h-[500px]" />
      {joined && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 z-10">
          <button
            onClick={toggleAudio}
            className="p-3 bg-white/90 rounded-full shadow-lg hover:bg-white transition"
            aria-label="Toggle microphone"
          >
            <svg className="w-5 h-5 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
            </svg>
          </button>
          <button
            onClick={toggleVideo}
            className="p-3 bg-white/90 rounded-full shadow-lg hover:bg-white transition"
            aria-label="Toggle camera"
          >
            <svg className="w-5 h-5 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 002-2H5a2 2 0 002 2z" />
            </svg>
          </button>
          <button
            onClick={screenShare}
            className="p-3 bg-white/90 rounded-full shadow-lg hover:bg-white transition"
            aria-label="Share screen"
          >
            <svg className="w-5 h-5 text-slate-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
            </svg>
          </button>
          <button
            onClick={leaveCall}
            className="p-3 bg-red-500 text-white rounded-full shadow-lg hover:bg-red-600 transition"
            aria-label="Leave call"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}