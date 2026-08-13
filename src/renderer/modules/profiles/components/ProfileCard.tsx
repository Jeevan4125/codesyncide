import React from "react";
import { Check } from "lucide-react";
import type { ProfileSummary } from "../types";
import { getProfileIcon } from "./profileIcons";

interface ProfileCardProps {
  profile: ProfileSummary;
  isSelected: boolean;
  onSelect: () => void;
}

const ProfileCard: React.FC<ProfileCardProps> = ({
  profile,
  isSelected,
  onSelect,
}) => {
  const { Icon } = getProfileIcon(profile.icon);

  return (
    <button
      onClick={onSelect}
      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left text-xs transition-colors duration-100 ${
        isSelected
          ? "bg-primary/10 text-primary"
          : "text-secondary hover:bg-btn-hover hover:text-primary"
      }`}
      title={profile.name}
    >
      <Icon size={14} className={isSelected ? "text-primary" : profile.color} />
      <span className="flex-1 truncate">{profile.name}</span>
      {profile.isActive && (
        <Check size={12} className="text-green-500 flex-shrink-0" />
      )}
    </button>
  );
};

export default ProfileCard;