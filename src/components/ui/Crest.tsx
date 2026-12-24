import type { Club } from "@/engine";
import { ClubCrest } from "../assets/ProceduralAssets";

export function Crest({ club, size, className }: { club: Club; size: number; className?: string }) {
  return (
    <ClubCrest
      clubId={club.id}
      shortName={club.shortName}
      primary={club.colors.primary}
      secondary={club.colors.secondary}
      reputation={club.reputation}
      size={size}
      className={className}
    />
  );
}
