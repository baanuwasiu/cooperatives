import { useNavigate } from "react-router-dom";
import { Camera } from "lucide-react";
import { Card, CardContent } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { useAuth } from "@/shared/AuthContext";

/** True when the signed-in member has a profile photo on file. */
export function useHasProfilePhoto(): boolean {
  const { member } = useAuth();
  return Boolean(member?.photo_url);
}

/**
 * Notice shown when a member tries to transact without a profile photo.
 * A photo is mandatory for identity verification on financial requests.
 */
export function ProfilePhotoGateNotice({ action = "this request" }: { action?: string }) {
  const navigate = useNavigate();
  return (
    <Card className="border-amber-300 bg-amber-50/60">
      <CardContent className="p-4 flex items-start gap-3">
        <div className="rounded-full bg-amber-100 p-2 shrink-0">
          <Camera className="h-5 w-5 text-amber-700" />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-amber-900">Profile photo required</p>
          <p className="text-sm text-amber-800">
            For verification purposes, please upload your profile picture before submitting {action}.
          </p>
          <Button size="sm" onClick={() => navigate("/members/profile")}>
            Upload photo
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
