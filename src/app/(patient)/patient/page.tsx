import { redirect } from "next/navigation";

export default function PatientPage() {
  redirect("/help-me-choose?entry=start");
}
