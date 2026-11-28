import { Suspense } from "react";
import { VoiceAssistant } from "@/components/voice/VoiceAssistant";

export default function SpeakPage() {
  return (
    <Suspense fallback={null}>
      <VoiceAssistant />
    </Suspense>
  );
}
