import React from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";

// The ElevenLabs Convai widget is a custom element loaded via <script>, so it is
// not a standard JSX intrinsic element. Alias it to a typed component so TSX
// accepts it regardless of the JSX transform in use.
const ElevenLabsConvai = "elevenlabs-convai" as unknown as React.FC<
  React.HTMLAttributes<HTMLElement> & { "agent-id"?: string }
>;

const BetaPage = () => {
  const navigate = useNavigate();

  return (
    <section id="beta-page" className="beta-page page">
      <div className="beta-header">
        <motion.button
          type="button"
          className="btn back-btn"
          onClick={() => navigate("/")}
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.98 }}
        >
          ← Back to overview
        </motion.button>

        <motion.span
          className="beta-pill"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
        >
          Live interface · Conversational interviews
        </motion.span>
      </div>

      <div className="beta-layout">
        <motion.div
          className="beta-copy"
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <h1>Talk to your AI interviewer.</h1>
          <p className="beta-subtitle">
            Launch the live voice assistant, run structured interviews, and get
            instant summaries your entire hiring team can review.
          </p>

          <div className="beta-points">
            <p>Natural, low-latency conversation with candidates</p>
            <p>Automatic scoring, highlights and risk flags</p>
            <p>Ready to plug into your ATS and HR stack</p>
          </div>

          <p className="beta-note">
            Click the mic in the widget to begin. We&apos;ll analyze tone,
            intent and content in real time to surface hiring signals — not just
            keywords.
          </p>
        </motion.div>

        <motion.div
          className="beta-card"
          initial={{ opacity: 0, x: 14 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="assistant-wrapper">
            {/* ElevenLabs Convai widget – ONLY here */}
            <ElevenLabsConvai agent-id="agent_0701kd0tp5zjfwh9xq4w53y0evcs"></ElevenLabsConvai>
          </div>
          <p className="beta-caption">
            This beta experience is for demonstration only. Do not share
            sensitive personal data during the conversation.
          </p>
        </motion.div>
      </div>
    </section>
  );
};

export default BetaPage;
