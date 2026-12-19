"use client";
import { motion } from "motion/react";
import { AVATARS } from "@/game/types";
import type { Profile } from "@/lib/client";
import { sfx, unlockAudio } from "@/lib/sound";

export function ProfileFields({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  return (
    <div className="space-y-4">
      <div>
        <label className="label" htmlFor="name">
          ニックネーム
        </label>
        <input
          id="name"
          className="input"
          placeholder="例：とんかつ太郎"
          maxLength={12}
          value={profile.name}
          onChange={(e) => onChange({ ...profile, name: e.target.value })}
          autoComplete="nickname"
        />
      </div>
      <div>
        <span className="label">アイコン</span>
        <div className="avatar-pick">
          {AVATARS.map((a) => (
            <motion.button
              type="button"
              key={a}
              whileTap={{ scale: 0.85 }}
              className={`avatar-opt ${profile.avatar === a ? "on" : ""}`}
              onClick={() => {
                unlockAudio();
                sfx.click();
                onChange({ ...profile, avatar: a });
              }}
              aria-label={a}
            >
              {a}
            </motion.button>
          ))}
        </div>
      </div>
    </div>
  );
}
