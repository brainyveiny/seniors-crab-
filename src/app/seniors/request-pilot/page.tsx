import type { Metadata } from "next";
import { SeniorsRequestPilotForm } from "@/presentation/components/templates/seniors/SeniorsRequestPilotForm";

export const metadata: Metadata = {
  title: "Request a School Pilot | Seniors",
  description:
    "Bring Seniors to your school. Tell us about your school and we'll set up a guided pilot for your teachers, students and parents.",
};

export default function SeniorsRequestPilotPage() {
  return <SeniorsRequestPilotForm />;
}
