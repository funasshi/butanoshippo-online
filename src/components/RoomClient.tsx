"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomView } from "@/game/types";
import { getSocket, loadProfile, saveProfile, type Profile } from "@/lib/client";
import { unlockAudio } from "@/lib/sound";
import { Pig } from "./art";
import GameTable from "./GameTable";
import Lobby from "./Lobby";
import { ProfileFields } from "./ProfileForm";

export interface Reaction {
  id: string;
  playerId: string;
  emoji: string;
}

type Status = "init" | "profile" | "joining" | "joined" | "error";

export default function RoomClient({ roomId }: { roomId: string }) {
  const [status, setStatus] = useState<Status>("init");
  const [profile, setProfile] = useState<Profile>({ name: "", avatar: "🐷" });
  const [view, setView] = useState<RoomView | null>(null);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(true);
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const profileRef = useRef(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  }, []);

  useEffect(() => {
    const p = loadProfile();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProfile(p);
    setStatus(p.name ? "joining" : "profile");
  }, []);

  const active = status === "joining" || status === "joined";

  useEffect(() => {
    if (!active) return;
    const s = getSocket();
    const join = () =>
      s.timeout(8000).emit("room:join", { roomId, ...profileRef.current }, (err, res) => {
        if (err) return; // 再接続時に再送される
        if (!res.ok) {
          setError(res.error);
          setStatus("error");
        } else setStatus("joined");
      });
    const onState = (v: RoomView) => setView(v);
    const onReact = (r: Reaction) => {
      setReactions((list) => [...list.slice(-20), r]);
      setTimeout(() => setReactions((list) => list.filter((x) => x.id !== r.id)), 2200);
    };
    const onConnect = () => {
      setConnected(true);
      join();
    };
    const onDisconnect = () => setConnected(false);
    s.on("room:state", onState);
    s.on("toast", toast);
    s.on("react", onReact);
    s.on("connect", onConnect);
    s.on("disconnect", onDisconnect);
    if (s.connected) join();
    return () => {
      s.off("room:state", onState);
      s.off("toast", toast);
      s.off("react", onReact);
      s.off("connect", onConnect);
      s.off("disconnect", onDisconnect);
      s.emit("room:leave");
    };
  }, [active, roomId, toast]);

  let body: React.ReactNode;
  if (status === "profile") {
    body = (
      <Center>
        <motion.div className="panel w-full max-w-md p-6" initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
          <div className="mb-4 flex items-center gap-3">
            <Pig size={56} mood="wink" />
            <div>
              <p className="text-xs font-black tracking-widest text-[var(--ink-2)]">招待されました</p>
              <p className="font-display text-2xl text-[var(--pink-d)]">部屋 {roomId}</p>
            </div>
          </div>
          <ProfileFields profile={profile} onChange={setProfile} />
          <button
            className="btn btn-lg btn-shine mt-6 w-full"
            disabled={!profile.name.trim()}
            onClick={() => {
              unlockAudio();
              saveProfile(profile);
              setStatus("joining");
            }}
          >
            参加する！
          </button>
        </motion.div>
      </Center>
    );
  } else if (status === "error") {
    body = (
      <Center>
        <motion.div className="panel w-full max-w-sm p-7 text-center" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          <Pig size={90} mood="shock" className="mx-auto" />
          <p className="mt-3 text-lg font-black">あれれ…</p>
          <p className="mt-2 text-sm font-bold text-[var(--ink-2)]">{error}</p>
          <Link href="/" className="btn mt-6">
            トップへもどる
          </Link>
        </motion.div>
      </Center>
    );
  } else if (status !== "joined" || !view) {
    body = (
      <Center>
        <motion.div animate={{ y: [0, -14, 0], rotate: [0, -4, 4, 0] }} transition={{ duration: 0.9, repeat: Infinity }}>
          <Pig size={90} />
        </motion.div>
        <p className="mt-3 font-black">
          つないでいます
          <span className="dots">
            <span>.</span>
            <span>.</span>
            <span>.</span>
          </span>
        </p>
      </Center>
    );
  } else if (view.phase === "lobby") {
    body = <Lobby view={view} toast={toast} />;
  } else {
    body = <GameTable view={view} reactions={reactions} />;
  }

  return (
    <>
      {body}
      <div className="toasts">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              className="toast"
              initial={{ opacity: 0, y: -16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
            >
              {t.msg}
            </motion.div>
          ))}
          {!connected && status === "joined" && (
            <motion.div key="offline" className="toast" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              📡 再接続しています…
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-dvh flex-col items-center justify-center p-5">{children}</main>;
}
