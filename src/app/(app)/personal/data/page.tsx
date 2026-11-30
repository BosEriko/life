import { DeleteAccountCard } from "@/components/delete-account-card";
import { GoogleSignInCard } from "@/components/google-sign-in-card";
import { PageHeading } from "@/components/page-heading";
import { ReportCard } from "@/components/report-card";

export default function ProfileDataPage() {
  return (
    <div>
      <PageHeading title="Data & account" subtitle="Take a copy of your history, manage how you sign in, or close your account." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: 20, alignItems: "start" }}>
        <ReportCard />
        <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
          <GoogleSignInCard />
          <DeleteAccountCard />
        </div>
      </div>
    </div>
  );
}
