import { JourneyLookup } from "@/components/journey/JourneyLookup";

type PatientTrackFormProps = {
  initialReference?: string;
};

export function PatientTrackForm({ initialReference = "" }: PatientTrackFormProps) {
  return <JourneyLookup initialReference={initialReference} />;
}
