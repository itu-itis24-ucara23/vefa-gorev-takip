import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { displayName, initials } from "@/lib/permissions";

type AvatarUser = { email: string; fullName?: string | null; avatarUrl?: string | null };

export function UserAvatar({
  user,
  size = "default",
  className,
}: {
  user: AvatarUser;
  size?: "default" | "sm" | "lg";
  className?: string;
}) {
  return (
    <Avatar size={size} className={className} title={displayName(user)}>
      {user.avatarUrl && (
        <AvatarImage src={user.avatarUrl} alt={displayName(user)} referrerPolicy="no-referrer" />
      )}
      <AvatarFallback>{initials(user)}</AvatarFallback>
    </Avatar>
  );
}
